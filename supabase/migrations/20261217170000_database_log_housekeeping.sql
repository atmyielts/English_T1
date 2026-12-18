-- Daily housekeeping for two internal log tables that nothing else cleans.
--
-- pg_net deletes old rows from net._http_response itself, but autovacuum never
-- ran on that table: 25 live rows sat in 73 MB of dead ones, and each clean-up
-- pass averaged 2.3 s, the largest single use of database time from
-- 2026-10-31 to 2026-12-17. pg_cron never deletes its run history.
--
-- Both jobs were created on production on 2026-12-17 with these exact
-- definitions. cron.schedule replaces a job of the same name, so applying this
-- again changes nothing. 20:35 and 20:45 UTC are 01:35 and 01:45 in Tashkent.
do $$
begin
  if to_regclass('cron.job_run_details') is null then
    return;
  end if;

  perform cron.schedule(
    'cron-history-prune-v1',
    '35 20 * * *',
    $cron$delete from cron.job_run_details where start_time < now() - interval '7 days'$cron$
  );

  if to_regclass('net._http_response') is not null then
    -- VACUUM must be the only statement of its job.
    perform cron.schedule(
      'net-response-vacuum-v1',
      '45 20 * * *',
      $cron$vacuum net._http_response$cron$
    );
  end if;
end;
$$;
