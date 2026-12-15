// Fills in the title and cover of every record in src/data/records.json from
// Spotify's oEmbed endpoint (no login needed). To add a record, append
// { "url": "https://open.spotify.com/album/…" } to "records" (an album,
// playlist or track link), then run `npm run records`.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const file = resolve(import.meta.dirname, "../src/data/records.json");
const data = JSON.parse(readFileSync(file, "utf8"));

let filled = 0, failed = [];
for (const record of data.records) {
  // drop the share-tracking query string Spotify appends to copied links
  record.url = record.url.split("?")[0];
  if (record.title && record.cover) continue;
  const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(record.url)}`);
  if (!res.ok) { failed.push(record.url); continue; }
  const { title, thumbnail_url } = await res.json();
  record.title ??= title;
  record.cover ??= thumbnail_url;
  filled++;
  console.log(`✓ ${record.title}`);
}

writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
console.log(`\n${filled} filled in, ${data.records.length - filled - failed.length} already complete`);
if (failed.length) console.log(`Spotify returned no data for:\n  ${failed.join("\n  ")}`);
