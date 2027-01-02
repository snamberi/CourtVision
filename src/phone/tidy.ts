/**
 * Keeps every page of the game short, on a phone and on a computer, without rewriting each one. It watches the
 * open page and, after each change:
 *  - a list or table longer than two screens shows its first rows, with "Show 20 more" and "Show all" under it;
 *  - a long page made of two or more headed parts gets a row of tabs and shows one part at a time (turned, the tabs stand
 *    down the left side);
 *  - a table whose buttons would stand off the edge of the screen becomes a stack of cards, one for each row;
 *  - a long paragraph shows two lines, and a tap opens it.
 * It only sets `data-ph-*` attributes, which the styles in tidy.css read, and adds its own button rows beside React's
 * nodes; it never moves or removes one of React's. A computer shows longer lists and never gets the cards.
 */
/** Whatever holds a whole page: most have a <main>, the older modes a plain box. */
const PAGE = 'main, .hunt, .extras-room';
/** A computer shows more at once, so it cuts later. */
const wide = () => document.documentElement.classList.contains('desk');
const first = () => wide() ? 20 : 12, step = () => wide() ? 50 : 20;
/** Pages and parts that already have a phone layout of their own. */
const OWN = '.ph-panes, .ph-sheet, .ph-top, .ph-bar, [data-ph-own], .play-menu, svg, canvas';
/** Rows that stay in view however far down the list they are: your team, your player, the open row. */
const KEEP = '.user-team, .is-you, .is-user, .mine, .selected, [aria-current], [aria-selected="true"]';

/** Another look at the page: what was hidden until now has not been dressed yet. */
let again = () => {};
const limits = new WeakMap<Element, number>();
/** The part last open on each page, so coming back or turning the phone lands on it. */
const openPart = new Map<string, string>();
const lists = new Map<HTMLElement, HTMLElement>(), columns = new Map<HTMLElement, HTMLElement>();

