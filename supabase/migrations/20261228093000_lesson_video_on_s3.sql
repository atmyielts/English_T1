-- Lesson videos can live in Schood's own Amazon S3 storage. Cloudflare Stream stays supported.
-- Uploads stay switched off (academy_video_uploads_enabled) until the storage is checked.
alter table public.platform_settings drop constraint if exists platform_settings_academy_video_provider_check;
alter table public.platform_settings add constraint platform_settings_academy_video_provider_check
  check (academy_video_provider in ('cloudflare_stream', 's3'));
alter table public.platform_settings alter column academy_video_provider set default 's3';
update public.platform_settings set academy_video_provider = 's3'
where academy_video_provider = 'cloudflare_stream' and not academy_video_uploads_enabled;

alter table public.academy_video_assets drop constraint if exists academy_video_assets_provider_check;
alter table public.academy_video_assets add constraint academy_video_assets_provider_check
  check (provider in ('cloudflare_stream', 's3'));

-- One more argument with a default, so the function that is live today keeps working.
drop function if exists public.academy_reserve_video_asset(uuid, uuid, text, text, integer, uuid);
create function public.academy_reserve_video_asset(
  p_academy_id uuid,
  p_lesson_id uuid,
  p_provider_asset_id text,
  p_title text,
  p_max_duration_seconds integer,
  p_created_by uuid,
  p_provider text default 'cloudflare_stream'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_policy public.academy_video_policies%rowtype;
  v_asset public.academy_video_assets%rowtype;
  v_reserved_minutes integer;
  v_stored_minutes integer;
  v_monthly_minutes integer;
begin
  if not coalesce((select academy_video_uploads_enabled from public.platform_settings where id = 1), false) then
    raise exception 'GLOBAL_DISABLED';
  end if;

  select * into v_policy
  from public.academy_video_policies
  where academy_id = p_academy_id
  for update;

  if not found or not v_policy.upload_enabled or v_policy.approved_by is null or v_policy.approved_at is null then
    raise exception 'ACADEMY_NOT_APPROVED';
  end if;
  if p_max_duration_seconds <= 0 or p_max_duration_seconds > v_policy.max_asset_duration_seconds then
    raise exception 'ASSET_DURATION_QUOTA';
  end if;
  if not exists (
    select 1 from public.academy_lessons
    where id = p_lesson_id and academy_id = p_academy_id and status = 'published'
  ) then
    raise exception 'PUBLISHED_LESSON_NOT_FOUND';
  end if;

  v_reserved_minutes := ceil(p_max_duration_seconds / 60.0)::integer;
  select coalesce(ceil(sum(coalesce(
    duration_seconds,
    case when metadata->>'max_duration_seconds' ~ '^[0-9]+$'
      then (metadata->>'max_duration_seconds')::integer else 0 end
  )) / 60.0), 0)::integer
  into v_stored_minutes
  from public.academy_video_assets
  where academy_id = p_academy_id and status not in ('deleted', 'blocked', 'failed');

  select coalesce(ceil(sum(coalesce(
    duration_seconds,
    case when metadata->>'max_duration_seconds' ~ '^[0-9]+$'
      then (metadata->>'max_duration_seconds')::integer else 0 end
  )) / 60.0), 0)::integer
  into v_monthly_minutes
  from public.academy_video_assets
  where academy_id = p_academy_id
    and status not in ('deleted', 'blocked', 'failed')
    and created_at >= date_trunc('month', now());

  if v_stored_minutes + v_reserved_minutes > v_policy.max_total_stored_minutes then
    raise exception 'STORAGE_QUOTA_REACHED';
  end if;
  if v_monthly_minutes + v_reserved_minutes > v_policy.max_monthly_upload_minutes then
    raise exception 'MONTHLY_UPLOAD_QUOTA_REACHED';
  end if;

  insert into public.academy_video_assets(
    academy_id, provider, provider_asset_id, title, status, created_by, metadata
  ) values (
    p_academy_id, p_provider, p_provider_asset_id, left(trim(p_title), 240),
    'reserved', p_created_by,
    jsonb_build_object('max_duration_seconds', p_max_duration_seconds, 'lesson_id', p_lesson_id)
  ) returning * into v_asset;

  insert into public.academy_lesson_media(academy_id, lesson_id, video_asset_id, created_by)
  values (p_academy_id, p_lesson_id, v_asset.id, p_created_by);

  return to_jsonb(v_asset);
end;
$$;

revoke all on function public.academy_reserve_video_asset(uuid, uuid, text, text, integer, uuid, text)
  from public, anon, authenticated;
grant execute on function public.academy_reserve_video_asset(uuid, uuid, text, text, integer, uuid, text)
  to service_role;
