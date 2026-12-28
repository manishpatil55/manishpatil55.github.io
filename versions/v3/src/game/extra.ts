import type * as THREE from 'three';
import type { Band } from './band';
import type { Planet } from './planet';

/** Something you can act on: where it is, how close you must be, how high its label floats, and what happens. */
export type Thing = { dir: () => THREE.Vector3; r: number; high: number; label: () => string | null; act: () => void };

/** What the world lends to anything that lives in it beside the quests. */
export type Host = {
  planet: Planet;
  scene: THREE.Scene;
  /** The player: a unit vector on the sphere, and the way they face. */
  up: () => THREE.Vector3;
  face: () => THREE.Vector3;
  driving: () => boolean;
  /** How far the player's feet are above the ground, in metres. */
  high: () => number;
  /** False on the title screen, in a panel, or while the booster flies. */
  playing: () => boolean;
  /** True when the visitor asked for less motion. */
  calm: boolean;
  /** A point above the ground. */
  spot: (dir: THREE.Vector3, high: number) => THREE.Vector3;
  burst: (at: THREE.Vector3, n: number, colors: number[], power: number, gravity?: number, size?: number) => void;
  fx: Band['fx'];
  say: (who: string, text: string, at: () => THREE.Vector3) => void;
  toast: (title: string, text: string) => void;
};

/** One addition to the world. It adds its own meshes to host.scene and its own actions to `things`. */
export interface Extra {
  readonly things?: Thing[];
  update(dt: number, t: number, beat: number): void;
  dispose?(): void;
}
