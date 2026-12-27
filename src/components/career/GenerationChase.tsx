import type { CareerMeta } from '../../career/career';
import { lastGenerationTargets } from '../../career/generations';
import type { UniverseLineage } from '../../career/universe';

/** Beat the last generation: the previous Universe player's marks, each ticked once the new player passes it. */
export function GenerationChase({ lineage, meta }: { lineage?: UniverseLineage; meta: CareerMeta }) {
  const chase = lastGenerationTargets(lineage, meta);
  if (!chase) return null;
  const passed = chase.targets.filter(item => item.passed).length;
  return <section className="career-generation-chase" aria-label="Beat the last generation">
    <p className="career-hof-heading"><strong>Beat the last generation</strong><small>{passed} of {chase.targets.length} passed</small></p>
    <small>Chasing {chase.name}</small>
    <ul>{chase.targets.map(item => <li key={item.id} className={item.passed ? 'passed' : undefined}>
      <span>{item.label}</span>
      <span>{item.yours.toLocaleString()} / {item.theirs.toLocaleString()}{item.passed ? ' · passed' : ''}</span>
    </li>)}</ul>
  </section>;
}
