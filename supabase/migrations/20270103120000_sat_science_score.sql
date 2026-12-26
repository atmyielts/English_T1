-- SAT Playbook, "SAT essentials": the science score that joins the score report in spring 2027.
-- Source, checked 2026-12-27: College Board, "What Do My SAT Suite Scores Mean?" and the SAT student guides.
-- Adds one paragraph to the scoring section; running it twice changes nothing.
-- UNDO:
--   update public.sat_playbook_page_sections
--   set content = jsonb_set(content, '{markdown}', to_jsonb(split_part(content->>'markdown', E'\n\n**New in spring 2027: a science score.**', 1)))
--   where heading = 'Scoring: What the Numbers Mean' and content->>'markdown' like '%Science Practices and Foundations%';
update public.sat_playbook_page_sections s
set content = jsonb_set(s.content, '{markdown}', to_jsonb(rtrim(s.content->>'markdown') || E'\n\n' || $md$**New in spring 2027: a science score.** Score reports from spring 2027 also show a Science Practices and Foundations score, from 65 to 95. It is worked out from Reading and Writing and Math questions you already answer, so there is no science section, no extra time and nothing extra to study. It does not count towards your 400–1600 total, and College Board does not send it to colleges. Students who take the SAT under some US state contracts will not see it.$md$))
from public.sat_playbook_pages p
where p.id = s.page_id and p.slug = 'sat-essentials' and s.heading = 'Scoring: What the Numbers Mean'
  and s.content ? 'markdown' and s.content->>'markdown' not like '%Science Practices and Foundations%';
