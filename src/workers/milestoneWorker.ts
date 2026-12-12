/// <reference lib="webworker" />
import { loadNbaHistory } from '../history/nbaHistoryData';
import type { Counts, HuntConfig } from '../milestone/model';
import type { Task, RecordedMatch } from '../milestone/hunt';
import { prepareHunt, type HuntWorld } from '../milestone/player';
import { simulateHuntAttempt, type Attempt } from '../milestone/simulate';

export type HuntWorkerIn = { kind: 'init'; config: HuntConfig; dataUrl: string } | { kind: 'run'; tasks: Task[] } | { kind: 'inspect'; match: RecordedMatch };
export type HuntWorkerOut =
  | { kind: 'ready' }
  | { kind: 'attempt'; task: Task; result: Attempt }
  | { kind: 'work'; attempt: number; counts: Counts }
  | { kind: 'inspection'; result: Attempt }
  | { kind: 'failed'; message: string };

let config: HuntConfig | undefined;
let world: HuntWorld | undefined;
const post = (message: HuntWorkerOut) => self.postMessage(message);

self.onmessage = async (event: MessageEvent<HuntWorkerIn>) => {
  try {
    const message = event.data;
    if (message.kind === 'init') {
      config = message.config;
      world = prepareHunt(await loadNbaHistory(message.dataUrl), config);
      post({ kind: 'ready' });
    } else if (world && config) {
      if (message.kind === 'run') for (const task of message.tasks) {
        const active = config.milestones.filter(m => task.ids.includes(m.id));
        post({ kind: 'attempt', task, result: await simulateHuntAttempt(world, task.scope, task.seed, active, {
          onProgress: counts => post({ kind: 'work', attempt: task.attempt, counts }),
        }) });
      }
      else post({ kind: 'inspection', result: await simulateHuntAttempt(world, message.match.scope, message.match.seed, config.milestones,
        { inspect: message.match.observation.key }) });
    }
  } catch (error) {
    post({ kind: 'failed', message: error instanceof Error ? error.message : 'The simulation stopped unexpectedly.' });
  }
};
