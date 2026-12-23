// Runs on every Netlify deploy: refreshes games.json with up to 1,000 of GameMonetize's most played games.
// games.json in the repo is already a full list, so a deploy never depends on the feed answering:
// if the feed is down, rate limited, or returns fewer games than we already have, the existing file is kept.
import { readFileSync, writeFileSync } from "node:fs";

const MAX = 1000;
const FEEDS = [
  "https://rss.gamemonetize.com/rssfeed.php?format=json&category=All&type=html5&popularity=mostplayed&company=All&amount=All",
  "https://gamemonetize.com/feed.php?format=0&num=100&page=1",
];
const IO = /\.io\b|\bio\b|snake|arena|royale|multiplayer/i;
const CAT = { Puzzles: "Puzzle", ".IO": "IO", Boys: "Action", Girls: "Dress Up", "2 Player": "Multiplayer", Bejeweled: "Puzzle", Soccer: "Sports", Cooking: "Hypercasual" };
const slug = t => t.toLowerCase().replace(/&[a-z]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const clean = t => String(t || "").replace(/&ndash;/g, "-").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const short = (t, n) => (t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + "..." : t);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (ArcadeVault build)", Accept: "application/json" } });
      if (res.ok) {
        const list = JSON.parse(await res.text());
        if (Array.isArray(list) && list.length) return list;
      }
      console.log(`Feed answered ${res.status}, try ${i + 1} of 3`);
    } catch (e) { console.log(`Feed error (${e.message}), try ${i + 1} of 3`); }
    await sleep(4000 * (i + 1));
  }
  return [];
}

let flags = { broken: [], heavy: [], extra: [] };
try { flags = JSON.parse(readFileSync("game-flags.json", "utf8")); } catch (e) {}
const BROKEN = new Set(flags.broken), HEAVY = new Set(flags.heavy);

let current = [];
try { current = JSON.parse(readFileSync("games.json", "utf8")); } catch (e) {}

let raw = [];
for (const url of FEEDS) { raw = await get(url); if (raw.length) break; }

const all = [], seen = new Set();
for (const g of raw) {
  const title = clean(g.title);
  if (!title || !g.url || !g.thumb || BROKEN.has(g.url)) continue;
  let s = slug(title); if (!s || seen.has(s)) s += "-" + String(g.id).slice(0, 4); if (seen.has(s)) continue; seen.add(s);
  const cat = IO.test(title) ? "IO" : (CAT[g.category] || g.category || "Arcade");
  all.push({ id: String(g.id), slug: s, title, category: cat, url: g.url, thumb: g.thumb,
    description: short(clean(g.description), 320), instructions: short(clean(g.instructions), 200), ...(HEAVY.has(g.url) ? { heavy: 1 } : {}) });
  if (all.length >= MAX) break;
}

// hand-picked extras from game-flags.json (games that are not in the most-played feed)
for (const e of flags.extra || []) if (e && e.url && !all.some(g => g.url === e.url)) all.push(e);
let gm = (all.length >= current.length || all.length >= 300) ? all : current;
if (gm === current) console.log(`Feed gave ${all.length} games, keeping the existing ${current.length}`);
for (const e of flags.extra || []) if (e && e.url && !gm.some(g => g.url === e.url)) gm.push(e);

// Quality pass over both lists: drop junk (hint/cheat/guide/jigsaw apps, little-kid games, broken games) and cap
// clone-heavy series so the best-ranked ones stay. Lists are in popularity order, so the cap keeps the top ones.
let pg = [];
try { pg = JSON.parse(readFileSync("playgama-games.json", "utf8")); } catch (e) {}
const JUNK = /\b(hints?|cheats?|guide|walkthrough|tips|tricks|jigsaw|kindergarten|for kids|dentist|pregnan\w*|baby (?:taylor|hazel|panda))\b/i;
const CAPS = { obby: 25, brainrot: 12, squid: 6, stickman: 15, solitaire: 6, mahjong: 6, "among us": 4, "2048": 3, poppy: 5, sprunki: 5, "hidden object": 5, granny: 4, huggy: 4, minecraft: 4 };
const PG_MAX = 1150;
const used = {}, keepSlugs = new Set((flags.extra || []).map(e => e.slug));
const ok = g => {
  if (BROKEN.has(g.url) || BROKEN.has(g.slug)) return false;
  if (keepSlugs.has(g.slug)) return true;
  if (JUNK.test(g.title)) return false;
  const t = g.title.toLowerCase();
  for (const k in CAPS) if (t.includes(k)) { used[k] = (used[k] || 0) + 1; if (used[k] > CAPS[k]) return false; }
  return true;
};
const gmOut = [], pgOut = [];
for (let i = 0; i < Math.max(gm.length, pg.length); i++) {
  if (gm[i] && ok(gm[i])) gmOut.push(gm[i]);
  if (pg[i] && pgOut.length < PG_MAX && ok(pg[i])) pgOut.push(pg[i]);
}
writeFileSync("games.json", JSON.stringify(gmOut));
writeFileSync("playgama-games.json", JSON.stringify(pgOut));
console.log(`games.json: ${gmOut.length} games, playgama-games.json: ${pgOut.length} games (${gmOut.length + pgOut.length} total)`);
