-- A paid backup for lesson answers. Schood Coach and the web tutor (credit key
-- tutor.reply) keep using the free Gemma model first; the paid version of the same model
-- answers only when the free one is busy, over its limit or down. Every other feature
-- stays on the free default route. Approved by the owner on 2026-12-23.
--
-- Price as listed by OpenRouter on 2026-12-23, USD per million tokens. The daily call
-- caps in ai_settings bound the spend.
insert into public.ai_models (key, provider_key, model_id, display_name, capabilities, max_output, input_usd_per_mtok, output_usd_per_mtok)
values ('openrouter/google/gemma-4-31b-it', 'openrouter', 'google/gemma-4-31b-it', 'Gemma 4 31B (paid)',
  array['chat', 'stream', 'json', 'vision'], 4096, 0.20, 0.40)
on conflict (key) do nothing;

insert into public.ai_model_routes (key, model_keys, notes)
values ('tutor.reply', array['openrouter/google/gemma-4-31b-it:free', 'openrouter/google/gemma-4-31b-it'],
  'Lessons: the free model first, its paid version when the free one fails.')
on conflict (key) do nothing;
