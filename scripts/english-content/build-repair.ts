// Builds a migration that corrects English lessons which are already published.
// build-seed.ts and build-intensive-seed.ts only ever add lessons; this script is for changed ones.
//
//   deno run --no-lock -A scripts/english-content/build-repair.ts <migration-file> --base=origin/main --hashes=<file.json>
//   deno run --no-lock -A scripts/english-content/build-repair.ts --hash-sql --base=origin/main
//
// A lesson is "changed" when its authored file differs from the one at --base.
// --hash-sql prints a read-only query; run it on the database and save the rows ({service, slug, hash}) as --hashes.
// The migration changes a lesson only while its live text still has that hash, so an edit made in the
// content studio in the meantime is never overwritten. The old text is kept in a backup table first.
import { normalizeStudioItem, STUDIO_SKILLS, type StudioServiceKey } from "../../supabase/functions/_shared/english-content-studio.ts";
import { splitGuide } from "./intensive-unit.ts";

type Row = Record<string, unknown>;
type Fix = { service: string; slug: string; parent: Row; children: Row[]; registry: Row | null };

const flag = (name: string) => Deno.args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const base = flag("base") ?? "origin/main";
const output = Deno.args.find((arg) => !arg.startsWith("--"));
const root = "supabase/content/english";
const SKILLS = ["reading", "grammar", "immersion"] as const;
const BACKUP = "english_lesson_backup_20270103";

const changedFiles = (dir: string): string[] => {
  const out = new Deno.Command("git", { args: ["diff", "--name-only", "--diff-filter=M", base, "--", dir] }).outputSync();
  if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
  return new TextDecoder().decode(out.stdout).split("\n").filter((path) => path.endsWith(".json")).sort();
};

const fixes: Fix[] = [];
for (const skill of SKILLS) {
  for (const path of changedFiles(`${root}/${skill}`)) {
    const file = JSON.parse(Deno.readTextFileSync(path));
    const result = normalizeStudioItem(skill as StudioServiceKey, { status: "published", sort_order: 200, ...file.item }, file.children ?? []);
    if (!result.ok) throw new Error(`${path}: ${JSON.stringify(result.errors)}`);
    const { id: _id, slug, ...parent } = result.parent as Row;
    fixes.push({
      service: skill, slug: String(slug), parent,
      children: result.children.map((child) => { const { id: _child, ...row } = child as Row; return row; }),
      registry: (({ id: _registry, ...row }) => row)(result.registry as Row),
    });
  }
}
for (const path of changedFiles(`${root}/intensive`)) {
  const unit = splitGuide(JSON.parse(Deno.readTextFileSync(path)));
  fixes.push({ service: "intensive", slug: unit.slug, parent: { title: unit.title, summary: unit.summary, packet: unit }, children: [], registry: null });
}

const NOT_TEXT = `array['id','product_id','language_id','created_by','updated_by','created_at','updated_at','sort_order','position','metadata']`;
const hashOf = (service: string, row: string): string => {
  const own = `(to_jsonb(${row}) - ${NOT_TEXT})::text`;
  if (service === "intensive" || service === "reading") return `md5(${own})`;
  const { childTable, childForeignKey } = STUDIO_SKILLS[service as StudioServiceKey];
  const order = service === "immersion" ? "c.step_index" : "c.sort_order, c.title, c.prompt_text";
  return `md5(${own} || coalesce((select string_agg((to_jsonb(c) - ${NOT_TEXT} - '${childForeignKey}')::text, '|' order by ${order}) from public.${childTable} c where c.${childForeignKey} = ${row}.id), ''))`;
};
const scope = (service: string, row: string) => service === "intensive"
  ? "true"
  : `${row}.language_id = (select id from public.languages where code = 'en') and ${row}.product_id = (select p.id from public.products p where lower(coalesce(p.metadata->>'slug','')) = 'english-${service}' order by p.created_at limit 1)`;
