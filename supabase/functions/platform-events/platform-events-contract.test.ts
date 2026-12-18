import {
  assert,
  assertEquals,
  assertMatch,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";

const source = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
const migration = await Deno.readTextFile(
  new URL("../../migrations/20260821120000_platform_journey_measurement.sql", import.meta.url),
);

Deno.test("public journey intake is allow-listed, origin-bound, rate-limited, and PII-bounded", () => {
  assertStringIncludes(source, "EVENT_NAMES = new Set");
  assertStringIncludes(source, "allowedOrigin(origin)");
  assertStringIncludes(source, "PUBLIC_JOURNEY_HASH_SECRET");
  assertStringIncludes(source, "platform_journey_rate_limit_consume");
  assertStringIncludes(source, "SENSITIVE_METADATA_KEY");
  assert(!source.includes("ip:"), "raw IP addresses must not be inserted");
  assert(!source.includes("referrer:"), "full referrers must not be inserted");
});

Deno.test("journey tables are service-role-only and automatically retained", () => {
  assertStringIncludes(migration, "alter table public.platform_journey_events enable row level security");
  assertMatch(migration, /revoke all on table public\.platform_journey_events from public, anon, authenticated/i);
  assertMatch(migration, /grant select, insert, delete on table public\.platform_journey_events to service_role/i);
  assertStringIncludes(migration, "admin_platform_journey_funnel");
  assertStringIncludes(migration, "platform-journey-retention-v1");
  assertStringIncludes(migration, "created_at < now() - interval '180 days'");
});

Deno.test("result-card events and surfaces agree across the client, this function and the migration", async () => {
  const client = await Deno.readTextFile(new URL("../../../packages/journey-analytics/src/index.ts", import.meta.url));
  const shareMigration = await Deno.readTextFile(
    new URL("../../migrations/20261219400000_result_share_journey_events.sql", import.meta.url),
  );
  const quoted = (block: string, quote: string) => [...block.matchAll(new RegExp(`${quote}([a-z_]+)${quote}`, "g"))].map((m) => m[1]).sort();
  const between = (text: string, start: string, end: string) => text.slice(text.indexOf(start), text.indexOf(end, text.indexOf(start)));

  const functionEvents = quoted(between(source, "EVENT_NAMES = new Set([", "]);"), '"');
  const functionSurfaces = quoted(between(source, "SURFACES = new Set([", "]);"), '"');
  const clientEvents = quoted(between(client, "export type JourneyEventName", ";"), "'");
  const clientSurfaces = quoted(between(client, "export type JourneySurface", ";"), "'");
  const migrationEvents = quoted(between(shareMigration, "check (event_name in (", "))"), "'");
  const migrationSurfaces = quoted(between(shareMigration, "check (surface in (", "))"), "'");

  for (const name of ["result_card_shared", "result_card_opened"]) assert(functionEvents.includes(name), name);
  for (const surface of ["ielts_practice", "sat_practice"]) assert(functionSurfaces.includes(surface), surface);
  assertEquals(clientEvents, functionEvents);
  assertEquals(migrationEvents, functionEvents);
  assertEquals(clientSurfaces, functionSurfaces);
  assertEquals(migrationSurfaces, functionSurfaces);
  assertStringIncludes(shareMigration, "not valid");
});
