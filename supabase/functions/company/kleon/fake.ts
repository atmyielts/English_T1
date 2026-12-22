// Stand-ins for Kleon's SQL functions and unique indexes over FakeDb, for route tests and the
// in-browser preview. The SQL itself is tested on Postgres (supabase/tests/company-kleon.*).
import type { FakeDb } from '../testing.ts';

type Row = Record<string, unknown>;

export function installKleon(db: FakeDb): void {
  db.uniques.kleon_candidates = [{ columns: ['vacancy_id', 'phone'] }];
  db.uniques.kleon_attempts = [{ columns: ['candidate_id', 'step_id', 'supervised'] }];
  db.uniques.kleon_places = [{ columns: ['candidate_id', 'course_id'] }, { columns: ['code'], where: (row) => Boolean(row.code) }];
  db.uniques.kleon_messages = [{ columns: ['candidate_id', 'dedupe_key'] }];
  db.uniques.kleon_evidence = [{ columns: ['candidate_id', 'skill', 'source'] }];
  db.uniques.kleon_checks = [{ columns: ['candidate_id'], where: (row) => !row.done_at }];
  db.uniques.kleon_reviews = [{ columns: ['candidate_id', 'day'] }];
  db.uniques.kleon_vacancies = [{ columns: ['org_id'], where: (row) => row.kind === 'team' }];
  db.uniques.kleon_plans = [{ columns: ['candidate_id'] }];
  db.uniques.kleon_offers = [{ columns: ['candidate_id'], where: (row) => ['draft', 'approval', 'approved', 'sent', 'accepted'].includes(String(row.status)) && row.contract_status !== 'cancelled' }];
  // Postgres fills these in; FakeDb knows no column defaults.
  db.tables.kleon_settings ??= db.rows('company_orgs').map((org) => ({ org_id: org.id, sla: {}, approvals: {}, defaults: {}, messages: {}, retention_months: 6, candidates_limit: null }));
  db.rpcs.company_connect_hit ??= () => true;
  db.rpcs.kleon_count_questions = ({ p_org, p_rows }) => {
    for (const entry of p_rows as { id: string; ratio: number }[]) {
      const row = db.rows('kleon_questions').find((question) => question.id === entry.id && question.org_id === p_org);
      if (row) { row.asked = Number(row.asked ?? 0) + 1; row.earned = Number(row.earned ?? 0) + entry.ratio; }
    }
    return null;
  };
  db.rpcs.kleon_replace_media = ({ p_org, p_from, p_to }) => {
    let count = 0;
    for (const [table, column] of [['kleon_lessons', 'blocks'], ['kleon_questions', 'item'], ['kleon_plan_items', 'details'], ['kleon_attempts', 'questions']]) {
      for (const row of db.rows(table)) {
        const before = JSON.stringify(row[column] ?? null), after = before.replaceAll(JSON.stringify(p_from), JSON.stringify(p_to));
        if (row.org_id !== p_org || before === after) continue;
        row[column] = JSON.parse(after);
        if (table === 'kleon_lessons' || table === 'kleon_questions') count++;
      }
    }
    return count;
  };
  db.rpcs.kleon_book_interview = (args) => {
    const { p_org, p_interview, p_lead } = args, row = args.p_row as Row, members = [...new Set(args.p_members as string[])];
    const start = Date.parse(String(row.starts_at)), end = Date.parse(String(row.ends_at)), cards = db.rows('kleon_scorecards');
    const busy = db.rows('kleon_interviews').some((item) => item.org_id === p_org && item.status === 'scheduled' && item.id !== p_interview && Date.parse(String(item.starts_at)) < end && Date.parse(String(item.ends_at)) > start && cards.some((card) => card.interview_id === item.id && members.includes(String(card.member_id))));
    if (busy) return null;
    const now = new Date().toISOString();
    let id = p_interview as string | null;
    if (!id) {
      id = crypto.randomUUID();
      db.rows('kleon_interviews').push({ id, org_id: p_org, step_id: null, template_id: null, place: null, competencies: [], ...row, status: 'scheduled', confirmed_at: null, change_request: null, moves: 0, sequence: 0, created_at: now, updated_at: now });
    } else {
      const item = db.rows('kleon_interviews').find((entry) => entry.id === id && entry.status === 'scheduled');
      if (!item) throw new Error('kleon_interview_missing');
      Object.assign(item, { title: row.title, mode: row.mode, place: row.place, starts_at: row.starts_at, ends_at: row.ends_at, confirmed_at: null, change_request: null, sequence: Number(item.sequence) + 1, moves: Number(item.moves) + (row.by_candidate ? 1 : 0), updated_at: now });
      db.tables.kleon_scorecards = cards.filter((card) => card.interview_id !== id || card.submitted_at || members.includes(String(card.member_id)));
    }
    for (const member of members) {
      const card = db.rows('kleon_scorecards').find((entry) => entry.interview_id === id && entry.member_id === member);
      if (card) card.lead = member === p_lead;
      else db.rows('kleon_scorecards').push({ id: crypto.randomUUID(), org_id: p_org, interview_id: id, member_id: member, lead: member === p_lead, ratings: {}, recommendation: null, summary: null, submitted_at: null, created_at: now });
    }
    return id;
  };
  db.rpcs.kleon_erase_candidate = ({ p_org, p_candidate }) => {
    const row = db.rows('kleon_candidates').find((entry) => entry.id === p_candidate && entry.org_id === p_org);
    if (!row || row.erased_at || (['contract', 'hired'].includes(String(row.stage)) && !row.left_on)) return false;
    Object.assign(row, { name: null, phone: null, email: null, support: null, profile: null, erased_at: new Date().toISOString(), erase_after: null, access_key: crypto.randomUUID().replaceAll('-', '') });
    db.tables.kleon_messages = db.rows('kleon_messages').filter((entry) => entry.candidate_id !== p_candidate);
    for (const attempt of db.rows('kleon_attempts')) if (attempt.candidate_id === p_candidate) attempt.responses = {};
    for (const row of db.rows('kleon_progress')) if (row.candidate_id === p_candidate) row.data = {};
    db.tables.kleon_places = db.rows('kleon_places').filter((row) => row.candidate_id !== p_candidate);
    for (const table of ['kleon_evidence', 'kleon_checks']) db.tables[table] = db.rows(table).filter((row) => row.candidate_id !== p_candidate);
    for (const event of db.rows('kleon_events')) if (event.candidate_id === p_candidate && event.kind === 'note') event.data = {};
    return true;
  };
}
