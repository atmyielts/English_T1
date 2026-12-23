import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { noeosTakesEssays, takeToNoeosUrl } from "../src/lib/noeosLink.ts";

// The wording file names its types without ".ts", as the app's own build allows; Deno's type check does not. So it is loaded by address.
const { writingCatalog } = await import(new URL("../src/skills/writing/i18n.ts", import.meta.url).href) as { writingCatalog: Record<string, Record<string, string>> };

const id = "11111111-1111-4111-8111-111111111111";
const answer = (status: number, body: string) => (() => Promise.resolve(new Response(body, { status }))) as typeof fetch;

Deno.test("the way to Noeos carries the attempt's number and the language, nothing else", () => {
  const url = new URL(takeToNoeosUrl(id, "uz")!);
  assertEquals(url.origin + url.pathname, "https://noeos.schood.online/take");
  assertEquals([...url.searchParams], [["from", "english-writing"], ["id", id], ["lang", "uz"]]);
  for (const bad of [null, undefined, "", "1", `${id}/../x`]) assertEquals(takeToNoeosUrl(bad), null);
});

Deno.test("without a Noeos that can take an essay there is no link, and the next essay asks again", async () => {
  assertEquals(await noeosTakesEssays(answer(404, "")), false);
  assertEquals(await noeosTakesEssays(answer(200, "<!doctype html>")), false);
  assertEquals(await noeosTakesEssays((() => Promise.reject(new TypeError("offline"))) as typeof fetch), false);
  assertEquals(await noeosTakesEssays(answer(200, '{"from":["something-else"]}')), false);
  const file = await Deno.readTextFile(new URL("../../noeos/public/take.json", import.meta.url));
  assertEquals(await noeosTakesEssays(answer(200, file)), true);
  assertEquals(await noeosTakesEssays(answer(404, "")), true, "one answer serves the whole visit");
});

Deno.test("Noeos lets another Schood address read that file and serves the page it leads to", async () => {
  const read = async (name: string) => (await Deno.readTextFile(new URL(`../../noeos/public/${name}`, import.meta.url))).replaceAll("\r\n", "\n");
  assert(/\n\/take\.json\n  Access-Control-Allow-Origin: \*\n/.test(await read("_headers")));
  assert(/^\/take \/app 200$/m.test(await read("_redirects")));
});

Deno.test("the link is written in English, Russian and Uzbek", () => {
  for (const key of ["title", "lead", "take"]) {
    const [en, ru, uz] = (["en", "ru", "uz"] as const).map((locale) => writingCatalog[locale][`writing.noeos.${key}`]);
    assert(en && ru && uz && ru !== en && uz !== en, key);
    assert(!/[og]['’‘]/i.test(uz), `${key} uses the ʻ letter`);
  }
});
