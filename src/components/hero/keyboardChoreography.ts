import type { FingerName } from './RoboticHand';
import type { KeySoundKind } from './SoundEngine';

export type StepId =
  | 'overview'
  | 'E'
  | 'T'
  | 'C'
  | 'SPACE'
  | 'BANG_1'
  | 'BANG_2'
  | 'BANG_3'
  | 'ENTER'
  | 'FINALE';

export type HandSide = 'left' | 'right' | 'both_idle';

export interface ChoreographyStep {
  id: StepId;
  pressKeys: string[];
  focusKey: string | null;
  hand: HandSide;
  finger: FingerName | null;
  holdShift: boolean;
  /** True for hard cinematic cuts (e.g., Flow video overhead -> side FPV cut) */
  hardCut: boolean;
  /** Camera position offset from focusKey (or world coords when focusKey is null) */
  camOffset: [number, number, number];
  lookAtOffset: [number, number, number];
  /** Tiny-whoop FPV camera bank roll in radians */
  fpvRoll: number;
  aperture: number;
  durationMs: number;
  progressStart: number;
  progressEnd: number;
  soundKind: KeySoundKind | null;
  typedAfterStrike: string;
  nextStep: StepId;
}

export const CHOREOGRAPHY_STEPS: ChoreographyStep[] = [
  {
    // Beat 1: Clean overhead establishing shot (exact Flow video opening beat)
    id: 'overview',
    pressKeys: [],
    focusKey: null,
    hand: 'both_idle',
    finger: null,
    holdShift: false,
    hardCut: true,
    camOffset: [0, -0.42, 4.95],
    lookAtOffset: [0, 0.05, 0.25],
    fpvRoll: 0,
    aperture: 0.0004,
    durationMs: 950,
    progressStart: 0,
    progressEnd: 8,
    soundKind: null,
    typedAfterStrike: '',
    nextStep: 'E',
  },
  {
    // Hard cut to LEFT-SIDE Tiny-Whoop FPV skimming across keycap profiles (no back-of-hand blocking!)
    id: 'E',
    pressKeys: ['KeyE'],
    focusKey: 'KeyE',
    hand: 'left',
    finger: 'middle',
    holdShift: false,
    hardCut: true,
    camOffset: [-1.72, -0.36, 0.72],
    lookAtOffset: [0.05, 0.02, -0.02],
    fpvRoll: -0.07,
    aperture: 0.0028,
    durationMs: 1150,
    progressStart: 8,
    progressEnd: 19,
    soundKind: 'alpha',
    typedAfterStrike: 'E',
    nextStep: 'T',
  },
  {
    // FPV swoops smoothly along left-front side profile from E -> T
    id: 'T',
    pressKeys: ['KeyT'],
    focusKey: 'KeyT',
    hand: 'left',
    finger: 'index',
    holdShift: false,
    hardCut: false,
    camOffset: [-1.62, -0.52, 0.68],
    lookAtOffset: [0.05, 0.0, -0.02],
    fpvRoll: 0.04,
    aperture: 0.0028,
    durationMs: 1050,
    progressStart: 19,
    progressEnd: 30,
    soundKind: 'alpha',
    typedAfterStrike: 'ET',
    nextStep: 'C',
  },
  {
    // FPV dips low past C keycap & finger arch
    id: 'C',
    pressKeys: ['KeyC'],
    focusKey: 'KeyC',
    hand: 'left',
    finger: 'index',
    holdShift: false,
    hardCut: false,
    camOffset: [-1.52, -0.68, 0.64],
    lookAtOffset: [0.04, 0.04, -0.02],
    fpvRoll: -0.05,
    aperture: 0.0028,
    durationMs: 1050,
    progressStart: 30,
    progressEnd: 41,
    soundKind: 'alpha',
    typedAfterStrike: 'ETC',
    nextStep: 'SPACE',
  },
  {
    // Tiny-whoop FPV glides low across front Spacebar edge -> Right Thumb tap
    id: 'SPACE',
    pressKeys: ['Space'],
    focusKey: 'Space',
    hand: 'right',
    finger: 'thumb',
    holdShift: false,
    hardCut: false,
    camOffset: [1.58, -0.82, 0.68],
    lookAtOffset: [0.18, 0.05, -0.02],
    fpvRoll: 0.08,
    aperture: 0.0024,
    durationMs: 1100,
    progressStart: 41,
    progressEnd: 52,
    soundKind: 'space',
    typedAfterStrike: 'ETC ',
    nextStep: 'BANG_1',
  },
  {
    // Hard cut to dramatic LEFT-SIDE profile showing Left Pinky on Shift + Index striking 1/!
    id: 'BANG_1',
    pressKeys: ['ShiftLeft', 'Digit1'],
    focusKey: 'Digit1',
    hand: 'left',
    finger: 'index',
    holdShift: true,
    hardCut: true,
    camOffset: [-1.75, -0.45, 0.85],
    lookAtOffset: [0.05, -0.26, -0.06],
    fpvRoll: -0.06,
    aperture: 0.0022,
    durationMs: 1050,
    progressStart: 52,
    progressEnd: 62,
    soundKind: 'bang',
    typedAfterStrike: 'ETC !',
    nextStep: 'BANG_2',
  },
  {
    id: 'BANG_2',
    pressKeys: ['ShiftLeft', 'Digit1'],
    focusKey: 'Digit1',
    hand: 'left',
    finger: 'index',
    holdShift: true,
    hardCut: false,
    camOffset: [-1.62, -0.38, 0.80],
    lookAtOffset: [0.05, -0.26, -0.06],
    fpvRoll: -0.03,
    aperture: 0.0022,
    durationMs: 620,
    progressStart: 62,
    progressEnd: 72,
    soundKind: 'bang',
    typedAfterStrike: 'ETC !!',
    nextStep: 'BANG_3',
  },
  {
    id: 'BANG_3',
    pressKeys: ['ShiftLeft', 'Digit1'],
    focusKey: 'Digit1',
    hand: 'left',
    finger: 'index',
    holdShift: true,
    hardCut: false,
    camOffset: [-1.52, -0.32, 0.76],
    lookAtOffset: [0.05, -0.26, -0.06],
    fpvRoll: 0.02,
    aperture: 0.0022,
    durationMs: 620,
    progressStart: 72,
    progressEnd: 82,
    soundKind: 'bang',
    typedAfterStrike: 'ETC !!!',
    nextStep: 'ENTER',
  },
  {
    // Fast FPV flyover across the board to RIGHT-SIDE profile for the Enter slam
    id: 'ENTER',
    pressKeys: ['Enter'],
    focusKey: 'Enter',
    hand: 'right',
    finger: 'index',
    holdShift: false,
    hardCut: false,
    camOffset: [1.75, -0.58, 0.78],
    lookAtOffset: [-0.08, 0.02, -0.02],
    fpvRoll: 0.09,
    aperture: 0.0024,
    durationMs: 1200,
    progressStart: 82,
    progressEnd: 94,
    soundKind: 'enter',
    typedAfterStrike: 'ETC !!!',
    nextStep: 'FINALE',
  },
  {
    // Surreal FPV pull-out & orbit around levitating keycaps + glowing particles/ribbons
    id: 'FINALE',
    pressKeys: [],
    focusKey: null,
    hand: 'both_idle',
    finger: null,
    holdShift: false,
    hardCut: false,
    camOffset: [-1.85, -2.55, 2.25],
    lookAtOffset: [0.0, 0.12, 0.55],
    fpvRoll: -0.04,
    aperture: 0.001,
    durationMs: 2800,
    progressStart: 94,
    progressEnd: 100,
    soundKind: null,
    typedAfterStrike: 'ETC !!!',
    nextStep: 'overview',
  },
];

export function easeInOutCubic(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
