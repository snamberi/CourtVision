/// <reference lib="webworker" />
import { pregameHomeChance } from '../simulation/pregame';
import type { PreparedGame } from '../simulation/league';

/** Plays the next game over and over for the header's win chance, off the page so nothing stutters. */
self.onmessage = (e: MessageEvent<{ id: string; input: PreparedGame['input'] }>) => {
  self.postMessage({ id: e.data.id, home: pregameHomeChance(e.data.input) });
};
