-- Telegram pieces of the daily-return plan: four switches, all off.
--
-- Nothing else: no table, no function, no scheduled job. The morning Today
-- message and the parent report run inside the existing hourly reminder cron
-- (hub /internal/reminders), the Mini App reads Today through telegram-app,
-- and voice notes reach the hub through the student bot Worker. Each feature
-- reads its own switch (supabase/functions/_shared/telegram-daily-return.ts)
-- and a database without these columns reads as off.

alter table public.platform_settings
  add column if not exists telegram_today_message_enabled boolean not null default false,
  add column if not exists telegram_parent_report_enabled boolean not null default false,
  add column if not exists telegram_app_today_enabled boolean not null default false,
  add column if not exists telegram_voice_practice_enabled boolean not null default false;

comment on column public.platform_settings.telegram_today_message_enabled is
  'Morning Today list in Telegram at the learner''s reminder hour, in place of the daily nudge (hub/today-message.ts). Needs learner_today_enabled too.';
comment on column public.platform_settings.telegram_parent_report_enabled is
  'Sunday parent report in Telegram with days practised, minutes, review done and score movement, for parents who subscribed with a progress link (hub/weekly-report.ts).';
comment on column public.platform_settings.telegram_app_today_enabled is
  'Today list at the top of the Telegram Mini App (telegram-app bootstrap). Needs learner_today_enabled too.';
comment on column public.platform_settings.telegram_voice_practice_enabled is
  'Voice note to the student bot gets short speaking feedback under speaking-coach limits (hub/voice-practice.ts). Also needs SPEAKING_COACH_SERVICE_DAILY_LIMIT and VOICE_PRACTICE_STT_* secrets.';
