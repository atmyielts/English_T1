import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildExamSeedSql } from "./build-exam-seed.ts";

const root = new URL("../../", import.meta.url);
const path = (relative: string) => decodeURIComponent(new URL(relative, root).pathname).replace(/^\/([A-Za-z]:)/, "$1");

const seeds = [
  { file: "20261026100100_english_exam_papers_seed.sql", from: 1, to: 3 },
  { file: "20270101120000_english_exam_papers_4_to_10.sql", from: 4, to: 10 },
];

Deno.test("exam practice papers validate and their seed migrations are up to date", () => {
  let total = 0;
  for (const { file, from, to } of seeds) {
    const { sql, problems, count } = buildExamSeedSql(path("supabase/content/english/exam"), { from, to });
    assertEquals(problems, []);
    assertEquals(count, to - from + 1);
    total += count;
    // Line endings may be CRLF in a Windows checkout.
    const migration = Deno.readTextFileSync(path(`supabase/migrations/${file}`)).replace(/\r\n/g, "\n");
    assertEquals(migration === sql, true, `run scripts/english-content/build-exam-seed.ts to rebuild ${file}`);
  }
  const papers = [...Deno.readDirSync(path("supabase/content/english/exam"))].filter((entry) => entry.name.endsWith(".json")).length;
  assertEquals(papers, total, "a paper is in no migration");
});
