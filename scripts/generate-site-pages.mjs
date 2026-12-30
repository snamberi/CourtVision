// Renders src/content/sitePages.json into plain, crawlable HTML pages in public/ (About, How to Play, the guides, FAQ,
// Changelog): readable without JavaScript, for players, search engines and ad reviewers. Edit the JSON, not the pages.
//   npm run generate:pages
import { UPDATE_50 } from '../src/content/update50.ts';
import { UPDATE_50_1 } from '../src/content/update501.ts';
import { UPDATE_51 } from '../src/content/update51.ts';
import { UPDATE_51_1 } from '../src/content/update511.ts';
import { UPDATE_51_2 } from '../src/content/update512.ts';
import { UPDATE_51_3 } from '../src/content/update513.ts';
import { UPDATE_51_4 } from '../src/content/update514.ts';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const content = JSON.parse(readFileSync(join(root, 'src', 'content', 'sitePages.json'), 'utf8'));
// The Simulation Lab: studies written by hand (labPages.json) around tables made by the game's engine (npm run lab).
const lab = JSON.parse(readFileSync(join(root, 'src', 'content', 'labPages.json'), 'utf8'));
const labResults = JSON.parse(readFileSync(join(root, 'src', 'content', 'labResults.json'), 'utf8'));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** **bold** and [label](url); site links are made relative to the page's folder. */
function inline(text, prefix) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => /^https?:/.test(url)
      ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
      : /^mailto:/.test(url) ? `<a href="${url}">${label}</a>`
      : `<a href="${prefix}${url}">${label}</a>`);
}

function block(b, prefix, from) {
  switch (b.type) {
    case 'p': return `<p>${inline(b.text, prefix)}</p>`;
    case 'ul': return `<ul>\n${b.items.map((i) => `  <li>${inline(i, prefix)}</li>`).join('\n')}\n</ul>`;
    case 'ol': return `<ol>\n${b.items.map((i) => `  <li>${inline(i, prefix)}</li>`).join('\n')}\n</ol>`;
    case 'table':
      return `<div class="table-wrap"><table>\n<thead><tr>${b.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>\n<tbody>\n${
        b.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('\n')}\n</tbody></table></div>`;
    case 'results': return labBlock(b.name, b.caption);
    default: throw new Error(`Unknown block type ${b.type} in ${from}`);
  }
}

