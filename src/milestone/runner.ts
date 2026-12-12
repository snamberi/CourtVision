import { acceptAttempt, nextTasks, runtimeLimit, type HuntState, type RecordedMatch, type Task } from './hunt';
import { saveCheckpoint } from './storage';
import type { HuntWorkerIn, HuntWorkerOut } from '../workers/milestoneWorker';
import type { Counts, HuntConfig } from './model';
import type { GameResult } from '../simulation/boxscore';
import { loadNbaHistoryBytes } from '../history/nbaHistoryData';

const worker = () => new Worker(new URL('../workers/milestoneWorker.ts', import.meta.url), { type: 'module' });
const send = (target: Worker, message: HuntWorkerIn) => target.postMessage(message);
const initialize = (target: Worker, config: HuntConfig, data: ArrayBuffer) => send(target, { kind: 'init', config, data });

export function runHunt(initial: HuntState, onUpdate: (state: HuntState, inFlight: Counts) => void,
  onEnd: (state: HuntState, error?: string) => void) {
  let state = initial;
  const started = performance.now();
  const elapsed = () => Math.round(initial.elapsed + performance.now() - started);
  const deadline = runtimeLimit(initial.config);
  const light = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 2;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const count = Math.max(1, Math.min(initial.config.resources, light || memory <= 2 ? 1 : memory <= 4 ? 4 : 16, Math.max(1, cores - 1)));
  const batchSize = initial.lanes.every(l => l.scope === 'game') ? 6 : 1;
  const workers = new Map<Worker, number>();
  const outstanding = new Map<number, Task>();
  let stopped = false, lastSave = started;
  const received = new Map<number, Extract<HuntWorkerOut, { kind: 'attempt' }>>();
  const work = new Map<number, Counts>();
  const end = (reason?: HuntState['reason'], error?: string) => {
    if (stopped) return state;
    stopped = true;
    clearInterval(timer);
    window.removeEventListener('pagehide', persist);
    workers.forEach((_, engine) => engine.terminate());
    received.clear();
    outstanding.clear();
    state = { ...state, elapsed: elapsed(), reason };
    saveCheckpoint(state);
    onEnd(state, error);
    return state;
  };
  const persist = () => saveCheckpoint({ ...state, elapsed: elapsed() });
  const dispatch = () => {
    if (stopped) return;
    if (elapsed() >= deadline) { end('time'); return; }
    for (const [engine, pending] of workers) {
      if (pending !== 0) continue;
      const slots = Math.min(batchSize, count * batchSize * 2 - outstanding.size);
      if (slots <= 0) break;
      const tasks = nextTasks(state, slots, outstanding.values());
      if (!tasks.length) {
        if (!outstanding.size) end(state.reason ?? 'sample');
        break;
      }
      for (const task of tasks) outstanding.set(task.attempt, task);
      workers.set(engine, tasks.length);
      send(engine, { kind: 'run', tasks });
    }
  };
  const timer = window.setInterval(() => {
    if (elapsed() >= deadline) { end('time'); return; }
    const snapshot = { ...state, elapsed: elapsed() };
    if (performance.now() - lastSave > 2000) { persist(); lastSave = performance.now(); }
    const inFlight = { games: 0, seasons: 0, careers: 0 };
    for (const item of work.values()) { inFlight.games += item.games; inFlight.seasons += item.seasons; }
    onUpdate(snapshot, inFlight);
  }, 250);
  window.addEventListener('pagehide', persist);
  void loadNbaHistoryBytes().then(data => {
    if (stopped) return;
    for (let i = 0; i < count; i++) {
      const engine = worker();
      workers.set(engine, -1);
      engine.onerror = () => end(undefined, 'A simulation worker stopped. Resume to retry from the checkpoint.');
      engine.onmessage = (event: MessageEvent<HuntWorkerOut>) => {
        if (stopped) return;
        const message = event.data;
        if (message.kind === 'failed') { end(undefined, message.message); return; }
        if (message.kind === 'ready') { workers.set(engine, 0); dispatch(); return; }
        if (message.kind === 'work') { work.set(message.attempt, message.counts); return; }
        if (message.kind !== 'attempt') return;
        work.delete(message.task.attempt);
        if (elapsed() >= deadline) { end('time'); return; }
        received.set(message.task.attempt, message);
        workers.set(engine, workers.get(engine)! - 1);
        while (received.has(state.attempts + 1)) {
          const next = received.get(state.attempts + 1)!;
          received.delete(next.task.attempt);
          outstanding.delete(next.task.attempt);
          state = acceptAttempt(state, next.task, next.result, elapsed());
          if (state.reason) { end(state.reason); return; }
        }
        dispatch();
      };
      initialize(engine, initial.config, data);
    }
  }).catch(error => end(undefined, error instanceof Error ? error.message : 'This browser could not start a simulation worker.'));
  return { pause: () => end(), stop: () => end('stopped') };
}

export function inspectHuntGame(config: HuntConfig, match: RecordedMatch) {
  const engine = worker();
  let cancelled = false;
  const result = new Promise<GameResult>((resolve, reject) => {
    engine.onerror = () => { engine.terminate(); reject(new Error('The box score worker stopped.')); };
    engine.onmessage = (event: MessageEvent<HuntWorkerOut>) => {
      const message = event.data;
      if (message.kind === 'ready') send(engine, { kind: 'inspect', match });
      if (message.kind === 'inspection') {
        engine.terminate();
        if (message.result.box) resolve(message.result.box);
        else reject(new Error('The saved game could not be reproduced with this engine version.'));
      } else if (message.kind === 'failed') {
        engine.terminate();
        reject(new Error(message.message));
      }
    };
    void loadNbaHistoryBytes().then(data => { if (!cancelled) initialize(engine, config, data); })
      .catch(error => { if (!cancelled) { engine.terminate(); reject(error); } });
  });
  return { result, cancel: () => { cancelled = true; engine.terminate(); } };
}
