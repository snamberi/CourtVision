// Session-scoped owner test setting. Never store in localStorage, backups or shared player progress.
let override: number | null = null;
export function getOwnerLuck(): number | null { return override; }
export function setOwnerLuck(value: unknown): void {
  const next = typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100000000 ? value : null;
  if (next === override) return;
  override = next;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('cv-relics-changed'));
    window.dispatchEvent(new Event('courtvision:profile'));
  }
}

let spinBonus = 0;
export function getOwnerSpinBonus(): number { return spinBonus; }
export function setOwnerSpinBonus(value: unknown): void {
  const next = typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100 ? value : 0;
  if (next === spinBonus) return;
  spinBonus = next;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('cv-relics-changed'));
}