const NICKNAMES = { ATL: 'Hawks', BOS: 'Celtics', CHI: 'Bulls', CLE: 'Cavaliers', DAL: 'Mavericks', DEN: 'Nuggets', DET: 'Pistons', GSW: 'Warriors', HOU: 'Rockets', IND: 'Pacers', LAC: 'Clippers', LAL: 'Lakers', MIA: 'Heat', MIL: 'Bucks', NJN: 'Nets', NYK: 'Knicks', OKC: 'Thunder', ORL: 'Magic', PHI: '76ers', PHO: 'Suns', POR: 'Trail Blazers', SAS: 'Spurs', SEA: 'SuperSonics', TOR: 'Raptors', UTA: 'Jazz' };
const nick = (id) => { const n = NICKNAMES[id.split('@')[0]]; if (!n) throw new Error(`No nickname for ${id}`); return n; };
const seasonOf = (id) => { const y = Number(id.split('@')[1]); return `${y - 1}-${String(y % 100).padStart(2, '0')}`; };
const teamName = (id) => `${seasonOf(id)} ${nick(id)}`;
const ERA_NAMES = { '60s': '1960s', '70s': '1970s', '80s': '1980s', '90s': '1990s', '00s': '2000s', '10s': '2010s', '20s': 'Today' };
const figure = (caption, body) => `<figure class="study">${body}<figcaption>${esc(caption)}</figcaption></figure>`;
const grid = (caption, columns, rows) => figure(caption, `<div class="table-wrap"><table>\n<thead><tr>${columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>\n<tbody>\n${rows.map((r) => `<tr>${r.map((c, i) => i ? `<td>${esc(String(c))}</td>` : `<th scope="row">${esc(String(c))}</th>`).join('')}</tr>`).join('\n')}\n</tbody></table></div>`);
/** Bars with their numbers written out, so they read the same with a screen reader or without styles. */
const bars = (caption, rows) => figure(caption, `<ul class="bars">${rows.map(([label, value, tone]) => `<li><span>${esc(label)}</span><span class="track"><span class="bar${tone ? ` ${tone}` : ''}" style="width:${value}%"></span></span><b>${value.toFixed(value % 1 ? 1 : 0)}%</b></li>`).join('')}</ul>`);
function labBlock(name, caption) {
  const R = labResults.results, pick = (start) => Object.entries(R).filter(([k]) => k.startsWith(start)).map(([k, v]) => [k.slice(start.length), v]);
  const greatWins = () => { const w = Object.fromEntries(labResults.great.map((t) => [t, {}]));
    for (const [k, v] of pick('great/')) { const [a, b] = k.split('/'); for (const [e, [x, y]] of Object.entries(v)) { w[a][e] = (w[a][e] ?? 0) + x; w[b][e] = (w[b][e] ?? 0) + y; } } return w; };
  const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  switch (name) {
    case 'match': return bars(caption, ['70s', '80s', '90s', '00s', '10s', '20s'].flatMap((e) => ['GSW@2017', 'GSW@2016'].map((w, i) => { const v = R[`match/CHI@1996/${w}/${e}`]; return [`${e === '20s' ? "Today's" : ERA_NAMES[e]} rules, ${seasonOf(w)} Warriors`, Math.round(v.b / (v.a + v.b) * 100), i ? 'alt' : '']; })));
    case 'box': return grid(caption, ['Player', 'Team', 'Points', 'Rebounds', 'Assists'], R['box/CHI@1996/GSW@2017/90s'].map(([t, n, p, r, a]) => [n, nick(t), p.toFixed(1), r.toFixed(1), a.toFixed(1)]));
    case 'great': { const w = greatWins(), games = (labResults.great.length - 1) * 168; return bars(caption, labResults.great.map((t) => [t, total(w[t]) / games * 100]).sort((a, b) => b[1] - a[1]).map(([t, v], i) => [`${i + 1}. ${teamName(t)} (${labResults.names[t].record})${labResults.names[t].champion ? ' ★' : ''}`, Math.round(v * 10) / 10, labResults.names[t].champion ? '' : 'alt'])); }
    case 'greatEras': { const w = greatWins(), eras = Object.keys(ERA_NAMES), place = Object.fromEntries(eras.map((e) => [e, [...labResults.great].sort((a, b) => w[b][e] - w[a][e])]));
      return grid(caption, ['Team', ...eras.map((e) => ERA_NAMES[e])], [...labResults.great].sort((a, b) => total(w[b]) - total(w[a])).map((t) => [teamName(t), ...eras.map((e) => place[e].indexOf(t) + 1)])); }
    case 'upsets': return bars(caption, pick('finals/').sort((a, b) => a[1].championPct - b[1].championPct).slice(0, 10).map(([y, v]) => [`${y}: ${nick(v.champion)} over ${nick(v.runnerUp)}, ${v.result}`, Math.round(v.championPct)]));
    case 'finals': return grid(caption, ['Finals', 'Champion', 'Runner-up', 'Real result', 'Champion wins replay'], pick('finals/').sort((a, b) => b[0] - a[0]).map(([y, v]) => [y, `${nick(v.champion)} (${v.cw})`, `${nick(v.runnerUp)} (${v.rw})`, v.result, `${Math.round(v.championPct)}%`]));
    case 'seasons': return grid(caption, ['Team', 'Real record', 'Average wins', 'Best season', 'Worst season', 'Longest streak'], pick('season/').sort((a, b) => b[1].avg - a[1].avg).map(([t, v]) => [teamName(t), v.real, v.avg.toFixed(1), `${v.best}-${82 - v.best}`, `${v.worst}-${82 - v.worst}`, v.streak]));
    case 'awful': { const w = Object.fromEntries(labResults.awful.map((t) => [t, 0])); for (const [k, [x, y]] of pick('awful/pair/')) { const [a, b] = k.split('/'); w[a] += x; w[b] += y; }
      return grid(caption, ['Team', 'Real record', 'Wins per 82 replayed', 'Against the other seven'], pick('awful/season/').sort((a, b) => a[1].winPct - b[1].winPct).map(([t, v]) => [teamName(t), v.real, (v.winPct * 0.82).toFixed(1), `${Math.round(w[t] / ((labResults.awful.length - 1) * 100) * 100)}%`])); }
    default: throw new Error(`Unknown study table ${name}`);
  }
}

