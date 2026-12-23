import { describe, expect, it } from 'vitest';
import { projectCap } from '../components/CapPlanner';

describe('Update 51 Career and Front Office picks', () => {
  it('projects cap room five seasons ahead as deals expire', () => {
    const deals = [{ annualSalary: 40, yearsRemaining: 2 }, { annualSalary: 30, yearsRemaining: 4, teamOption: true }, { annualSalary: 20, yearsRemaining: 1, extension: { annualSalary: 25, years: 3 } }] as never[];
    const rows = projectCap(deals, 140, 5);
    expect(rows.map(r => r.room)).toEqual([50, 45, 85, 85, 140]);
    expect(projectCap(deals, 140)).toHaveLength(3);
  });
});
