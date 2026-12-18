// Runs on every Netlify deploy: pulls up to 1,000 games from the GameMonetize feed into games.json,
// tags .io-style games, and puts trending styles (io, survival, shooters, driving, stickman, animals) first.
// If the feed can't be reached, the games.json already in the folder is kept.
import { writeFileSync } from "node:fs";
const PAGES = 10, PER_PAGE = 100;
const HOT = /\.io\b|\bio\b|snake|surviv|battle|arena|royale|zombie|shoot|sniper|gun|stickman|drift|drive|moto|stunt|car|race|wrestl|brawl|animal|dino|monkey|run\b|parkour|obby/i;
const IO = /\.io\b|\bio\b|snake|arena|royale|multiplayer/i;
const slug = t => t.toLowerCase().replace(/&[a-z]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const clean = t => String(t || "").replace(/&ndash;/g, "-").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const all = [], seen = new Set();
try {
  for (let p = 1; p <= PAGES; p++) {
    const res = await fetch(`https://gamemonetize.com/feed.php?format=0&num=${PER_PAGE}&page=${p}`);
    const list = await res.json();
    if (!Array.isArray(list) || !list.length) break;
    for (const g of list) {
      const title = clean(g.title);
      let s = slug(title); if (!s || seen.has(s)) s += "-" + String(g.id).slice(0, 4); seen.add(s);
      all.push({ id: g.id, slug: s, title, category: IO.test(title) ? "IO" : g.category, url: g.url, thumb: g.thumb,
        description: clean(g.description), instructions: clean(g.instructions), hot: HOT.test(title) });
    }
  }
  if (all.length) {
    all.sort((a, b) => (b.hot - a.hot)); // stable: keeps the feed's order inside each group
    writeFileSync("games.json", JSON.stringify(all));
    console.log(`games.json: ${all.length} games, ${all.filter(g => g.hot).length} trending-style`);
  }
} catch (e) { console.log("Feed not reachable, keeping existing games.json:", e.message); }
