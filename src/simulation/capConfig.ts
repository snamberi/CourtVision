/**
 * League Settings > Salary cap: ready-made cap set-ups and every number behind them.
 *
 * A league that counts on the boards takes a change when its next season starts, for every team at once, so nobody can
 * raise the cap for one summer of signings. God mode (and a league that hasn't played a game) takes it right away.
 * Contracts can move with the cap, which keeps every team exactly as far under or over it as it was.
 */
import type { Contract, GMLeagueExtras, SalaryCapSettings } from './gm';
import type { League } from './league';

export interface CapConfig {
  salaryCap: number;
  /** Tax line and spending line as a percent of the cap. A spending line of 0 is off. */
  taxPct: number;
  taxRate: number;
  apronPct: number;
  hardCap: boolean;
  noCap: boolean;
  /** Players you let go stay on your books until their deal is up. */
  deadMoney: boolean;
  tradeMatchPct: number;
  minSalary: number;
  maxPct: number;
  supermaxPct: number;
  rookiePct: number;
  floorPct: number;
  growthPct: number;
  /** Move every contract with the cap. */
  scaleContracts: boolean;
}

export type CapNumber = Exclude<keyof CapConfig, 'hardCap' | 'noCap' | 'deadMoney' | 'scaleContracts'>;

/** What each number may be: `counts` in a league that counts on the boards, `god` in god mode. */
export const CAP_LIMITS: Record<CapNumber, { counts: [number, number]; god: [number, number]; step: number }> = {
  salaryCap: { counts: [100_000_000, 200_000_000], god: [50_000_000, 500_000_000], step: 5_000_000 },
  taxPct: { counts: [105, 160], god: [100, 300], step: 5 },
  taxRate: { counts: [1, 5], god: [0, 10], step: 0.25 },
  apronPct: { counts: [0, 170], god: [0, 300], step: 5 },
  tradeMatchPct: { counts: [100, 125], god: [100, 500], step: 5 },
  minSalary: { counts: [800_000, 2_500_000], god: [100_000, 10_000_000], step: 50_000 },
  maxPct: { counts: [25, 35], god: [10, 60], step: 1 },
  supermaxPct: { counts: [30, 40], god: [10, 70], step: 1 },
  rookiePct: { counts: [50, 150], god: [10, 400], step: 10 },
  floorPct: { counts: [80, 100], god: [0, 100], step: 5 },
  growthPct: { counts: [0, 10], god: [0, 40], step: 1 },
};

export interface CapPreset { id: string; name: string; line: string; godMode?: boolean; config: CapConfig }

const STANDARD: CapConfig = {
  salaryCap: 140_000_000, taxPct: 120, taxRate: 1.5, apronPct: 0, hardCap: false, noCap: false, deadMoney: true, tradeMatchPct: 125, minSalary: 1_150_000,
  maxPct: 30, supermaxPct: 35, rookiePct: 100, floorPct: 90, growthPct: 0, scaleContracts: true,
};

export const CAP_PRESETS: CapPreset[] = [
  { id: 'standard', name: 'Standard', line: 'A $140M soft cap. Teams may pass it to keep their own players.', config: STANDARD },
  { id: 'nba', name: 'Like the NBA', line: 'Heavier tax, no added salary for the top spenders, and a cap that grows 7% a year.', config: { ...STANDARD, salaryCap: 155_000_000, taxRate: 2.5, apronPct: 135, growthPct: 7 } },
  { id: 'hard', name: 'Hard cap', line: 'Nobody goes over $140M, for any reason. Depth beats stars.', config: { ...STANDARD, hardCap: true, maxPct: 28, supermaxPct: 32 } },
  { id: 'big', name: 'Big spenders', line: 'A $200M cap and a light tax: superteams can stay together.', config: { ...STANDARD, salaryCap: 200_000_000, taxPct: 140, taxRate: 1, maxPct: 32, supermaxPct: 38 } },
  { id: 'tight', name: 'Tight money', line: 'A $110M cap, a harsh tax, and even trades only for teams far over it.', config: { ...STANDARD, salaryCap: 110_000_000, taxPct: 110, taxRate: 4, apronPct: 120, tradeMatchPct: 110, maxPct: 28, supermaxPct: 32 } },
  { id: 'none', name: 'No cap', line: 'Sign anyone and trade anyone. Salaries never get in the way.', godMode: true, config: { ...STANDARD, noCap: true, deadMoney: false, taxPct: 300, taxRate: 0, tradeMatchPct: 500, floorPct: 0 } },
];

const pct = (part: number, whole: number) => Math.round(part / Math.max(1, whole) * 100);

/** The cap as it stands now, in the page's own terms. */
export function capConfigOf(cap: SalaryCapSettings): CapConfig {
  return {
    salaryCap: cap.salaryCap, taxPct: pct(cap.luxuryTaxLine, cap.salaryCap), taxRate: cap.luxuryTaxMultiplier, apronPct: cap.apronLine ? pct(cap.apronLine, cap.salaryCap) : 0,
    hardCap: cap.hardCapEnabled, noCap: !!cap.noCap, deadMoney: !!cap.deadMoney, tradeMatchPct: cap.tradeMatchPct ?? 125, minSalary: cap.minSalary,
    maxPct: Math.round(cap.maxSalaryPctOfCap * 100), supermaxPct: Math.round((cap.supermaxPctOfCap ?? 0.35) * 100), rookiePct: cap.rookiePct ?? 100,
    floorPct: cap.floorPct ?? 90, growthPct: cap.growthPct ?? 0, scaleContracts: true,
  };
}

