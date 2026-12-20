// Runs on every Netlify deploy, after refresh-games.mjs.
// Writes one plain HTML page per game (/game/<slug>/), one per category (/category/<slug>/),
// an all-games index (/games/) and sitemap.xml, so search engines can find every game.
// The pages are generated, so they are not kept in git (see .gitignore).
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";

const SITE = "https://arcadevaultgames.com";
const read = f => { try { return JSON.parse(readFileSync(f, "utf8")); } catch (e) { return []; } };
const gm = read("games.json"), pg = read("playgama-games.json");
const games = [];
for (let i = 0; i < Math.max(gm.length, pg.length); i++) { if (gm[i]) games.push(gm[i]); if (pg[i]) games.push(pg[i]); }
const seen = new Set();
const list = games.filter(g => g && g.slug && /^[a-z0-9-]+$/.test(g.slug) && /^https:\/\//.test(g.url || "") && !seen.has(g.slug) && seen.add(g.slug));

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const cut = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "..." : t; };
const today = new Date().toISOString().slice(0, 10);

const css = `:root{--bg:#09090d;--p1:#13131b;--line:#272736;--ink:#f4f4f8;--mut:#9898b0;--lime:#c6ff00;--pink:#ff2e88}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
a{color:var(--lime)}.w{max-width:1100px;margin:0 auto;padding:0 18px}
header{border-bottom:1px solid var(--line)}header .w{display:flex;align-items:center;gap:14px;height:64px}
.logo{display:flex;align-items:center;gap:10px;color:var(--ink);text-decoration:none;font-weight:800;font-size:1.2rem}.logo b{color:var(--lime)}
header nav{margin-left:auto;display:flex;gap:18px}header nav a{color:var(--mut);text-decoration:none}header nav a:hover{color:var(--ink)}
.crumb{margin:18px 0 6px;color:var(--mut);font-size:.9rem}.crumb a{color:var(--mut)}
h1{margin:6px 0 14px;font-size:clamp(1.7rem,4vw,2.5rem);line-height:1.15}
.hero{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:26px;align-items:start}
.shot{position:relative;display:block;aspect-ratio:4/3;border-radius:14px;overflow:hidden;background:var(--p1);border:1px solid var(--line)}
.shot img{width:100%;height:100%;object-fit:cover;display:block}
.cta{display:inline-flex;align-items:center;gap:10px;margin:4px 0 18px;padding:14px 26px;border-radius:12px;background:var(--lime);color:#111;font-weight:800;font-size:1.1rem;text-decoration:none;box-shadow:0 4px 0 #7fa300}
.cta:hover{filter:brightness(1.06)}.tag{display:inline-block;margin-bottom:12px;padding:3px 10px;border-radius:99px;border:1px solid var(--line);color:var(--mut);font-size:.85rem;text-decoration:none}
p{margin:0 0 14px}.mut{color:var(--mut)}h2{margin:34px 0 14px;font-size:1.3rem}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px;padding:0;margin:0;list-style:none}
.grid a{display:block;color:var(--ink);text-decoration:none;font-size:.92rem}.grid img{display:block;margin-bottom:6px;width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px;background:var(--p1);border:1px solid var(--line)}
.cats{display:flex;flex-wrap:wrap;gap:10px;padding:0;list-style:none}.cats a{display:block;padding:8px 14px;border-radius:10px;background:var(--p1);border:1px solid var(--line);color:var(--ink);text-decoration:none}
footer{margin-top:50px;border-top:1px solid var(--line);padding:22px 0 40px;color:var(--mut);font-size:.9rem}footer a{color:var(--mut);margin-right:16px}
@media(max-width:760px){.hero{grid-template-columns:1fr}header nav{display:none}}`;

