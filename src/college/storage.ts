import { COLLEGE_KEY, bestCoaches, readStore, type CoachRecord, type CollegeStore, type StoredRun } from './merge';
import { nameOf } from './people';
import { school, SCHOOLS } from './schools';
import { LINE_SIZE, type ClassYear, type CollegePlayer, type CollegeRun, type DraftEntry, type Line } from './types';

/*
 * A run on disk: about 8 to 14 thousand letters, whatever the number of seasons. A player is eleven letters (six for
 * his seed, two each for overall and potential, one for his year) and thirty more for his season.
 */
const WIDTH = [2, 2, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2];
const digits = (n: number, w: number) => Math.max(0, Math.min(36 ** w - 1, Math.round(n) || 0)).toString(36).padStart(w, '0');
const number = (s: string) => { const n = parseInt(s, 36); if (!Number.isFinite(n)) throw new Error('bad save'); return n; };
const packLine = (l: Line, wide = false) => Array.from({ length: LINE_SIZE }, (_, i) => digits(l[i] ?? 0, wide ? 3 : WIDTH[i])).join('');
function openLine(s: string, wide = false): Line {
  let at = 0;
  return WIDTH.map(w => { const n = wide ? 3 : w; at += n; return number(s.slice(at - n, at)); });
}
export function packPlayer(p: CollegePlayer): string {
  return digits(p.s, 6) + digits(p.o, 2) + digits(p.p, 2) + digits(p.y + (p.pr ? 4 : 0), 1) + (p.l ? `.${packLine(p.l)}` : '') + (p.t ? `:${packLine(p.t, true)}` : '');
}
export function openPlayer(s: string): CollegePlayer {
  const [who, total] = s.split(':'), [base, line] = who.split('.'), y = number(base.slice(10, 11));
  if (base.length !== 11 || y < 1 || y > 8) throw new Error('bad save');
  return { s: number(base.slice(0, 6)), o: number(base.slice(6, 8)), p: number(base.slice(8, 10)), y: ((y - 1) % 4 + 1) as ClassYear, ...(line ? { l: openLine(line) } : {}), ...(total ? { t: openLine(total, true) } : {}), ...(y > 4 ? { pr: 1 as const } : {}) };
}
const packEntry = (d: DraftEntry) => `${digits(d.from + 1, 1)}${digits(d.pick, 2)}${d.me ? 1 : 0}${packPlayer({ s: d.s, o: d.o, p: d.p, y: d.y, l: d.l })}`;
const openEntry = (s: string): DraftEntry => { const { s: seed, o, p, y, l } = openPlayer(s.slice(4)); return { s: seed, o, p, y, from: number(s[0]) - 1, pick: number(s.slice(1, 3)), ...(l ? { l } : {}), ...(s[3] === '1' ? { me: 1 as const } : {}) }; };

/** What the menu shows of a run: "Duke, 14-6". */
export const runLine = (run: CollegeRun) => `${school(run.me).short}, ${run.stage === 'season' ? `${run.rec[run.me][0]}-${run.rec[run.me][1]}` : run.stage === 'tournament' ? 'the tournament' : `summer of ${run.year + 1}`}`;

export function packRun(run: CollegeRun): StoredRun {
  const { rosters, board, commits, draft, portal, signed, ...rest } = run;
  return {
    ...rest, line: runLine(run), rosters: rosters.map(r => r.map(packPlayer).join(',')).join('|'), board: board.map(s => digits(s, 6)).join(''), commits: commits.map(c => digits(c + 1, 1)).join(''),
    ...(draft ? { draft: draft.map(packEntry).join(',') } : {}), ...(portal ? { portal: portal.map(({ p, ...x }) => ({ ...x, p: packPlayer(p) })) } : {}), ...(signed ? { signed: signed.map(([to, p]) => [to, packPlayer(p)]) } : {}),
  };
}
export function openRun(stored: StoredRun): CollegeRun | null {
  try {
    const { line: _, rosters, board, commits, draft, portal, signed, ...rest } = stored as StoredRun & { rosters: string; board: string; commits: string; draft?: string; portal?: { p: string }[]; signed?: [number, string][] };
    const run = {
      ...rest, rosters: rosters.split('|').map(r => (r ? r.split(',').map(openPlayer) : [])), board: (board.match(/.{6}/g) ?? []).map(number), commits: [...commits].map(c => number(c) - 1),
      ...(draft != null ? { draft: draft ? draft.split(',').map(openEntry) : [] } : {}), ...(portal ? { portal: portal.map(x => ({ ...x, p: openPlayer(x.p) })) } : {}), ...(signed ? { signed: signed.map(([to, p]) => [to, openPlayer(p)]) } : {}),
    } as unknown as CollegeRun;
    return run.v === 1 && run.rosters.length === SCHOOLS.length && run.board.length === 60 && run.commits.length === 60 && run.rec?.length === SCHOOLS.length && !!run.plan && !!run.job && !!SCHOOLS[run.me] ? run : null;
  } catch { return null; }
}

// ---------------------------------------------------------------- in this browser

export const loadStore = (): CollegeStore => { try { return readStore(localStorage.getItem(COLLEGE_KEY)); } catch { return readStore(null); } };
const saveStore = (s: CollegeStore) => { try { localStorage.setItem(COLLEGE_KEY, JSON.stringify(s)); return true; } catch { return false; } };
export const loadRuns = (): CollegeRun[] => loadStore().runs.flatMap(r => openRun(r) ?? []);
/** Saves a run and puts it on top. False when the browser's storage is full or blocked. */
export function saveRun(run: CollegeRun): boolean {
  const s = loadStore();
  if (s.gone.includes(run.id)) return true;
  return saveStore({ ...s, runs: [packRun(run), ...s.runs.filter(r => r.id !== run.id)] });
}
export function recordOf(run: CollegeRun): CoachRecord {
  const w = run.history.reduce((n, r) => n + r.w, 0), l = run.history.reduce((n, r) => n + r.l, 0), titles = run.history.filter(r => r.round === 4).length;
  return { id: run.id, coach: run.coach, at: run.me, seasons: run.history.length, w, l, titles, pros: run.pros.length, score: titles * 100 + run.history.reduce((n, r) => n + r.round * 12 + (r.place === 1 ? 30 : 0), 0) + w * 2 - l + run.pros.length * 5 };
}
/** Ends a run for good: it leaves the list, and its record stays if it played a season. */
export function endRun(run: CollegeRun): void {
  const s = loadStore();
  saveStore({ ...s, runs: s.runs.filter(r => r.id !== run.id), gone: [...s.gone.filter(id => id !== run.id), run.id].slice(-40), best: run.history.length ? bestCoaches([...s.best, recordOf(run)]) : s.best });
}
export { nameOf };
