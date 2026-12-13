import type { KeySoundKind } from './SoundEngine';

export type ShotIndex = 0 | 1 | 2 | 3;

export interface KeyBeat {
  timeSec: number;
  shot: ShotIndex;
  uv: [number, number];
  typedText: string;
  soundKind: KeySoundKind;
  colorHex: string;
  isEnterClimax?: boolean;
}

export interface ShotSpec {
  index: ShotIndex;
  src: string;
  startSec: number;
  endSec: number;
  /** Depth-parallax profile: 0 = overhead radial, 1 = left-to-right side macro, 2 = climax burst */
  depthProfile: number;
  panStart: [number, number];
  panEnd: [number, number];
  zoomStart: number;
  zoomEnd: number;
  rollStart: number;
  rollEnd: number;
}

export const TOTAL_DURATION_SEC = 9.6;

export const ANIME_SHOTS: ShotSpec[] = [
  {
    index: 0,
    src: '/scenes/shot1_overhead.jpg',
    startSec: 0.0,
    endSec: 1.15,
    depthProfile: 0,
    panStart: [0.0, 0.02],
    panEnd: [0.0, -0.01],
    zoomStart: 1.01,
    zoomEnd: 1.07,
    rollStart: 0.0,
    rollEnd: -0.008,
  },
  {
    index: 1,
    src: '/scenes/shot2_etc.jpg',
    startSec: 1.15,
    endSec: 4.35,
    depthProfile: 1,
    panStart: [-0.035, 0.01],
    panEnd: [0.04, -0.025],
    zoomStart: 1.06,
    zoomEnd: 1.14,
    rollStart: -0.022,
    rollEnd: 0.016,
  },
  {
    index: 2,
    src: '/scenes/shot3_bang.jpg',
    startSec: 4.35,
    endSec: 6.45,
    depthProfile: 1,
    panStart: [-0.02, 0.015],
    panEnd: [0.018, -0.01],
    zoomStart: 1.08,
    zoomEnd: 1.17,
    rollStart: -0.018,
    rollEnd: 0.012,
  },
  {
    index: 3,
    src: '/scenes/shot4_climax.jpg',
    startSec: 6.45,
    endSec: TOTAL_DURATION_SEC,
    depthProfile: 2,
    panStart: [0.02, -0.01],
    panEnd: [0.0, 0.015],
    zoomStart: 1.12,
    zoomEnd: 1.02,
    rollStart: 0.02,
    rollEnd: 0.0,
  },
];

export const KEY_BEATS: KeyBeat[] = [
  {
    timeSec: 1.5,
    shot: 1,
    uv: [0.69, 0.56],
    typedText: 'E',
    soundKind: 'alpha',
    colorHex: '#38bdf8',
  },
  {
    timeSec: 2.25,
    shot: 1,
    uv: [0.85, 0.56],
    typedText: 'ET',
    soundKind: 'alpha',
    colorHex: '#38bdf8',
  },
  {
    timeSec: 3.0,
    shot: 1,
    uv: [0.66, 0.35],
    typedText: 'ETC',
    soundKind: 'alpha',
    colorHex: '#38bdf8',
  },
  {
    timeSec: 3.75,
    shot: 1,
    uv: [0.68, 0.2],
    typedText: 'ETC ',
    soundKind: 'space',
    colorHex: '#60a5fa',
  },
  {
    timeSec: 4.65,
    shot: 2,
    uv: [0.58, 0.55],
    typedText: 'ETC !',
    soundKind: 'bang',
    colorHex: '#a78bfa',
  },
  {
    timeSec: 5.25,
    shot: 2,
    uv: [0.58, 0.55],
    typedText: 'ETC !!',
    soundKind: 'bang',
    colorHex: '#c084fc',
  },
  {
    timeSec: 5.85,
    shot: 2,
    uv: [0.58, 0.55],
    typedText: 'ETC !!!',
    soundKind: 'bang',
    colorHex: '#f472b6',
  },
  {
    timeSec: 6.55,
    shot: 3,
    uv: [0.71, 0.36],
    typedText: 'ETC !!!',
    soundKind: 'enter',
    colorHex: '#22d3ee',
    isEnterClimax: true,
  },
];