const tableOf = (service: string) => service === "intensive" ? "english_intensive_units" : STUDIO_SKILLS[service as StudioServiceKey].table;
const services = [...new Set(fixes.map((fix) => fix.service))];

if (Deno.args.includes("--hash-sql")) {
  console.log(services.map((service) =>
    `select '${service}' service, t.slug, ${hashOf(service, "t")} hash from public.${tableOf(service)} t where ${scope(service, "t")} and t.slug in (${fixes.filter((fix) => fix.service === service).map((fix) => `'${fix.slug}'`).join(",")})`
  ).join("\nunion all\n") + ";");
  Deno.exit(0);
}

const hashFile = flag("hashes");
if (!output || !hashFile) throw new Error("usage: build-repair.ts <migration-file> --base=<ref> --hashes=<file.json>");
const hashes = new Map((JSON.parse(Deno.readTextFileSync(hashFile)) as { service: string; slug: string; hash: string }[]).map((row) => [`${row.service}/${row.slug}`, row.hash]));
const missing = fixes.filter((fix) => !hashes.has(`${fix.service}/${fix.slug}`));
if (missing.length) throw new Error(`no live hash for: ${missing.map((fix) => `${fix.service}/${fix.slug}`).join(", ")}`);

const TAG = "$fix$";
const literal = (value: unknown) => {
  const text = JSON.stringify(value);
  if (text.includes(TAG)) throw new Error(`content contains ${TAG}`);
  return `${TAG}${text}${TAG}`;
};
const name = output.split(/[\\/]/).pop()!.replace(/\.sql$/, "");

const block = (service: string): string => {
  const mine = fixes.filter((fix) => fix.service === service);
  const table = tableOf(service);
  const columns = Object.keys(mine[0].parent);
  for (const fix of mine) if (Object.keys(fix.parent).join() !== columns.join()) throw new Error(`${service}/${fix.slug}: different columns`);
  const { childTable, childForeignKey } = service === "intensive" ? { childTable: null, childForeignKey: null } : STUDIO_SKILLS[service as StudioServiceKey];
  // Live labels in metadata are kept, new ones are added.
  const value = (column: string) => column === "metadata" ? "coalesce(t.metadata, '{}'::jsonb) || coalesce(r.metadata, '{}'::jsonb)" : `r.${column}`;
  const lines = [`  for v_fix in select * from lesson_fix where service = '${service}' order by slug loop
    v_id := null;
    select ${service === "intensive" ? "gen_random_uuid()" : "t.id"}, ${hashOf(service, "t")} into v_id, v_hash
      from public.${table} t where ${scope(service, "t")} and t.slug = v_fix.slug;
    if v_id is null or v_hash is distinct from v_fix.expected then
      v_skipped := v_skipped + 1;
      raise notice 'left alone (missing, already corrected or edited since): ${service} %', v_fix.slug;
      continue;
    end if;
    insert into public.${BACKUP} (service, slug, old_row, old_children)
      select '${service}', t.slug, to_jsonb(t), ${childTable ? `coalesce((select jsonb_agg(to_jsonb(c)) from public.${childTable} c where c.${childForeignKey} = t.id), '[]'::jsonb)` : "'[]'::jsonb"}
      from public.${table} t where ${scope(service, "t")} and t.slug = v_fix.slug
      on conflict (service, slug) do nothing;
    update public.${table} t set ${columns.map((column) => `${column} = ${value(column)}`).join(", ")}
      from jsonb_populate_record(null::public.${table}, v_fix.parent) r
      where ${service === "intensive" ? "t.slug = v_fix.slug" : "t.id = v_id"};`];
  if (childTable) {
    const childColumns = Object.keys(mine[0].children[0]);
    for (const fix of mine) for (const child of fix.children) if (Object.keys(child).join() !== childColumns.join()) throw new Error(`${service}/${fix.slug}: different child columns`);
    lines.push(`    delete from public.${childTable} where ${childForeignKey} = v_id;
    insert into public.${childTable} (${childForeignKey}, ${childColumns.join(", ")})
      select v_id, ${childColumns.map((column) => `r.${column}`).join(", ")} from jsonb_populate_recordset(null::public.${childTable}, v_fix.children) r;`);
  }
  if (service !== "intensive") {
    const registry = ["title", "description", "subskill_keys", "cefr_level", "difficulty", "estimated_minutes", "tags", "payload_json"];
    lines.push(`    update public.learning_content_registry_items g set ${registry.map((column) => `${column} = r.${column}`).join(", ")}, updated_at = now()
      from jsonb_populate_record(null::public.learning_content_registry_items, v_fix.registry) r
      where g.source_table = '${table}' and g.source_record_id = v_id;`);
  }
  lines.push("    v_done := v_done + 1;\n  end loop;");
  return lines.join("\n");
};

