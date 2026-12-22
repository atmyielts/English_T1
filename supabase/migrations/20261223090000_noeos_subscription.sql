-- Noeos is by subscription (owner, 2026-12-22). Without a plan nothing new is taken in: no space, no book, no link, no
-- question to AI. What somebody already has in the account stays: noeos_get reads it, noeos_save goes on saving a space that
-- is there (a device may still hold work from before), and noeos_drop_space removes it.
--
-- One function and a few words change; no table is touched. It can be run again.

begin;
set local lock_timeout = '5s';

create or replace function public.noeos_limits(p_tier text)
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object(
    'spaces', case when p_tier in ('plus', 'pro', 'together') then null else 0 end,   -- null: any number
    'bytes', case p_tier when 'pro' then 524288000 when 'plus' then 209715200 when 'together' then 209715200 else 0 end,   -- all books together
    'ai', case p_tier when 'pro' then 120 when 'plus' then 40 when 'together' then 40 else 0 end,   -- questions to AI in a day, at most
    'shares', case p_tier when 'pro' then 100 when 'plus' then 20 when 'together' then 20 else 0 end,   -- links open at the same time
    'space', 3145728,                                      -- one space, without its books
    'source', 8388608,                                     -- one book
    'share', 1048576                                       -- one shared course
  );
$$;

-- What Schood's pages say about it. Words changed since in the admin panel stay as they are.
update public.products
  set description = 'A desk to learn anything at: every template, tool and ready subject, any number of spaces, 200 MB of books and AI.',
      metadata = metadata || jsonb_build_object('short_description', 'A desk to learn anything at: every template, tool and ready subject, any number of spaces, 200 MB of books and AI.')
  where id = md5('schood-product:noeos')::uuid
    and description = 'More room to learn in: any number of spaces, 200 MB of books and more AI. Every way of learning is free without it.';

update public.products
  set metadata = jsonb_set(metadata, '{home,description}', to_jsonb('Bring a book or a question, close the book, and see what you really know.'::text))
  where id = md5('schood-product:noeos')::uuid
    and metadata #>> '{home,description}' = 'Bring a book or a question, close the book, and see what you really know. Free to use.';

commit;
