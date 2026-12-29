import type { AimAssistSettings, Pocket } from './types';

export const BOARD_SIZE = 800;
export const FRAME_THICKNESS = 52;
export const PLAY_MIN = FRAME_THICKNESS; // 52
export const PLAY_MAX = BOARD_SIZE - FRAME_THICKNESS; // 748
export const PLAY_SIZE = PLAY_MAX - PLAY_MIN; // 696
export const CENTER = BOARD_SIZE / 2; // 400

export const COIN_RADIUS = 15.5;
export const STRIKER_RADIUS = 20.5;

export const COIN_MASS = 1.0;
export const STRIKER_MASS = 2.35;

export const RESTITUTION_DISC = 0.88;
export const RESTITUTION_WALL = 0.82;

// Visual & physical corner pockets
export const POCKET_VISUAL_RADIUS = 27.5;
export const POCKET_CAPTURE_RADIUS = 27.5;
export const POCKET_OFFSET = 22.5;

export const POCKETS: Pocket[] = [
  { id: 0, x: PLAY_MIN + POCKET_OFFSET, y: PLAY_MIN + POCKET_OFFSET, label: 'TL' },
  { id: 1, x: PLAY_MAX - POCKET_OFFSET, y: PLAY_MIN + POCKET_OFFSET, label: 'TR' },
  { id: 2, x: PLAY_MIN + POCKET_OFFSET, y: PLAY_MAX - POCKET_OFFSET, label: 'BL' },
  { id: 3, x: PLAY_MAX - POCKET_OFFSET, y: PLAY_MAX - POCKET_OFFSET, label: 'BR' },
];

// Official-proportion baselines
export const BASELINE_INSET = 104;
export const BASELINE_END_MARGIN = 124;
export const BASELINE_MIN_X = PLAY_MIN + BASELINE_END_MARGIN; // 176
export const BASELINE_MAX_X = PLAY_MAX - BASELINE_END_MARGIN; // 624
export const BASELINE_Y_WHITE = PLAY_MAX - BASELINE_INSET; // 644 (bottom player)
export const BASELINE_Y_BLACK = PLAY_MIN + BASELINE_INSET; // 156 (top player)

// Physics tuning (world units / second)
export const MAX_SHOT_SPEED = 1480;
export const MIN_SHOT_SPEED = 240;
export const FRICTION_EXP = 1.48; // viscous drag
export const FRICTION_LINEAR = 138; // sliding boric-powder friction so discs stop crisply
export const STOP_SPEED_SQ = 18 * 18;
export const PHYSICS_SUBSTEPS = 6;
export const FIXED_DT = 1 / 60;

// Maximum drag pull distance in board coordinates for full power
export const MAX_PULL_DISTANCE = 185;
export const MIN_PULL_DISTANCE = 14;

export const DEFAULT_SETTINGS: AimAssistSettings = {
  laserMode: 'pro',
  ghostBall: true,
  pocketLock: true,
  showAllLines: true,
  aimSnap: true,
  autoLockOnTurn: false,
  autoPlaySpeed: 'normal',
  magnetAssist: false,
  magnetStrength: 55,
  showPowerNumbers: true,
};

export const COLORS = {
  boardBaseLight: '#F0D9AD',
  boardBaseMid: '#E6C68E',
  boardBaseDark: '#D7B072',
  frameOuter: '#2A140A',
  frameMid: '#4A2614',
  frameInner: '#34190C',
  inkDark: '#231712',
  inkRed: '#B92E28',
  pocketVoid: '#0E0A08',
  whiteCoinTop: '#F8F3E6',
  whiteCoinRim: '#D8C9AB',
  blackCoinTop: '#241F1E',
  blackCoinRim: '#48403E',
  queenTop: '#C9323B',
  queenRim: '#8E1D24',
  strikerBase: '#F2E7CC',
  strikerRing: '#B92E28',
  laserPrimary: '#0E7C6B',
  laserAccent: '#13B59B',
  coinGuide: '#D97706',
  pocketLock: '#E2B15F',
  deflectGuide: '#64748B',
};

export const STORAGE_KEY = 'carrom_aim_master_v1';