const visible = (el: Element) => (el as HTMLElement).offsetParent !== null || el.getClientRects().length > 0;
const put = (el: Element, name: string, on: boolean, value = '') => { if (on ? el.getAttribute(name) !== value : el.hasAttribute(name)) { if (on) el.setAttribute(name, value); else el.removeAttribute(name); } };
const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
const button = (label: string, onClick: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', onClick); return b; };
const host = (kind: string) => { const el = document.createElement('div'); el.className = `ph-tidy-${kind}`; el.setAttribute('data-ph-host', ''); return el; };
const rows = (el: Element) => [...el.children].filter(c => !c.hasAttribute('data-ph-host'));

/** The same kind of thing over and over: rows, cards, posts. */
function repeats(items: Element[]) {
  const key = (el: Element) => `${el.tagName}.${el.classList[0] ?? ''}`, count = new Map<string, number>();
  for (const el of items) count.set(key(el), (count.get(key(el)) ?? 0) + 1);
  return Math.max(0, ...count.values()) >= items.length * .7;
}

function tidyList(list: HTMLElement) {
  const items = rows(list), limit = limits.get(list) ?? first(), table = list.tagName === 'TBODY';
  // A second table row that only opens the one above it (details) counts with it.
  let shown = 0, hidden = 0;
  for (const item of items) {
    const off = shown >= limit && !item.matches(KEEP);
    put(item, 'data-ph-off', off);
    if (off) hidden++; else shown++;
  }
  let more = lists.get(list);
  if (!hidden && limit === first()) { more?.remove(); lists.delete(list); return; }
  if (!more) { more = host('more'); lists.set(list, more); }
  const after = table ? list.closest('table')! : list, wrap = table && after.parentElement && rows(after.parentElement).length === 1 && after.parentElement.tagName !== 'MAIN' ? after.parentElement : after;
  if (more.previousElementSibling !== wrap) wrap.after(more);
  const state = `${hidden}/${items.length}`;
  if (more.dataset.state === state) return;
  more.dataset.state = state;
  const show = (n: number) => () => { limits.set(list, n); tidyList(list); again(); };
  more.replaceChildren(...(hidden ? [...(hidden > step() ? [button(`Show ${step()} more`, show(limit + step()))] : []), button(`Show all ${items.length}`, show(Infinity))]
    : [button('Show fewer', () => { show(first())(); list.scrollIntoView({ block: 'nearest' }); })]));
}

const ACT = 'button.primary, button.page-main';
const HEAD = 'h2, h3, h4, legend, .section-label, .page-section-title';
/** The top of a page, which stays over every part. */
const HERO = '[data-ph-hero], header, .page-banner, .profile-header, .franchise-identity, [class*="-hero"]';
/** What most people open a page for, when it is not the page's first part. */
const BEST: [RegExp, string][] = [[/\/editor\b/, 'Stats']];
/** A part's title, when it stands at the top of the part. */
function titleOf(part: Element): string | null {
  const given = part.getAttribute('data-ph-part');
  if (given) return given;
  if (part.matches(HERO)) return null;
  const head = part.matches(HEAD) ? part : part.querySelector(HEAD);
  if (!head || !visible(head)) return null;
  if (head !== part && head.getBoundingClientRect().top - part.getBoundingClientRect().top > 90) return null;
  const own = [...head.childNodes].filter(n => n.nodeType === 3 || !(n as Element).matches?.('small, .badge, button, select')).map(n => n.textContent).join(' ').replace(/\s+/g, ' ').trim() || text(head);
  const name = own.split(/ · | — |: /)[0].trim().replace(/^(.{12,28})\s.*$/, (all, start) => all.length > 28 ? start : all);
  return (name === name.toUpperCase() && name.length > 4 ? name[0] + name.slice(1).toLowerCase() : name) || null;
}

const pageKey = () => location.hash.split('?')[0] || location.pathname;

function dropColumn(column: HTMLElement) {
  columns.get(column)?.remove(); columns.delete(column);
  put(column, 'data-ph-column', false);
  for (const p of rows(column)) for (const name of ['data-ph-off-part', 'data-ph-title']) put(p, name, false);
}

function tidyColumn(column: HTMLElement) {
  const parts = rows(column), titles = parts.map(p => visible(p) && !p.hasAttribute('data-ph-off-part') ? titleOf(p) : p.getAttribute('data-ph-title'));
  const names: string[] = [], groupOf: (string | null)[] = [];
  let group: string | null = null;
  titles.forEach((t, i) => {
    if (t) { group = t; if (names.includes(t)) group = names.at(-1)!; else names.push(t); }
    groupOf[i] = group;
    if (t) put(parts[i], 'data-ph-title', true, t);
  });
  // The button that finishes the page, and whatever closes it, belong to no part: they stay under all of them.
  const end = titles.findLastIndex(Boolean), bare = end >= 0 && parts[end].matches(HEAD);
  parts.forEach((p, i) => { if (!titles[i] && (p.matches(ACT) || i > end && (!bare || p.querySelector(ACT)))) groupOf[i] = null; });
  let bar = columns.get(column);
  if (names.length < 2) { dropColumn(column); return; }
  if (!bar) { bar = host('parts'); bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Parts of this page'); columns.set(column, bar); }
  const key = pageKey(), best = BEST.find(([page, part]) => page.test(key) && names.includes(part))?.[1];
  if (best) names.unshift(...names.splice(names.indexOf(best), 1));
  const current = names.includes(openPart.get(key) ?? '') ? openPart.get(key)! : names[0];
  // Turned, the tabs stand down the left side. Where the page already shares its width with something, they stay in a row.
  put(column, 'data-ph-column', true, column.matches('.career-dashboard, .career-dashboard *') || column.clientWidth < 600 ? 'row' : '');
  parts.forEach((p, i) => put(p, 'data-ph-off-part', groupOf[i] !== null && groupOf[i] !== current));
  const first = parts[groupOf.findIndex(g => g !== null)];
  if (bar.nextElementSibling !== first) first.before(bar);
  const state = `${names.join('|')}>${current}`;
  if (bar.dataset.state === state) return;
  bar.dataset.state = state;
  bar.replaceChildren(...names.map(name => {
    const b = button(name, () => { openPart.set(key, name); tidyColumn(column); again(); const main = column.closest<HTMLElement>(PAGE); if (bar!.getBoundingClientRect().top < 0 || main && main.scrollTop > bar!.offsetTop) bar!.scrollIntoView({ block: 'start' }); });
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(name === current));
    return b;
  }));
  const on = bar.querySelector<HTMLElement>('[aria-selected=true]');
  if (on) bar.scrollLeft = on.offsetLeft - 60;
}

/** The element whose children are the page's parts: the one with the most titled children, nearest the top. */
function findColumn(main: HTMLElement): HTMLElement | null {
  let best: HTMLElement | null = null, most = 1;
  const look = (el: HTMLElement, depth: number) => {
    const hidden = (k: Element) => k.hasAttribute('data-ph-off-part') || k.hasAttribute('data-ph-title') && !visible(k);
    const kids = rows(el).filter(k => visible(k) || hidden(k)) as HTMLElement[];
    if (kids.length >= 2) {
      const titled = kids.filter(k => hidden(k) ? k.hasAttribute('data-ph-title') : titleOf(k)), seen = titled.filter(k => !hidden(k));
      const stacked = titled.length > 1 && seen.every((k, i) => !i || k.getBoundingClientRect().top >= seen[i - 1].getBoundingClientRect().top + 20);
      if (stacked && titled.length > most && !(titled.length > 10 && repeats(titled))) { best = el; most = titled.length; }
    }
    if (depth < 5) for (const k of kids) if (!k.matches(OWN) && !/^(TABLE|UL|OL|P|DETAILS|BUTTON|FORM)$/.test(k.tagName) && k.offsetHeight > window.innerHeight) look(k, depth + 1);
  };
  look(main, 0);
  return best;
}

/** An old dark-blue fade behind a panel, with no picture in it: on a computer it goes flat like the rest. */
const darkFade = (image: string) => wide() && /^(linear|radial)-gradient/.test(image) && !/url\(/.test(image) && [...image.matchAll(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)/g)].every(([, r, g, b]) => +r + +g + +b < 260);
let dressed = new WeakSet<Element>();
/** Marks the panels and the smallest print, so tidy.css can give all of them one shape and a readable size. */
function dress(page: HTMLElement) {
  const marks: [Element, string, string][] = [];
  for (const el of page.querySelectorAll('*')) {
    if (dressed.has(el)) continue;
    if (el.closest(OWN) || el.closest('.court-lineup, .bracket, .sg-grid, .card-face, .clg-badge, .team-badge')) { dressed.add(el); continue; }
    if (!el.getClientRects().length) continue;
    dressed.add(el);
    const style = getComputedStyle(el), wide = (el as HTMLElement).offsetWidth;
    if (parseFloat(style.fontSize) < 12 && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim())) marks.push([el, 'data-ph-print', '']);
    if (wide > 150 && !/^(TD|TH|TR|TABLE|TBODY|THEAD|BUTTON|INPUT|SELECT|TEXTAREA|A|IMG|CANVAS)$/.test(el.tagName) && style.display !== 'inline' && !el.classList.contains('page-banner')) {
      const boxed = ['Top', 'Right', 'Bottom', 'Left'].every(side => parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0);
      if (boxed || style.boxShadow !== 'none') {
        const [r, g, b, a = 1] = (style.backgroundColor.match(/[\d.]+/g) ?? []).map(Number);
        marks.push([el, 'data-ph-panel', boxed && (style.backgroundImage === 'none' && a > .5 && r + g + b < 190 || darkFade(style.backgroundImage)) && !el.parentElement!.closest('[data-ph-panel]') ? 'flat' : '']);
      }
    }
  }
  for (const table of page.querySelectorAll<HTMLTableElement>('table:not([data-ph-name])')) {
    const row = table.querySelector('tbody tr'), cells = row ? [...row.children] : [];
    if (cells.length < 3 || (cells[0] as HTMLTableCellElement).colSpan > 1) continue;
    const first = text(cells[0]), second = text(cells[1]), ranked = text(table.tHead?.rows[table.tHead.rows.length - 1]?.cells[0] ?? cells[0]).length < 5;
    marks.push([table, 'data-ph-name', ranked && first.length < 4 && /^[\d.#▲▼–-]*$/.test(first) && /[a-z]{2}/i.test(second) ? '2' : /[a-z]/i.test(first) ? '1' : '0']);
  }
  for (const [el, name, value] of marks) el.setAttribute(name, value);
}

/** A wide table that nothing scrolls would push the whole page sideways: it scrolls by itself instead. */
function scrolls(table: HTMLTableElement) {
  if (table.hasAttribute('data-ph-scroll') || !visible(table) || table.hasAttribute('data-ph-cards')) return;
  for (let box = table.parentElement; box; box = box.parentElement) {
    if (box.matches(PAGE) || box.tagName === 'BODY') break;
    if (/auto|scroll/.test(getComputedStyle(box).overflowX)) return;
  }
  if (table.offsetWidth > (table.parentElement?.clientWidth ?? 0) + 2) put(table, 'data-ph-scroll', true);
}

/** How wide each table with buttons in it is when nothing is squeezed. */
const needs = new WeakMap<Element, number>();
const WORK = 'button:not(.link-button, .th-sort), select, input, textarea, a.button';
/** A table with something to press in its rows, too wide for the screen: each row becomes a card, with its buttons in view. */
function card(table: HTMLTableElement) {
  const row = table.tBodies[0]?.rows[0];
  if (!row || row.cells.length < 3 || !visible(table)) return;
  if (!table.hasAttribute('data-ph-cards')) {
    const act = [...table.tBodies[0].querySelectorAll(`td:not(:first-child) :is(${WORK})`)].filter(visible).map(b => b.getBoundingClientRect().right);
    needs.set(table, act.length ? Math.round(Math.max(...act.slice(0, 40)) - table.getBoundingClientRect().left) : 0);
  }
  let room = window.innerWidth;
  for (let box = table.parentElement; box && box.tagName !== 'BODY'; box = box.parentElement) if (box.clientWidth) room = Math.min(room, box.clientWidth);
  const on = (needs.get(table) ?? 0) > room + 4;
  put(table, 'data-ph-cards', on);
  if (!on) return;
  const names = [...(table.tHead?.rows[table.tHead.rows.length - 1]?.cells ?? [])].map(text);
  // The name leads the card: the first column that holds words.
  const lead = Math.max(0, [...row.cells].slice(0, 3).findIndex(c => /[a-z]{3}/i.test(text(c)) && !c.querySelector('select, input') && c.querySelectorAll('button').length < 2));
  for (const body of table.tBodies) for (const r of body.rows) [...r.cells].forEach((c, i) => {
    const kind = r.cells.length < 3 ? 'wide' : i === lead ? 'lead' : c.querySelector(WORK) ? 'act' : !text(c) && !c.querySelector('svg, img, canvas') ? 'none' : text(c).length > 26 ? 'wide' : 'fact';
    put(c, 'data-ph-cell', true, kind);
    put(c, 'data-ph-label', kind === 'fact' && !!names[i], names[i]);
  });
}

/** A mode's main button that starts out below the screen is held just above the bar until you scroll to it. */
function dock(page: HTMLElement) {
  if (page.matches('.ph-main') || page.querySelector('.career-dashboard, .create-go, .first-game')) return;
  const bottom = window.innerHeight - (document.documentElement.classList.contains('phone-up') ? 64 : 0);
  const main = [...page.querySelectorAll<HTMLElement>(`${ACT}, .hunt-stop`)].filter(b => visible(b) && !b.closest('[data-ph-off-part], details, .page-banner'));
  let held: HTMLElement | null = null;
  const old = page.querySelector<HTMLElement>('[data-ph-dock]');
  if (old && visible(old) && main.some(b => old.contains(b))) held = old;
  else if (main.length && main.every(b => b.getBoundingClientRect().top + window.scrollY > bottom - 30)) {
    let row: HTMLElement = main[0];
    while (row.parentElement && row.parentElement !== page && row.parentElement.offsetHeight < 150) row = row.parentElement;
    if (row.offsetHeight < 150) held = row;
  }
  if (old && old !== held) put(old, 'data-ph-dock', false);
  if (held) put(held, 'data-ph-dock', true);
}

function tidy() {
  const screen = window.innerHeight;
  for (const [list, more] of lists) if (!list.isConnected || !more.isConnected && !list.parentElement) { more.remove(); lists.delete(list); }
  for (const [column, bar] of columns) if (!column.isConnected) { bar.remove(); columns.delete(column); }
  const pages = [...document.querySelectorAll<HTMLElement>(`${PAGE}, [role=dialog], .modal`)].filter(m => visible(m) && !m.parentElement?.closest(PAGE));
  for (const page of pages) {
    if (page.matches(OWN)) continue;
    if (page.matches(PAGE)) {
      const known = [...columns.keys()].find(c => page.contains(c));
      if (known) {
        // More of the page may have arrived since: the parts then belong to a bigger piece of it.
        const column = findColumn(page);
        if (column && column !== known && column.contains(known)) { dropColumn(known); tidyColumn(column); } else tidyColumn(known);
      } else if (page.scrollHeight > (page.matches('.ph-main') ? screen * 2 : Math.max(screen * 2, 1500)) && !page.querySelector('[data-ph-own], .ph-panes')) { const column = findColumn(page); if (column) tidyColumn(column); }
    }
    if (page.matches(PAGE) && !wide()) dock(page);
    for (const list of page.querySelectorAll<HTMLElement>('tbody, ul, ol, div, section')) {
      if (list.hasAttribute('data-ph-host') || list.closest(OWN)) continue;
      if (lists.has(list)) { tidyList(list); continue; }
      if (list.childElementCount < (wide() ? 26 : 16) || !visible(list) || list.offsetHeight < screen * 1.6 || columns.has(list)) continue;
      if (repeats(rows(list))) tidyList(list);
    }
    for (const p of page.querySelectorAll<HTMLElement>('p')) if (!p.hasAttribute('data-ph-long') && !p.closest(OWN) && !p.closest('article, blockquote, [role=dialog], button, li, .story-main, .yc-message') && !p.querySelector('button, input, select') && (p.textContent?.length ?? 0) > 170 && parseFloat(getComputedStyle(p).paddingBottom || '0') < 4) p.setAttribute('data-ph-long', '');
    for (const table of page.querySelectorAll<HTMLTableElement>('table')) if (!table.closest(OWN)) { if (!wide()) card(table); scrolls(table); }
    // Last, so the rows that were just put away cost nothing.
    dress(page);
  }
}

let running = 0;
/** Starts looking after the open page. Returns the way to stop, which puts every page back as it was. */
export function startTidy(): () => void {
  if (typeof MutationObserver === 'undefined') return () => {};
  let queued = 0, last = 0;
  const run = () => { window.clearTimeout(queued); queued = 0; tidy(); seen.takeRecords(); last = performance.now(); };
  // The first change is dressed before it is painted; a burst of them waits for a pause.
  const queue = () => { if (performance.now() - last > 250 && !queued) run(); else queued ||= window.setTimeout(run, 60); };
  const seen = new MutationObserver(changes => { if (changes.some(c => [...c.addedNodes, ...c.removedNodes].some(n => !(n instanceof Element) || !n.hasAttribute('data-ph-host')))) queue(); });
  const open = (e: MouseEvent) => { const p = (e.target as Element).closest?.('[data-ph-long]'); if (p && !(e.target as Element).closest('a')) p.setAttribute('data-ph-long', p.getAttribute('data-ph-long') ? '' : 'open'); };
  seen.observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', open);
  // Once more after a turn: the sideways layout is switched on a moment after the screen has changed.
  const turned = () => { queue(); window.clearTimeout(settle); settle = window.setTimeout(tidy, 180); };
  let settle = 0;
  window.addEventListener('resize', turned);
  running++;
  again = queue;
  queue();
  return () => {
    seen.disconnect(); window.clearTimeout(queued); document.removeEventListener('click', open); window.removeEventListener('resize', turned); window.clearTimeout(settle);
    if (--running) return;
    lists.clear(); columns.clear(); dressed = new WeakSet();
    document.querySelectorAll('[data-ph-host]').forEach(el => el.remove());
    for (const name of ['data-ph-off', 'data-ph-off-part', 'data-ph-title', 'data-ph-column', 'data-ph-long', 'data-ph-print', 'data-ph-panel', 'data-ph-name', 'data-ph-dock', 'data-ph-cards', 'data-ph-scroll', 'data-ph-cell', 'data-ph-label']) document.querySelectorAll(`[${name}]`).forEach(el => el.removeAttribute(name));
  };
}