const undo = (service: string): string => {
  const table = tableOf(service);
  const columns = Object.keys(fixes.find((fix) => fix.service === service)!.parent);
  const { childTable, childForeignKey } = service === "intensive" ? { childTable: null, childForeignKey: null } : STUDIO_SKILLS[service as StudioServiceKey];
  const from = `public.${BACKUP} b where b.service = '${service}'`;
  return [
    `update public.${table} t set ${columns.map((column) => `${column} = r.${column}`).join(", ")}
  from public.${BACKUP} b, jsonb_populate_record(null::public.${table}, b.old_row) r
  where b.service = '${service}' and ${service === "intensive" ? "t.slug = b.slug" : "t.id = r.id"};`,
    ...(childTable ? [
      `delete from public.${childTable} where ${childForeignKey} in (select (b.old_row->>'id')::uuid from ${from});`,
      `insert into public.${childTable} select r.* from public.${BACKUP} b, jsonb_populate_recordset(null::public.${childTable}, b.old_children) r where b.service = '${service}';`,
    ] : []),
  ].join("\n");
};

const counts = services.map((service) => `${fixes.filter((fix) => fix.service === service).length} ${service}`).join(", ");
Deno.writeTextFileSync(output, `-- Corrects English lessons that are already published: ${counts}.
-- GENERATED by scripts/english-content/build-repair.ts. Do not edit by hand.
-- The old text goes to public.${BACKUP} first. A lesson is changed only while its live text is
-- exactly what was reviewed, so later edits are never overwritten and running this twice changes nothing.
-- UNDO: scripts/english-content/undo/${name}.sql
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

create table if not exists public.${BACKUP} (
  service text not null, slug text not null, old_row jsonb not null, old_children jsonb not null,
  saved_at timestamptz not null default now(), primary key (service, slug)
);
alter table public.${BACKUP} enable row level security;
revoke all on public.${BACKUP} from public, anon, authenticated;

create temp table lesson_fix (service text, slug text, expected text, parent jsonb, children jsonb, registry jsonb) on commit drop;
${fixes.map((fix) => `insert into lesson_fix values ('${fix.service}', '${fix.slug}', '${hashes.get(`${fix.service}/${fix.slug}`)}', ${literal(fix.parent)}, ${literal(fix.children)}, ${literal(fix.registry)});`).join("\n")}

do $$
declare
  v_fix record; v_id uuid; v_hash text; v_done int := 0; v_skipped int := 0;
begin
${services.map(block).join("\n")}
  raise notice 'corrected %, left alone %', v_done, v_skipped;
end
$$;
commit;
`);
Deno.mkdirSync("scripts/english-content/undo", { recursive: true });
Deno.writeTextFileSync(`scripts/english-content/undo/${name}.sql`, `-- Puts back the lesson text replaced by supabase/migrations/${name}.sql. GENERATED by build-repair.ts.
-- The lesson catalogue (learning_content_registry_items) keeps the new descriptions, which is harmless.
begin;
${services.map(undo).join("\n")}
commit;
`);
console.log(`${fixes.length} corrections (${counts}) -> ${output}`);