const STYLE = `
  :root { color-scheme: dark; }
  body { margin: 0; background: #0b1018; color: #f4f0e6; font: 17px/1.65 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  header.site { border-bottom: 2px solid #f47b20; background: #121926; }
  header.site .in { max-width: 900px; margin: 0 auto; padding: 12px 20px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; }
  header.site .brand { font-weight: 800; letter-spacing: .06em; color: #f47b20; text-decoration: none; margin-right: auto; }
  header.site nav a { color: #c9ced8; text-decoration: none; font-size: 15px; }
  header.site nav a[aria-current="page"], header.site nav a:hover { color: #ffd166; }
  header.site nav { display: flex; flex-wrap: wrap; gap: 6px 16px; }
  .play { display: inline-block; background: #f47b20; color: #140c02; font-weight: 800; padding: 8px 16px; text-decoration: none; box-shadow: 3px 3px 0 #03070d; }
  main { max-width: 820px; margin: 0 auto; padding: 28px 20px 56px; }
  h1 { font-size: 2.1rem; line-height: 1.2; margin: 8px 0 12px; }
  .lead { font-size: 1.12rem; color: #e7e3d8; }
  h2 { font-size: 1.3rem; margin: 34px 0 8px; padding-top: 10px; border-top: 1px solid #2a3546; color: #ffd166; }
  p, li { color: #d3d7df; }
  ul, ol { padding-left: 1.3rem; } li { margin: 6px 0; }
  a { color: #ff9d3d; }
  .table-wrap { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: .95rem; margin: 10px 0; }
  th, td { text-align: left; padding: 8px 10px; border: 1px solid #2a3546; vertical-align: top; }
  th { background: #192333; }
  nav.toc { background: #121926; border: 1px solid #2a3546; padding: 10px 16px; margin: 18px 0; font-size: .95rem; }
  nav.toc ol { margin: 6px 0 0; }
  .cta { margin: 36px 0 0; padding: 18px; background: #192333; border: 2px solid #f47b20; }
  footer.site { border-top: 1px solid #2a3546; color: #94a0b2; font-size: 14px; }
  footer.site .in { max-width: 820px; margin: 0 auto; padding: 18px 20px 40px; }
  footer.site a { color: #c9ced8; }
  .guides { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; padding: 0; list-style: none; }
  .guides li { margin: 0; padding: 12px 14px; background: #121926; border: 1px solid #2a3546; }
  .guides a { font-weight: 700; }
  .guides span { font-size: .95rem; }
  .byline { color: #94a0b2; font-size: .95rem; }
  figure.study { margin: 22px 0; padding: 14px 16px; background: #121926; border: 1px solid #2a3546; }
  figure.study figcaption { margin-top: 10px; color: #94a0b2; font-size: .9rem; }
  figure.study table { font-size: .9rem; margin: 0; } figure.study td { font-variant-numeric: tabular-nums; }
  .bars { list-style: none; margin: 0; padding: 0; }
  .bars li { display: grid; grid-template-columns: minmax(150px, 38%) 1fr 56px; gap: 10px; align-items: center; margin: 7px 0; font-size: .92rem; line-height: 1.3; }
  .bars .track { background: #192333; height: 14px; } .bars .bar { display: block; height: 100%; background: #f47b20; } .bars .bar.alt { background: #7fa7d6; }
  .bars b { text-align: right; font-variant-numeric: tabular-nums; }
  aside.site-ad { margin: 48px 0 0; } aside.site-ad .label { display: block; margin-bottom: 6px; color: #94a0b2; font-size: 12px; text-align: center; }
  aside.site-ad[data-state="waiting"] { height: 0; margin: 0; overflow: hidden; }
  .link-button { padding: 0; border: 0; background: none; color: #c9ced8; font: inherit; text-decoration: underline; cursor: pointer; }
  @media (max-width: 560px) { .bars li { grid-template-columns: 1fr 52px; } .bars li > span:first-child { grid-column: 1 / -1; } }
  [hidden] { display: none !important; }
  :focus-visible { outline: 3px solid #ffd166; outline-offset: 4px; }
  .skip-link { position: absolute; left: 16px; top: -100px; padding: 12px; background: #121926; z-index: 10; }
  .skip-link:focus { top: 8px; }
  .faq-tools { margin: 24px 0; padding: 16px; background: #121926; border: 1px solid #2a3546; }
  .faq-tools label { display: block; font-weight: 700; }
  .faq-tools input { box-sizing: border-box; width: 100%; margin: 8px 0; padding: 12px; font: inherit; color: inherit; background: #0b1018; border: 1px solid #94a0b2; }
  .faq-tools button { padding: 10px 14px; font: inherit; color: inherit; background: #192333; border: 1px solid #94a0b2; cursor: pointer; }
  .faq-item { margin: 10px 0; border: 1px solid #2a3546; background: #121926; scroll-margin-top: 16px; }
  .faq-item summary { padding: 16px; cursor: pointer; font-weight: 700; color: #f4f0e6; }
  .faq-item summary h3 { display: inline; font-size: 1rem; }
  .faq-answer { padding: 0 16px 8px; }
  @media (max-width: 560px) { h1 { font-size: 1.7rem; } body { font-size: 16px; } }`;

