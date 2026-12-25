/// <reference lib="webworker" />
import { parseNbaHistory } from '../history/nbaHistoryData';
import type { Counts, HuntConfig, Milestone } from '../milestone/model';
import { huntScenario } from '../milestone/model';
import type { Task, RecordedMatch } from '../milestone/hunt';
import { prepareHunt, type HuntWorld } from '../milestone/player';
import { simulateHuntAttempt, type Attempt } from '../milestone/simulate';

export type HuntWorkerIn = { kind: 'init'; config: HuntConfig; data: ArrayBuffer } | { kind: 'run'; tasks: Task[] } | { kind: 'inspect'; match: RecordedMatch };
export type HuntWorkerOut =
  | { kind: 'ready' }
  | { kind: 'attempt'; task: Task; result: Attempt }
  | { kind: 'work'; attempt: number; counts: Counts }
  | { kind: 'inspection'; result: Attempt }
  | { kind: 'failed'; message: string };

let config: HuntConfig | undefined;
let world: HuntWorld | undefined;
let comparison: HuntWorld | undefined;
const activeGoals = new Map<string, Milestone[]>();
const post = (message: HuntWorkerOut) => self.postMessage(message);

self.onmessage = async (event: MessageEvent<HuntWorkerIn>) => {
  try {
    const message = event.data;
    if (message.kind === 'init') {
      config = message.config;
      activeGoals.clear();
      const history = parseNbaHistory(new Uint8Array(message.data));
      world = prepareHunt(history, config);
      comparison = config.comparison ? prepareHunt(history, { ...config, ...huntScenario(config.comparison) }) : undefined;
      post({ kind: 'ready' });
    } else if (world && config) {
      if (message.kind === 'run') for (const task of message.tasks) {
        const key = task.ids.join(',');
        let active = activeGoals.get(key);
        if (!active) {
          active = config.milestones.filter(m => task.ids.includes(m.id));
          activeGoals.set(key, active);
        }
        const result = await simulateHuntAttempt(world, task.scope, task.seed, active, {
          records: config.recordBook,
          onProgress: counts => post({ kind: 'work', attempt: task.attempt, counts }),
        });
        if (comparison) result.comparison = await simulateHuntAttempt(comparison, task.scope, task.seed, active, { records: config.recordBook });
        post({ kind: 'attempt', task, result });
      }
      else post({ kind: 'inspection', result: await simulateHuntAttempt(world, message.match.scope, message.match.seed, config.milestones,
        { inspect: message.match.observation.key }) });
    }
  } catch (error) {
    post({ kind: 'failed', message: error instanceof Error ? error.message : 'The simulation stopped unexpectedly.' });
  }
};
