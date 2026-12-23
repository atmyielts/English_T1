-- Turn on what December's releases built and left off: the Today plan, the
-- morning Today message, Today in the Telegram app and the fuller parent report.
-- The owner asked for these on 2026-12-23. Each can be turned off again in
-- Admin settings. Voice-note practice stays off: it has no speech-to-text service.
update public.platform_settings
set learner_today_enabled = true,
    telegram_today_message_enabled = true,
    telegram_app_today_enabled = true,
    telegram_parent_report_enabled = true
where id = 1;
