-- Kleon: booking without double-booking, the offer/contract rules, one live offer, erasure,
-- retention, and that nothing is readable with a public key.
\set ON_ERROR_STOP 1
insert into public.users(id) values ('00000000-0000-4000-8000-0000000000d1'), ('00000000-0000-4000-8000-0000000000d2');
\i /work/migration.sql

do $$
declare
  org uuid; other_org uuid; ann uuid; bob uuid; vacancy uuid; person uuid; second uuid; meeting uuid; again uuid; offer uuid; question uuid; course uuid; other_course uuid;
  job uuid; team uuid; mate uuid; failed boolean; t text; n integer;
begin
  insert into company_orgs(name, status) values ('Trans Asia', 'active') returning id into org;
  insert into company_orgs(name, status) values ('Other', 'active') returning id into other_org;
  insert into company_members(org_id, user_id, role, status, full_name, email) values (org, '00000000-0000-4000-8000-0000000000d1', 'owner', 'active', 'Ann', 'ann@x.uz') returning id into ann;
  insert into company_members(org_id, user_id, role, status, full_name, email) values (org, '00000000-0000-4000-8000-0000000000d2', 'manager', 'active', 'Bob', 'bob@x.uz') returning id into bob;
  insert into kleon_vacancies(org_id, slug, title, recruiter_id) values (org, 'picker-1', 'Picker', ann) returning id into vacancy;
  insert into kleon_candidates(org_id, vacancy_id, name, phone, access_key) values (org, vacancy, 'Aziz', '+998901234567', repeat('a', 32)) returning id into person;
  insert into kleon_candidates(org_id, vacancy_id, name, phone, access_key, stage, erase_after) values (org, vacancy, 'Old', '+998901234568', repeat('b', 32), 'rejected', current_date - 1) returning id into second;

  failed := false;
  begin insert into kleon_candidates(org_id, vacancy_id, phone, access_key) values (org, vacancy, '+998901234567', repeat('c', 32));
  exception when unique_violation then failed := true; end;
  assert failed, 'one phone applies once for a job';
  failed := false;
  begin insert into kleon_candidates(org_id, vacancy_id, access_key) values (other_org, vacancy, repeat('d', 32));
  exception when foreign_key_violation then failed := true; end;
  assert failed, 'an applicant belongs to the vacancy''s own company';

  -- Booking.
  meeting := kleon_book_interview(org, null, jsonb_build_object('candidate_id', person, 'title', 'Talk', 'mode', 'onsite', 'starts_at', '2027-01-11T05:00:00Z', 'ends_at', '2027-01-11T05:30:00Z'), array[ann, bob, bob], bob);
  assert meeting is not null and (select count(*) = 2 and bool_or(lead and member_id = bob) from kleon_scorecards where interview_id = meeting), 'two people, one lead';
  assert kleon_book_interview(org, null, jsonb_build_object('candidate_id', second, 'title', 'Talk', 'mode', 'phone', 'starts_at', '2027-01-11T05:15:00Z', 'ends_at', '2027-01-11T05:45:00Z'), array[bob], bob) is null, 'a busy person is not booked twice';
  again := kleon_book_interview(org, null, jsonb_build_object('candidate_id', second, 'title', 'Talk', 'mode', 'phone', 'starts_at', '2027-01-11T05:30:00Z', 'ends_at', '2027-01-11T06:00:00Z'), array[bob], bob);
  assert again is not null, 'back to back is fine';
  assert kleon_book_interview(org, meeting, jsonb_build_object('candidate_id', person, 'title', 'Talk', 'mode', 'onsite', 'starts_at', '2027-01-11T05:15:00Z', 'ends_at', '2027-01-11T05:45:00Z', 'by_candidate', true), array[ann], ann) = meeting, 'moving keeps the interview';
  assert (select sequence = 1 and moves = 1 from kleon_interviews where id = meeting) and (select count(*) = 1 from kleon_scorecards where interview_id = meeting), 'a move is counted and the panel follows';
  failed := false;
  begin perform kleon_book_interview(other_org, null, jsonb_build_object('candidate_id', person, 'title', 'Talk', 'mode', 'onsite', 'starts_at', '2027-02-11T05:00:00Z', 'ends_at', '2027-02-11T05:30:00Z'), array[ann], ann);
  exception when others then failed := sqlerrm = 'kleon_interviewer_missing'; end;
  assert failed, 'people of another company cannot be booked';

  -- Offer and contract are separate, and in order.
  insert into kleon_offers(org_id, candidate_id, position, salary, start_date, body, status) values (org, person, 'Picker', 100, '2027-02-01', 'Offer', 'sent') returning id into offer;
  failed := false;
  begin insert into kleon_offers(org_id, candidate_id, revision, position, salary, start_date, body) values (org, person, 2, 'Picker', 120, '2027-02-01', 'Offer');
  exception when unique_violation then failed := true; end;
  assert failed, 'one live offer at a time';
  failed := false;
  begin update kleon_offers set contract_status = 'preparing' where id = offer;
  exception when check_violation then failed := true; end;
  assert failed, 'no contract before the offer is accepted';
  update kleon_offers set status = 'accepted', contract_status = 'preparing' where id = offer;
  failed := false;
  begin update kleon_offers set contract_status = 'signed', contract_signed_on = '2027-01-20', signing_provider = 'paper' where id = offer;
  exception when check_violation then failed := true; end;
  assert failed, 'no contract before the safety briefing';
  update kleon_offers set contract_status = 'signed', contract_signed_on = '2027-01-20', briefing_on = '2027-01-20', signing_provider = 'paper' where id = offer;

  -- Question totals stay inside their own company.
  insert into kleon_questions(org_id, skill, type, item, answer) values (org, 'safety', 'true_false', '{}', '{"value":true}') returning id into question;
  perform kleon_count_questions(org, jsonb_build_array(jsonb_build_object('id', question, 'ratio', 0.5)));
  perform kleon_count_questions(other_org, jsonb_build_array(jsonb_build_object('id', question, 'ratio', 1)));
  assert (select asked = 1 and earned = 0.5 from kleon_questions where id = question), 'counted once';

  -- One film moves everywhere it is used, as a whole address, and only in its own company.
  insert into kleon_lessons(org_id, title, minutes, blocks) values
    (org, '{"en":"Film"}', 5, '[{"id":"b1","type":"video","url":"https://youtu.be/abc"},{"id":"b2","type":"file","url":"https://youtu.be/abcdef"}]'),
    (other_org, '{"en":"Film"}', 5, '[{"id":"b1","type":"video","url":"https://youtu.be/abc"}]');
  assert kleon_replace_media(org, 'https://youtu.be/abc', 'https://media.example.uz/a.mp4') = 1, 'one lesson uses it';
  assert (select blocks->0->>'url' = 'https://media.example.uz/a.mp4' and blocks->1->>'url' = 'https://youtu.be/abcdef' from kleon_lessons where org_id = org and title->>'en' = 'Film'), 'a longer address is another file';
  assert (select blocks->0->>'url' = 'https://youtu.be/abc' from kleon_lessons where org_id = other_org), 'another company keeps its own';

  -- A course: one place per person, a certificate and its number come together, and only inside one company.
  insert into kleon_courses(org_id, title, sections) values (org, '{"en":"Basics"}', '[]') returning id into course;
  insert into kleon_places(org_id, candidate_id, course_id, finished_at, certificate, code) values (org, person, course, now(), '{"name":"Aziz"}', 'ABCD-2345-WXYZ');
  insert into kleon_places(org_id, candidate_id, course_id) values (org, second, course);
  begin insert into kleon_places(org_id, candidate_id, course_id) values (org, second, course); assert false, 'one place in one course'; exception when unique_violation then null; end;
  begin update kleon_places set code = 'BCDE-2345-WXYZ' where candidate_id = second; assert false, 'a number needs a certificate'; exception when check_violation then null; end;
  begin update kleon_places set code = 'ABCD-2345-WXYZ', certificate = '{}' where candidate_id = second; assert false, 'a number is never used twice'; exception when unique_violation then null; end;
  insert into kleon_courses(org_id, title, sections) values (other_org, '{"en":"Theirs"}', '[]') returning id into other_course;
  begin insert into kleon_places(org_id, candidate_id, course_id) values (org, person, other_course); assert false, 'a course stays in its company'; exception when foreign_key_violation then null; end;

  -- Erasure: the retention job takes only who is due, and never an employee.
  update kleon_candidates set stage = 'hired', erase_after = current_date - 1 where id = person;
  update kleon_candidates set profile = '{"fields":{"city":"Tashkent"}}' where id in (person, second);
  insert into kleon_messages(org_id, candidate_id, kind, channel, body) values (org, second, 'applied', 'sms', 'Hello Old');
  insert into kleon_events(org_id, candidate_id, kind, data) values (org, second, 'note', '{"text":"private"}');
  update kleon_scorecards set ratings = '{"care":{"score":4,"note":"Old was late"}}', summary = 'x', submitted_at = now() where interview_id = again;
  assert kleon_purge() = 1 and kleon_purge() = 0, 'one person was due';
  assert (select name is null and phone is null and profile is null and access_key <> repeat('b', 32) and erased_at is not null from kleon_candidates where id = second), 'the person is gone';
  assert not exists (select 1 from kleon_messages where candidate_id = second) and (select data = '{}' from kleon_events where candidate_id = second), 'and what was written about them';
  assert (select ratings = '{"care":{"score":4}}' and summary is null from kleon_scorecards where interview_id = again), 'scores stay, words go';
  assert not exists (select 1 from kleon_places where candidate_id = second) and (select code is not null from kleon_places where candidate_id = person), 'courses go with the person, and an employee keeps the certificate';
  assert (select name = 'Aziz' and profile is not null from kleon_candidates where id = person), 'an employee stays';

  -- After the hire. One job name at a time, one hidden vacancy for staff, one open check each.
  insert into kleon_jobs(org_id, title, skills) values (org, 'Picker', '[{"skill":"safety","target":75,"course_id":null}]') returning id into job;
  begin insert into kleon_jobs(org_id, title) values (org, 'PICKER'); assert false, 'one job of a name'; exception when unique_violation then null; end;
  insert into kleon_vacancies(org_id, slug, title, kind) values (org, 'team-1', 'Team', 'team') returning id into team;
  begin update kleon_vacancies set status = 'open' where id = team; assert false, 'the team is never an open vacancy'; exception when check_violation then null; end;
  begin insert into kleon_vacancies(org_id, slug, title, kind) values (org, 'team-2', 'Team', 'team'); assert false, 'one team in a company'; exception when unique_violation then null; end;
  insert into kleon_candidates(org_id, vacancy_id, name, phone, access_key, stage, job_id, lead_id) values (org, team, 'Mate', '+998901234569', repeat('e', 32), 'hired', job, bob) returning id into mate;
  begin insert into kleon_candidates(org_id, vacancy_id, phone, access_key, job_id) select other_org, id, '+998901234570', repeat('f', 32), job from kleon_vacancies where org_id = other_org limit 1; exception when foreign_key_violation then null; end;
  assert not exists (select 1 from kleon_candidates where org_id = other_org and job_id = job), 'a job stays in its company';
  insert into kleon_evidence(org_id, candidate_id, skill, kind, percent, source, note, by_id, by_name) values (org, mate, 'safety', 'seen', 75, 'seen:1', 'Kept to the lanes', bob, 'Bob');
  begin insert into kleon_evidence(org_id, candidate_id, skill, kind, percent, source) values (org, mate, 'safety', 'seen', 100, 'seen:1'); assert false, 'one result counts once'; exception when unique_violation then null; end;
  insert into kleon_checks(org_id, candidate_id, skills, minutes, asked_by) values (org, mate, '[{"skill":"safety","count":3,"weight":1,"pass":75}]', 5, ann);
  begin insert into kleon_checks(org_id, candidate_id, skills, minutes) values (org, mate, '[{"skill":"safety"}]', 5); assert false, 'one open check each'; exception when unique_violation then null; end;
  insert into kleon_reviews(org_id, candidate_id, day, rating, next_step, by_id, by_name) values (org, mate, 30, 2, 'Learn the scanner', bob, 'Bob');
  begin insert into kleon_reviews(org_id, candidate_id, day, rating) values (org, mate, 30, 4); assert false, 'one review for each month'; exception when unique_violation then null; end;
  begin insert into kleon_reviews(org_id, candidate_id, day, rating) values (org, mate, 45, 3); assert false, '30, 60 or 90 days'; exception when check_violation then null; end;
  begin insert into kleon_reviews(org_id, candidate_id, day, rating) values (other_org, mate, 60, 3); assert false, 'a review stays in its company'; exception when foreign_key_violation then null; end;
  begin update kleon_courses set recheck_days = 7 where org_id = org; assert not found, 'two weeks at the earliest'; exception when check_violation then null; end;
  assert not kleon_erase_candidate(org, mate), 'someone who works here is never erased';
  update kleon_candidates set left_on = current_date - 200, erase_after = current_date - 1 where id = mate;
  assert not kleon_erase_candidate(other_org, mate), 'nor by another company';
  assert kleon_erase_candidate(org, mate), 'someone who has left may be';
  assert not exists (select 1 from kleon_evidence where candidate_id = mate) and not exists (select 1 from kleon_checks where candidate_id = mate) and not exists (select 1 from kleon_reviews where candidate_id = mate), 'with every rating, check and review';
  update kleon_candidates set job_id = job where id = person;
  -- The handbook: a page belongs to one company, and its approver to the same one.
  insert into kleon_articles(org_id, title, body, status, approved_by, approved_at) values (org, '{"en":"Pay"}', '{"en":"On the 5th."}', 'approved', bob, now());
  begin insert into kleon_articles(org_id, title, body, approved_by) values (other_org, '{"en":"Pay"}', '{"en":"x"}', bob); assert false, 'a page stays in its company'; exception when foreign_key_violation then null; end;
  begin insert into kleon_articles(org_id, title, body, status) values (org, '{"en":"Pay"}', '{"en":"x"}', 'live'); assert false, 'a known state'; exception when check_violation then null; end;
  begin insert into kleon_articles(org_id, title, body) values (org, '{"en":"Pay"}', '"x"'); assert false, 'words by language'; exception when check_violation then null; end;
  delete from kleon_articles where org_id = org;
  delete from kleon_jobs where id = job;
  assert (select job_id is null and org_id = org from kleon_candidates where id = person), 'a deleted job leaves its people';

  -- Nothing is reachable with a public key.
  select count(*) into n from pg_tables where schemaname = 'public' and tablename like 'kleon\_%';
  assert n = 31, format('31 tables, found %s', n);
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'kleon\_%' loop
    assert (select relrowsecurity from pg_class where oid = format('public.%I', t)::regclass), t || ' has row security';
    assert not has_table_privilege('anon', 'public.' || t, 'select') and not has_table_privilege('authenticated', 'public.' || t, 'select'), t || ' is private';
  end loop;
  assert not has_function_privilege('anon', 'public.kleon_erase_candidate(uuid,uuid)', 'execute'), 'erasing is for the server';
  assert not has_function_privilege('authenticated', 'public.kleon_replace_media(uuid,text,text)', 'execute'), 'and so is moving files';

  -- Sold in Schood's catalogue, once, however often the migration runs.
  assert (select count(*) from products where metadata->>'slug' = 'kleon' and status = 'active') = 1, 'one product';
  assert (select count(*) from plans where product_id = md5('schood-product:kleon')::uuid and is_active) = 6, 'six plans';
  assert (select bool_and(yearly.amount = monthly.amount * 10) from plans yearly join plans monthly on monthly.metadata->'kleon' = yearly.metadata->'kleon' where yearly.duration_days = 365 and monthly.duration_days = 30), 'a year costs ten months';

  -- A company that leaves takes everything with it.
  delete from company_orgs where id = org;
  assert not exists (select 1 from kleon_candidates) and not exists (select 1 from kleon_plans), 'nothing is left behind';
end
$$;
select 'company kleon: ok';
