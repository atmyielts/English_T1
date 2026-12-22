// Tells Bing, Yandex and the others that take part in IndexNow which public pages of Noeos are new or changed. Google doesn't:
// it reads the sitemap. Run it once after a release that added or changed pages: node apps/noeos/tell-search.mjs [--send]
// The key is not a secret. It only shows that whoever sends the list can also put a file on the site.
const host = 'noeos.schood.online', key = '40474179b9784b726099c3db4ae3fed5';
const sitemap = await (await fetch(`https://${host}/sitemap.xml`)).text(), urls = [...new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]))].filter((u) => new URL(u).host === host);
const there = (await (await fetch(`https://${host}/${key}.txt`)).text()).trim() === key;
console.log(`${urls.length} pages, the key file is ${there ? 'there' : 'not there yet'}`);
if (process.argv.includes('--send')) {
  if (!there || !urls.length) process.exit(1);
  const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host, key, keyLocation: `https://${host}/${key}.txt`, urlList: urls }) });
  console.log(r.status, r.statusText); process.exit(r.ok ? 0 : 1);
}
