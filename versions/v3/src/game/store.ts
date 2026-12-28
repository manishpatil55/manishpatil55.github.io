import type { Look } from './screen';
import type { QuestId } from './quests';
import type { Music } from './music';

export type Panel = 'resume' | 'snake' | 'easel' | 'robot' | 'cinema' | 'board' | 'log' | 'help' | 'radio' | 'stars' | 'parrot' | 'boat' | null;
/** The closest quest still waiting: how far in metres, and which way from where you are looking, in degrees clockwise. */
export type Next = { id: QuestId; metres: number; turn: number };
export type Ui = {
  phase: 'loading' | 'title' | 'play';
  /** What the action button would do right now. */
  action: string | null;
  panel: Panel;
  card: QuestId | null;
  done: QuestId[];
  resume: boolean;
  next: Next | null;
  toast: { title: string; text: string; n: number } | null;
  say: { who: string; text: string; n: number } | null;
  look: Look;
  /** Letter size, as an index into SIZE_NAMES. */
  size: number;
  booting: Look | null;
  sound: boolean;
  driving: boolean;
  rocket: { state: 'fall' | 'landed' | 'crashed'; height: number; speed: number; fuel: number } | null;
  music: Music;
  touch: boolean;
  camera: 'off' | 'asking' | 'on' | 'blocked' | 'missing' | 'failed';
  /** What the face reader sees, for example "happy", or null. */
  feeling: string | null;
  moon: boolean;
  /** How many of the 95 hidden characters have been picked up. */
  found: number;
  /** The chai run, while one is on: seconds left, cups delivered, and the way to the next door. */
  run: { left: number; done: number; of: number; to: string; metres: number; turn: number } | null;
};

let state: Ui = {
  phase: 'loading', action: null, panel: null, card: null, done: [], resume: false, next: null, toast: null, say: null, look: 'linux', size: 1, booting: null, sound: true,
  driving: false, rocket: null, music: { kind: 'wait' }, touch: false, camera: 'off', feeling: null, moon: false, found: 0, run: null,
};
const listeners = new Set<() => void>();
export const ui = {
  get: () => state,
  set(next: Partial<Ui>) { state = { ...state, ...next }; listeners.forEach((l) => l()); },
  watch(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};