const pages = content.pages;
const changelog = pages.find(p => p.path === 'changelog.html');
if (changelog) {
  changelog.sections.unshift(
    { h2: UPDATE_51_4.title, blocks: [{ type: 'ul', items: UPDATE_51_4.items }] },
    { h2: UPDATE_51_3.title, blocks: [{ type: 'ul', items: UPDATE_51_3.items }] },
    { h2: UPDATE_51_2.title, blocks: [{ type: 'ul', items: UPDATE_51_2.items }] },
    { h2: UPDATE_51_1.title, blocks: [{ type: 'ul', items: UPDATE_51_1.items }] },
    { h2: UPDATE_51.title, blocks: [{ type: 'ul', items: UPDATE_51.items }] },
    { h2: UPDATE_50_1.title, blocks: [{ type: 'ul', items: UPDATE_50_1.items }] },
    { h2: 'Update 50', blocks: [{ type: 'ul', items: UPDATE_50.items }] },
  );
}
pages.push(lab.index, ...lab.pages);
const guides = pages.filter((p) => p.path.startsWith('guides/'));
const isStudy = (p) => p.path.startsWith('lab/') && p.path !== 'lab/index.html';
/** Pages that carry one ad, under a full article. Never the policies, contact, help, lists of links or the 404 page. */
const carriesAd = (p) => !!p.sections && ((p.path.startsWith('guides/') && p.path !== 'guides/index.html') || isStudy(p));
const dateOf = (p) => p.updated ?? content.updated;
const top = pages.filter((p) => !p.path.startsWith('guides/') && !p.path.startsWith('lab/'));

const SITE = (content.url || 'https://courtvisiongame.com').replace(/\/$/, '');
const abs = (path) => `${SITE}/${path.replace(/index\.html$/, '')}`;
/** Plain text of **bold** and [label](url) markup (for structured data and llms.txt). */
const plain = (s) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1');
const blockText = (b) => b.type === 'p' ? plain(b.text) : b.type === 'table' ? b.rows.map((r) => r.join(': ')).join('; ') : b.items.map(plain).join(' ');

/** schema.org data: FAQ answers on the FAQ, an article and its breadcrumb on the guides, a web page otherwise. */
function structuredData(page) {
  const url = abs(page.path);
  const publisher = { '@type': 'Organization', name: 'Court Vision', url: `${SITE}/`, logo: `${SITE}/icons/icon-512.png` };
  const graph = [];
  if (page.path === 'faq.html') {
    graph.push({ '@type': 'FAQPage', '@id': `${url}#faq`, url, mainEntity: page.sections.map((s) => ({ '@type': 'Question', name: s.h2, acceptedAnswer: { '@type': 'Answer', text: s.blocks.map(blockText).join(' ') } })) });
  } else if (carriesAd(page)) {
    graph.push({ '@type': 'Article', '@id': `${url}#article`, headline: page.h1, description: page.description, url, dateModified: dateOf(page), author: publisher, publisher, image: `${SITE}/og-image.png`, about: { '@type': 'VideoGame', name: 'Court Vision', url: `${SITE}/` } });
  } else {
    graph.push({ '@type': 'WebPage', '@id': url, url, name: page.title, description: page.description, dateModified: dateOf(page), isPartOf: { '@type': 'WebSite', name: 'Court Vision', url: `${SITE}/` } });
  }
  const crumbs = [{ name: 'Court Vision', item: `${SITE}/` }];
  if (page.path.startsWith('guides/')) crumbs.push({ name: 'Guides', item: `${SITE}/guides/` });
  if (isStudy(page)) crumbs.push({ name: 'Simulation Lab', item: `${SITE}/lab/` });
  if (page.path !== 'guides/index.html') crumbs.push({ name: page.nav ?? page.title, item: url });
  graph.push({ '@type': 'BreadcrumbList', itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, ...c })) });
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

