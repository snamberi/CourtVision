import type { Condition, Milestone, Unit } from './model';

/** One-tap starter goals for Milestone Hunt. Each template becomes an ordinary, editable milestone. */
export interface MilestoneTemplate { id: string; label: string; unit: Unit; groups: Condition[][] }

const at = (metric: string, value: number, minimum = 1): Condition => ({ metric, op: '>=', value, minimum });

export const MILESTONE_TEMPLATES: MilestoneTemplate[] = [
  { id: 'fifty', label: '50-point game', unit: 'game', groups: [[at('points', 50)]] },
  { id: 'sixty', label: '60-point game', unit: 'game', groups: [[at('points', 60)]] },
  { id: 'triple-double', label: 'Triple-double game', unit: 'game', groups: [[at('tripleDoubles', 1)]] },
  { id: 'thirty-ppg', label: '30 PPG season', unit: 'season', groups: [[at('avg.points', 30, 58)]] },
  { id: 'triple-double-season', label: 'Triple-double season', unit: 'season',
    groups: [[at('avg.points', 10, 58), at('avg.rebounds', 10, 58), at('avg.ast', 10, 58)]] },
  { id: 'fifty-forty-ninety', label: '50/40/90 season', unit: 'season',
    groups: [[at('fgPct', 50, 600), at('tpPct', 40, 200), at('ftPct', 90, 150)]] },
  { id: 'mvp', label: 'MVP season', unit: 'season', groups: [[at('mvp', 1)]] },
  { id: 'finals-mvp', label: 'Title and Finals MVP', unit: 'playoffs', groups: [[at('champion', 1), at('fmvp', 1)]] },
  { id: 'thirty-thousand', label: '30,000 career points', unit: 'career', groups: [[at('points', 30_000)]] },
  { id: 'hall-of-fame', label: 'Hall of Famer', unit: 'career', groups: [[at('hof', 1)]] },
];

export function milestoneFromTemplate(template: MilestoneTemplate, id: number): Milestone {
  return { id, unit: template.unit, groups: template.groups.map(group => group.map(condition => ({ ...condition }))) };
}

/** Adds a template to the list. A single untouched starter milestone is replaced instead of kept beside it. */
export function addTemplate(milestones: Milestone[], template: MilestoneTemplate, untouched: (m: Milestone) => boolean): Milestone[] {
  const nextId = Math.max(0, ...milestones.map(m => m.id)) + 1;
  if (milestones.length === 1 && untouched(milestones[0])) return [milestoneFromTemplate(template, milestones[0].id)];
  if (milestones.length >= 10) return milestones;
  return [...milestones, milestoneFromTemplate(template, nextId)];
}