/** Two set-ups that play the same. The tax line is stored in dollars, so a percent can round by one. */
export const sameCap = (a: CapConfig, b: CapConfig) => (Object.keys(CAP_LIMITS) as CapNumber[]).every(k => Math.abs(a[k] - b[k]) <= (k === 'taxPct' || k === 'apronPct' ? 1.5 : 0))
  && a.hardCap === b.hardCap && a.noCap === b.noCap && a.deadMoney === b.deadMoney;
export const capPresetOf = (config: CapConfig) => CAP_PRESETS.find(p => sameCap({ ...p.config, deadMoney: config.deadMoney }, config));

/** A set-up held inside what this league may use; anything odd from a file or an old save becomes its nearest limit. */
export function allowedCap(config: CapConfig, godMode: boolean): CapConfig {
  const out = { ...STANDARD, ...config };
  for (const key of Object.keys(CAP_LIMITS) as CapNumber[]) {
    const [low, high] = CAP_LIMITS[key][godMode ? 'god' : 'counts'];
    const value = Number(out[key]);
    out[key] = Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : STANDARD[key];
  }
  // Off, or a real line above the tax: never something in between.
  if (out.apronPct > 0) out.apronPct = Math.max(out.apronPct, out.taxPct);
  out.supermaxPct = Math.max(out.supermaxPct, out.maxPct);
  out.noCap = godMode && !!out.noCap;
  out.hardCap = !!out.hardCap && !out.noCap;
  out.deadMoney = !!out.deadMoney;
  // Without god mode the contracts always move too: a raised cap can't hand out free room.
  out.scaleContracts = !godMode || out.scaleContracts !== false;
  return out;
}

const round10k = (n: number) => Math.round(n / 10_000) * 10_000;

function scaleDeal<T extends Contract>(deal: T, by: number, least: number): T {
  return { ...deal, annualSalary: Math.max(least, round10k(deal.annualSalary * by)),
    ...(deal.extension ? { extension: { ...deal.extension, annualSalary: Math.max(least, round10k(deal.extension.annualSalary * by)) } } : {}) };
}

/** Puts a set-up in place now, for the whole league. */
export function applyCap(extras: GMLeagueExtras, config: CapConfig): GMLeagueExtras {
  const { next: _next, noCap: _noCap, apronLine: _apron, deadMoney: _dead, ...old } = extras.capSettings;
  const capSettings: SalaryCapSettings = {
    ...old, salaryCap: config.salaryCap, luxuryTaxLine: Math.round(config.salaryCap * config.taxPct / 100), luxuryTaxMultiplier: config.taxRate,
    hardCapEnabled: config.hardCap, minSalary: config.minSalary, maxSalaryPctOfCap: config.maxPct / 100, supermaxPctOfCap: config.supermaxPct / 100,
    tradeMatchPct: config.tradeMatchPct, rookiePct: config.rookiePct, floorPct: config.floorPct, growthPct: config.growthPct, baseCap: old.baseCap ?? old.salaryCap,
    ...(config.noCap ? { noCap: true } : {}), ...(config.deadMoney ? { deadMoney: true } : {}), ...(config.apronPct ? { apronLine: Math.round(config.salaryCap * config.apronPct / 100) } : {}),
  };
  const by = config.salaryCap / Math.max(1, old.salaryCap);
  if (!config.scaleContracts || by === 1) return { ...extras, capSettings };
  return { ...extras, capSettings, contracts: Object.fromEntries(Object.entries(extras.contracts).map(([id, deal]) => [id, scaleDeal(deal, by, config.minSalary)])) };
}

/** Whether a change starts now, or waits for the next season because the league counts on the boards and has begun. */
export function capStartsNow(league: League): boolean {
  if (league.settings.sandboxMode) return true;
  return !league.franchiseHistory?.length && !league.schedule.some(g => g.played) && (league.seasonPhase ?? 'regular_season') === 'regular_season';
}

/** The player's change: in place now, or filed for the next season. */
export function chooseCap(league: League, extras: GMLeagueExtras, config: CapConfig): { extras: GMLeagueExtras; now: boolean } {
  const allowed = allowedCap(config, !!league.settings.sandboxMode);
  if (capStartsNow(league)) return { extras: applyCap(extras, allowed), now: true };
  const { next: _next, ...cap } = extras.capSettings;
  return { extras: { ...extras, capSettings: sameCap(allowed, capConfigOf(cap)) ? cap : { ...cap, next: allowed } }, now: false };
}

/** A new league year: a filed change starts, then the cap grows. Contracts already signed keep their salary while it grows. */
export function newCapYear(extras: GMLeagueExtras, godMode: boolean): GMLeagueExtras {
  const filed = extras.capSettings.next;
  const ready = filed ? applyCap(extras, allowedCap(filed, godMode)) : extras;
  const cap = ready.capSettings, by = 1 + (cap.growthPct ?? 0) / 100;
  if (by <= 1) return ready;
  return { ...ready, capSettings: { ...cap, baseCap: cap.baseCap ?? cap.salaryCap, salaryCap: round10k(cap.salaryCap * by), luxuryTaxLine: round10k(cap.luxuryTaxLine * by),
    minSalary: round10k(cap.minSalary * by), ...(cap.apronLine ? { apronLine: round10k(cap.apronLine * by) } : {}) } };
}