function layout(page, prefix, body) {
  const nav = [...top.slice(0, 2), { path: 'guides/', nav: 'Guides' }, { path: 'lab/', nav: 'Simulation Lab' }, ...top.slice(2)]
    .map((p) => `<a href="${prefix}${p.path}"${p.path === page.path || (/\/$/.test(p.path) && page.path.startsWith(p.path)) ? ' aria-current="page"' : ''}>${esc(p.nav)}</a>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<link rel="canonical" href="${abs(page.path)}">
<meta property="og:site_name" content="Court Vision">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${abs(page.path)}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(page.title)}">
<meta name="twitter:description" content="${esc(page.description)}">
<meta name="twitter:image" content="${SITE}/og-image.png">
<link rel="icon" type="image/png" href="${prefix}favicon.png">
<script type="application/ld+json">${structuredData(page)}</script>
<!-- GENERATED by scripts/generate-site-pages.mjs from src/content/sitePages.json. Edit the JSON, not this file. -->
<style>${STYLE}
</style>
</head>
<body>
<a class="skip-link" href="#main-content">Skip to content</a>
<header class="site"><div class="in"><a class="brand" href="${prefix || './'}">COURT VISION</a><nav aria-label="Site">${nav}</nav><a class="play" href="${prefix || './'}">Play free</a></div></header>
<main id="main-content">
${body}${carriesAd(page) ? `
<aside class="site-ad" aria-label="Advertisement" data-state="waiting"><span class="label">Advertisement</span></aside>` : ''}
<div class="cta"><strong>Ready to play?</strong> Court Vision is free and runs in your browser. <a href="${prefix || './'}">Start a league</a>, or join the <a href="https://discord.gg/5uGK5HDS8e" target="_blank" rel="noopener noreferrer">Discord</a>.</div>
</main>
<footer class="site"><div class="in">
<p><a href="${prefix}about.html">About</a> · <a href="${prefix}how-to-play.html">How to Play</a> · <a href="${prefix}guides/">Guides</a> · <a href="${prefix}lab/">Simulation Lab</a> · <a href="${prefix}faq.html">FAQ</a> · <a href="${prefix}changelog.html">Changelog</a> · <a href="${prefix}privacy.html">Privacy Policy</a> · <a href="${prefix}terms.html">Terms of Use</a> · <a href="${prefix}contact.html">Contact</a>${carriesAd(page) ? ' · <button type="button" class="link-button" id="cookie-settings">Cookie Settings</button>' : ''}</p>
<p>NBA history data: <a href="https://www.basketball-reference.com/" target="_blank" rel="noopener noreferrer">Basketball-Reference.com</a> via <a href="https://github.com/sumitrodatta/bball-reference-datasets" target="_blank" rel="noopener noreferrer">bball-reference-datasets</a> and <a href="https://www.nba.com/news/history-all-time-awards" target="_blank" rel="noopener noreferrer">NBA.com</a>. Court Vision is an independent fan project, not affiliated with or endorsed by the NBA, its teams or players. Last updated ${esc(dateOf(page))}.</p>
<p class="studio">Court Vision is a NinefoldVision™ game. © ${esc(dateOf(page)).slice(0, 4)} NinefoldVision™.</p>
</div></footer>${carriesAd(page) ? `
<script src="${prefix}site-ads.js" defer></script>` : ''}
</body>
</html>
`;
}

const written = [];
for (const page of pages) {
  const prefix = page.path.includes('/') ? '../' : '';
  let body;
  if (page.path === 'faq.html') {
    const categories = [...new Set(page.sections.map(s => s.category))];
    const toc = `<nav class="toc" aria-label="FAQ topics"><strong>Choose a topic</strong><ol>${categories.map(cat => `<li><a href="#topic-${slug(cat)}">${esc(cat)}</a></li>`).join('')}</ol></nav>`;
    body = `<h1>${esc(page.h1)}</h1><p class="lead">${inline(page.lead, prefix)}</p>${toc}
<div class="faq-tools" hidden><label for="faq-search">Search questions and answers</label><input type="search" id="faq-search" placeholder="Try saves, relics or accounts" autocomplete="off"><button type="button" id="faq-clear">Clear search</button><p id="faq-count" role="status" aria-live="polite"></p></div>
<p id="faq-empty" hidden>No matching answers. Try another word or <a href="contact.html">contact support</a>.</p>
${categories.map(cat => `<section class="faq-category" aria-labelledby="topic-${slug(cat)}"><h2 id="topic-${slug(cat)}">${esc(cat)}</h2>${page.sections.filter(s => s.category === cat).map(s => `<details class="faq-item" id="${slug(s.h2)}"><summary><h3>${esc(s.h2)}</h3></summary>${(s.aliases || []).map(id => `<span id="${esc(id)}"></span>`).join('')}<div class="faq-answer">${s.blocks.map(b => block(b, prefix, page.path)).join('\n')}</div></details>`).join('\n')}</section>`).join('\n')}
<script src="faq.js" defer></script>`;
  } else {
    const toc = page.sections.length >= 4 ? `<nav class="toc" aria-label="On this page"><strong>On this page</strong><ol>${page.sections.map((s) => `<li><a href="#${slug(s.h2)}">${esc(s.h2)}</a></li>`).join('')}</ol></nav>\n` : '';
    const byline = isStudy(page) ? `<p class="byline">By NinefoldVision, maker of Court Vision · ${new Date(`${dateOf(page)}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })} · <a href="${prefix}lab/">Simulation Lab</a></p>\n` : '';
    const list = page.path === 'lab/index.html' ? `<ul class="guides">${lab.pages.map((g) => `<li><a href="../${g.path}">${esc(g.nav)}</a><br><span>${esc(g.description)}</span></li>`).join('')}</ul>\n` : '';
    const more = isStudy(page) ? `\n<h2 id="more-from-the-lab">More from the lab</h2>\n<ul>${lab.pages.filter((g) => g !== page).map((g) => `<li><a href="${prefix}${g.path}">${esc(g.nav)}</a></li>`).join('')}</ul>` : '';
    body = `<h1>${esc(page.h1)}</h1>\n${byline}<p class="lead">${inline(page.lead, prefix)}</p>\n${list}${toc}${page.sections.map((s) => `<h2 id="${slug(s.h2)}">${esc(s.h2)}</h2>\n${s.blocks.map((b) => block(b, prefix, page.path)).join('\n')}`).join('\n')}${more}`;
  }
  const out = join(root, 'public', page.path);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, layout(page, prefix, body));
  written.push(page.path);
}
// The guides index.
const index = { path: 'guides/index.html', title: 'Court Vision guides: every game mode explained', description: 'Guides to every Court Vision game mode, from the 82-0 Challenge and League Hunt to Survival, Story Mode and Your Career, plus how the simulation engine, ratings, badges and player development work.' };
const indexBody = `<h1>Guides</h1>\n<p class="lead">Everything you need to know about each way to play Court Vision.</p>\n<ul class="guides">${[...guides, top.find((p) => p.path === 'how-to-play.html')].map((g) => `<li><a href="../${g.path}">${esc(g.nav)}</a><br><span>${esc(g.description)}</span></li>`).join('')}</ul>`;
writeFileSync(join(root, 'public', index.path), layout(index, '../', indexBody));
written.push(index.path);

// 404.html: served with a real 404 status for unknown paths (wrangler.jsonc not_found_handling "404-page"), so a
// mistyped or old URL is not indexed as a copy of the game page. Absolute links: it can be served at any depth.
const notFound = { path: '404.html', title: 'Page not found | Court Vision', description: 'This page does not exist. Play Court Vision or browse the guides.' };
const notFoundBody = `<h1>Page not found</h1>\n<p class="lead">There is no page at this address. It may have moved, or the link may be mistyped.</p>\n<ul class="guides"><li><a href="/">Play Court Vision</a><br><span>The free basketball GM and simulation game, in your browser.</span></li><li><a href="/guides/">Guides</a><br><span>Every game mode explained.</span></li><li><a href="/how-to-play.html">How to Play</a><br><span>Your first season, step by step.</span></li><li><a href="/faq.html">FAQ</a><br><span>Saves, accounts, ads and troubleshooting.</span></li></ul>`;
writeFileSync(join(root, 'public', notFound.path), layout(notFound, '/', notFoundBody)
  .replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, follow">')
  .replace(/<link rel="canonical"[^>]*>\n/, '')
  .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n/, ''));
written.push(notFound.path);

// A small index of the guides for the game's main menu (src/components/MenuLearn.tsx), so the home screen links to
// them with real descriptions without bundling every page's text.
writeFileSync(join(root, 'src', 'content', 'guideIndex.json'), JSON.stringify([top.find((p) => p.path === 'how-to-play.html'), ...guides]
  .map((g) => ({ path: g.path, nav: g.nav, description: g.description })), null, 2) + '\n');

// llms.txt (https://llmstxt.org): a plain summary for AI assistants and answer engines (ChatGPT, Claude, Perplexity),
// and llms-full.txt with every page's text, so they can describe the game accurately and link to the right page.
const md = (s) => s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => `[${label}](${/^(https?|mailto):/.test(url) ? url : `${SITE}/${url}`})`);
const pageLine = (pg) => `- [${pg.nav}](${abs(pg.path)}): ${pg.description}`;
const llms = `# Court Vision

