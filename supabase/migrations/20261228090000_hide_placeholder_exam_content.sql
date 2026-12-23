-- Hide the ten early SAT and TOEFL items whose questions are placeholders
-- ("Advanced option A", "Choice A (114)"). They were seeded in March 2026 and
-- replaced by original content; learners could still open them.
-- Nothing is deleted: sessions, answers and results stay. To show one again:
--   update public.experiences set is_active = true where id = '...';
update public.experiences
set is_active = false,
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
      'archived_at', to_jsonb(now()),
      'archived_reason', 'placeholder_questions'
    ),
    updated_at = now()
where is_active
  and id in (
    -- SAT: practice tests 1 to 3 (March launch pack) and the Reading & Writing bank
    '1a6a13d8-82e1-4ddd-9fbe-5f744fe1d101',
    '2b7b24e9-93f2-4eee-afcf-6f855fe2d202',
    '3c8c35fa-a403-4fff-b0df-7f966fe3d303',
    '4d9d460b-b514-4ace-91ef-80977fe4d404',
    -- TOEFL: RLW full tests 1 to 3 and the listening, reading and writing banks
    'd3cdc1c1-07b8-4272-93ea-b8f5af0bf7b7',
    '1f467fda-59f0-4645-b484-031e45ccea7d',
    'c10c9285-4891-4b38-89f3-333aa89d6d0c',
    'd1853006-c456-4e3b-bdef-afad0027f17f',
    'fb241bd9-954b-4cc1-bdd1-c6fb81bbbf21',
    '3050b19e-468c-4f75-b2e7-c0174b486f3c'
  );
