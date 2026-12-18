-- Academy for whole classes: three switches, all off.
--
--   academy_score_return_enabled   A learner who finishes a linked English Hub,
--                                  IELTS Practice or SAT Practice activity gets
--                                  the score on their own Academy submission.
--   academy_quick_start_enabled    The guided start page for a new centre.
--   academy_calendar_links_enabled .ics calendar files for class sessions,
--                                  homework deadlines and exam dates.
--
-- Nothing else changes: no tables, no functions, no scheduled jobs. Calendars are
-- built on request from existing rows, and scores are written by the existing
-- practice functions into the existing academy_submissions table.

alter table public.platform_settings
  add column if not exists academy_score_return_enabled boolean not null default false,
  add column if not exists academy_quick_start_enabled boolean not null default false,
  add column if not exists academy_calendar_links_enabled boolean not null default false;