> Court Vision is a free basketball GM and simulation game that runs in the browser (and as an installable app). Run an NBA franchise from any season since 1946-47 with real players, or play quick modes: the 82-0 Challenge, League Hunt, Career Mode, the Rebuild Challenge and the All-Time Draft. Every game is simulated possession by possession. No download or account needed.

- Play free: ${SITE}/
- Price: free on the web (ad-supported); a free offline Windows edition has no ads.
- Platforms: any modern browser on desktop, phone or tablet; installable as an app; offline Windows edition.
- Data: real NBA statistics from Basketball-Reference.com; Court Vision computes its own ratings. Independent fan project, not affiliated with the NBA.
- Community: https://discord.gg/5uGK5HDS8e

## Game modes

| Mode | Time | What it is |
| --- | --- | --- |
| 82-0 Challenge | 5-10 min | Build a ten-man team from all of NBA history and try to go 82-0, then 16-0 in the playoffs, against real teams and boss teams like the 72-10 Bulls. |
| Career Mode | 5-15 min | Create one player and live his whole career, from draft night to the Hall of Fame and the all-time Top 100. |
| Rebuild Challenge | 10-20 min | Take over a real team at its lowest point in NBA history and win a title before time runs out. |
| All-Time Draft | 10-20 min | Thirty teams draft every player in history at his best, then play a full season. |
| League Hunt | 15-30 min a run | Spin a six-man squad and a coach from all of history and win ten best-of-seven series against great teams from every era. |
| Survival | Varies | Protect a Franchise Player while historical opponents claim players after wins. One loss ends the run. |
| Story Mode | Varies | Street to the League combines simulated games, characters and choices. |
| Your Career | Varies | Begin at age 13 and choose a path through youth basketball, training and professional opportunities. |
| Real League (Franchise) | Unlimited | Run a real NBA franchise from any season since 1946-47: draft, trade, sign, coach. |
| Random Players (Franchise) | Unlimited | A generated 30-team league for pure franchise building. |