const shell = ({ title, desc, path, body, ld, image }) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="google-adsense-account" content="ca-pub-1936106735207330">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${path}"><link rel="icon" href="/logo.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="theme-color" content="#09090d">
<meta property="og:type" content="website"><meta property="og:site_name" content="ArcadeVault"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${image || SITE + "/og-image.png"}"><meta name="twitter:card" content="summary_large_image">
${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>` : ""}
<style>${css}</style></head><body>
<header><div class="w"><a class="logo" href="/"><img src="/logo.svg" alt="" width="34" height="34">Arcade<b>Vault</b></a><nav><a href="/">Home</a><a href="/games/">All games</a><a href="/#/favorites">Favorites</a></nav></div></header>
<main class="w">${body}</main>
<footer><div class="w"><a href="/#/about">Contact</a><a href="/#/privacy">Privacy</a><a href="/#/terms">Terms</a><span>&copy; ${new Date().getFullYear()} ArcadeVault. Games are made by their developers; names and art belong to their owners.</span></div></footer>
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "779896f7bc604b378f79d8fbd516db56"}'></script>
</body></html>`;

const card = g => `<li><a href="/game/${g.slug}/"><img loading="lazy" src="${esc(g.thumb)}" alt="${esc(g.title)}" width="320" height="240">${esc(g.title)}</a></li>`;
const cats = [...new Set(list.map(g => g.category || "Arcade"))].sort();
const byCat = Object.fromEntries(cats.map(c => [c, list.filter(g => (g.category || "Arcade") === c)]));

for (const d of ["game", "category", "games", "unblocked-games"]) rmSync(d, { recursive: true, force: true });

for (const g of list) {
  const c = g.category || "Arcade", cs = slugify(c);
  const more = byCat[c].filter(x => x !== g).slice(0, 12);
  const desc = cut(`Play ${g.title} unblocked, free online. ` + (g.description || "No download needed."), 155);
  const body = `<p class="crumb"><a href="/">Home</a> / <a href="/category/${cs}/">${esc(c)} games</a></p>
<h1>${esc(g.title)}</h1>
<div class="hero"><a class="shot" href="/#/game/${g.slug}"><img src="${esc(g.thumb)}" alt="${esc(g.title)} gameplay" width="640" height="480"></a>
<div><a class="tag" href="/category/${cs}/">${esc(c)}</a><br><a class="cta" href="/#/game/${g.slug}">&#9654; Play ${esc(g.title)} now</a>
<p>${esc(cut(g.description || "", 700)) || `Play ${esc(g.title)} free online, right in your browser on computer or phone.`}</p>
${g.instructions ? `<p><b>How to play:</b> ${esc(g.instructions)}</p>` : ""}
<p class="mut">Play ${esc(g.title)} unblocked and free on ArcadeVault. No download, no sign-up, works on computer, Chromebook and phone.</p></div></div>
${more.length ? `<h2>More ${esc(c.toLowerCase())} games</h2><ul class="grid">${more.map(card).join("")}</ul>` : ""}`;
  const ld = { "@context": "https://schema.org", "@type": "VideoGame", name: g.title, url: `${SITE}/game/${g.slug}/`, image: g.thumb, description: desc, genre: c, gamePlatform: "Web browser", applicationCategory: "Game", operatingSystem: "Any", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } };
  mkdirSync(`game/${g.slug}`, { recursive: true });
  writeFileSync(`game/${g.slug}/index.html`, shell({ title: `${cut(g.title, 34)} Unblocked - Play Free | ArcadeVault`, desc, path: `/game/${g.slug}/`, body, ld, image: g.thumb }));
}

for (const c of cats) {
  const cs = slugify(c), l = byCat[c];
  const body = `<p class="crumb"><a href="/">Home</a> / <a href="/games/">All games</a></p><h1>${esc(c)} games</h1>
<p class="mut">${l.length} free ${esc(c.toLowerCase())} games you can play right in your browser. No downloads, no sign-up.</p>
<ul class="grid">${l.map(card).join("")}</ul>`;
  mkdirSync(`category/${cs}`, { recursive: true });
  writeFileSync(`category/${cs}/index.html`, shell({ title: `${c} Games Unblocked - Play Free | ArcadeVault`, desc: `Play ${l.length} free ${c.toLowerCase()} games unblocked online. No downloads, no sign-up, on computer or phone.`, path: `/category/${cs}/`, body }));
}

mkdirSync("games", { recursive: true });
writeFileSync("games/index.html", shell({ title: "All Free Unblocked Games Online | ArcadeVault", desc: `Browse all ${list.length} free unblocked browser games on ArcadeVault by category. No downloads, works on Chromebook, computer and phone.`, path: "/games/",
  body: `<h1>All games</h1><ul class="cats">${cats.map(c => `<li><a href="/category/${slugify(c)}/">${esc(c)} (${byCat[c].length})</a></li>`).join("")}</ul>
${cats.map(c => `<h2><a href="/category/${slugify(c)}/">${esc(c)} games</a></h2><ul class="grid">${byCat[c].slice(0, 12).map(card).join("")}</ul>`).join("")}` }));

mkdirSync("unblocked-games", { recursive: true });
const top = list.slice(0, 60);
writeFileSync("unblocked-games/index.html", shell({ title: "Unblocked Games - Play Free Online Games | ArcadeVault", desc: `Unblocked games you can play free in your browser: ${list.length} games, no downloads, works on Chromebook, computer and phone.`, path: "/unblocked-games/",
  body: `<h1>Unblocked games</h1><p class="mut">${list.length} free games that run right in your browser. No downloads, no sign-up, and they work on Chromebook, computer and phone.</p>
<ul class="cats">${cats.map(c => `<li><a href="/category/${slugify(c)}/">${esc(c)} games</a></li>`).join("")}</ul>
<h2>Most played unblocked games</h2><ul class="grid">${top.map(card).join("")}</ul>` }));
const urls = ["/", "/unblocked-games/", "/games/", ...cats.map(c => `/category/${slugify(c)}/`), ...list.map(g => `/game/${g.slug}/`)];
writeFileSync("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod></url>`).join("\n")}\n</urlset>\n`);
console.log(`SEO pages: ${list.length} games, ${cats.length} categories, ${urls.length} URLs in sitemap.xml`);
