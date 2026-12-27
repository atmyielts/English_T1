-- Hides the 136 lessons added by supabase/migrations/20270103100000_more_english_lessons.sql.
-- Nothing is deleted, so learners keep their results. To show them again, swap 'archived' and 'published'.
begin;
update public.reading_articles t set status = 'archived'
  from public.learning_content_registry_items i
  where i.metadata->>'seeded_by' = '20270103100000_more_english_lessons' and i.service_key = 'reading' and i.source_record_id = t.id and t.status = 'published';
update public.grammar_units t set status = 'archived'
  from public.learning_content_registry_items i
  where i.metadata->>'seeded_by' = '20270103100000_more_english_lessons' and i.service_key = 'grammar' and i.source_record_id = t.id and t.status = 'published';
update public.immersion_missions t set status = 'archived'
  from public.learning_content_registry_items i
  where i.metadata->>'seeded_by' = '20270103100000_more_english_lessons' and i.service_key = 'immersion' and i.source_record_id = t.id and t.status = 'published';
update public.learning_content_registry_items set status = 'archived'
  where metadata->>'seeded_by' = '20270103100000_more_english_lessons' and status = 'published';
commit;