## Guides

${guides.map(pageLine).join('\n')}

## Simulation Lab: original studies played by the game's engine

${lab.pages.map(pageLine).join('\n')}

## About and help

${top.map(pageLine).join('\n')}

## Full text

- [llms-full.txt](${SITE}/llms-full.txt): every guide and help page as plain text.
`;
writeFileSync(join(root, 'public', 'llms.txt'), llms);
const mdBlock = (b) => b.type === 'results' ? `(Table on the page: ${b.caption})` : null;
const full = [`# Court Vision: full guide text\n\nSource: ${SITE}/ (updated ${content.updated}). Court Vision is a free browser basketball GM and simulation game.`,
  ...pages.map((pg) => [`\n---\n\n# ${pg.h1}\n\nURL: ${abs(pg.path)}\n\n${md(pg.lead)}`, ...pg.sections.map((s) => `\n## ${s.h2}\n\n${s.blocks.map((b) => mdBlock(b) ?? (b.type === 'p' ? md(b.text) : b.type === 'table' ? [`| ${b.columns.join(' | ')} |`, `| ${b.columns.map(() => '---').join(' | ')} |`, ...b.rows.map((r) => `| ${r.join(' | ')} |`)].join('\n') : b.items.map((i, n) => `${b.type === 'ol' ? `${n + 1}.` : '-'} ${md(i)}`).join('\n'))).join('\n\n')}`)].join('\n'))].join('\n');
writeFileSync(join(root, 'public', 'llms-full.txt'), `${full}\n`);
written.push('llms.txt', 'llms-full.txt');
console.log(`Wrote ${written.length} pages: ${written.join(', ')}`);
