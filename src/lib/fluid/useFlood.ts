import { writable } from 'svelte/store';

export type FloodState =
  | 'idle'
  | 'pouring'
  | 'overflowing'
  | 'flooding'
  | 'submerged'
  | 'settled';

export interface StartFloodOptions {
  duration?: number;
  targetRoute?: string | null;
  sourceEl?: HTMLElement | null;
  debug?: boolean;
  onNavigate?: (route: string) => void;
}

export interface FloodSnapshot {
  state: FloodState;
  progress: number;
  particleCount: number;
  fps: number;
  debug: boolean;
}

interface FloodBridge {
  startFlood: (opts?: StartFloodOptions) => void;
  reset: () => void;
  setDebug: (enabled: boolean) => void;
  settleImmediate: () => void;
}

const initialSnapshot: FloodSnapshot = {
  state: 'idle',
  progress: 0,
  particleCount: 0,
  fps: 60,
  debug: false,
};

export const floodStore = writable<FloodSnapshot>(initialSnapshot);

let activeBridge: FloodBridge | null = null;
let currentSnapshot: FloodSnapshot = initialSnapshot;
floodStore.subscribe((val) => {
  currentSnapshot = val;
});

export function registerFloodBridge(bridge: FloodBridge | null): void {
  activeBridge = bridge;
}

export function useFlood() {
  return {
    subscribe: floodStore.subscribe,
    startFlood: (opts?: StartFloodOptions) => activeBridge?.startFlood(opts),
    reset: () => activeBridge?.reset(),
    setDebug: (enabled: boolean) => activeBridge?.setDebug(enabled),
    settleImmediate: () => activeBridge?.settleImmediate(),
    get state(): FloodState {
      return currentSnapshot.state;
    },
    get progress(): number {
      return currentSnapshot.progress;
    },
  };
}
