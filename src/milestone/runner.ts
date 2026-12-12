import { acceptAttempt, nextTasks, runtimeLimit, type HuntState, type RecordedMatch } from './hunt';
import { saveCheckpoint } from './storage';
import type { HuntWorkerIn, HuntWorkerOut } from '../workers/milestoneWorker';
import type { Counts, HuntConfig } from './model';
import type { GameResult } from '../simulation/boxscore';
import { NBA_HISTORY_URL } from '../history/nbaHistoryData';

const worker = () => new Worker(new URL('../workers/milestoneWorker.ts', import.meta.url), { type: 'module' });
const send = (target: Worker, message: HuntWorkerIn) => target.postMessage(message);
const initialize = (target: Worker, config: HuntConfig) => send(target, { kind: 'init', config,
  dataUrl: new URL(`${import.meta.env.BASE_URL}${NBA_HISTORY_URL}`, document.baseURI).href });

export function runHunt(initial: HuntState, onUpdate: (state: HuntState, inFlight: Counts) => void,
  onEnd: (state: HuntState, error?: string) => void) {
  let state = initial;
  const started = performance.now();
  const elapsed = () => Math.round(initial.elapsed + performance.now() - started);
  const deadline = runtimeLimit(initial.config);
  const light = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 2;
  const maxWorkers = initial.lanes.every(l => l.scope === 'game') ? 4 : 2;
  const count = Math.max(1, Math.min(initial.config.resources, maxWorkers, light ? 1 : Math.max(1, cores - 1)));
  const workers: Worker[] = [];
  let ready = 0, pending = 0, stopped = false, lastSave = started;
  const received = new Map<number, Extract<HuntWorkerOut, { kind: 'attempt' }>>();
  const work = new Map<number, Counts>();
  const end = (reason?: HuntState['reason'], error?: string) => {
    if (stopped) return state;
    stopped = true;
    clearInterval(timer);
    window.removeEventListener('pagehide', persist);
    workers.forEach(engine => engine.terminate());
    received.clear();
    state = { ...state, elapsed: elapsed(), reason };
    saveCheckpoint(state);
    onEnd(state, error);
    return state;
  };
  const persist = () => saveCheckpoint({ ...state, elapsed: elapsed() });
  const dispatch = () => {
    if (stopped) return;
    if (elapsed() >= deadline) { end('time'); return; }
    const wave = nextTasks(state, count * (maxWorkers === 4 ? 6 : 1));
    if (!wave.length) { end(state.reason ?? 'sample'); return; }
    pending = wave.length;
    workers.forEach((engine, i) => {
      const tasks = wave.filter((_, index) => index % count === i);
      if (tasks.length) send(engine, { kind: 'run', tasks });
    });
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
  try {
    for (let i = 0; i < count; i++) {
      const engine = worker();
      workers.push(engine);
      engine.onerror = () => end(undefined, 'A simulation worker stopped. Resume to retry from the checkpoint.');
      engine.onmessage = (event: MessageEvent<HuntWorkerOut>) => {
        if (stopped) return;
        const message = event.data;
        if (message.kind === 'failed') { end(undefined, message.message); return; }
        if (message.kind === 'ready') { if (++ready === count) dispatch(); return; }
        if (message.kind === 'work') { work.set(message.attempt, message.counts); return; }
        if (message.kind !== 'attempt') return;
        work.delete(message.task.attempt);
        if (elapsed() >= deadline) { end('time'); return; }
        received.set(message.task.attempt, message);
        pending--;
        while (received.has(state.attempts + 1)) {
          const next = received.get(state.attempts + 1)!;
          received.delete(next.task.attempt);
          state = acceptAttempt(state, next.task, next.result, elapsed());
          if (state.reason) { end(state.reason); return; }
        }
        if (pending === 0) dispatch();
      };
      initialize(engine, initial.config);
    }
  } catch (error) {
    queueMicrotask(() => end(undefined, error instanceof Error ? error.message : 'This browser could not start a simulation worker.'));
  }
  return { pause: () => end(), stop: () => end('stopped') };
}

export function inspectHuntGame(config: HuntConfig, match: RecordedMatch) {
  const engine = worker();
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
    initialize(engine, config);
  });
  return { result, cancel: () => engine.terminate() };
}
