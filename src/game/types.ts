export type CoinKind = 'white' | 'black' | 'queen' | 'striker';

export type GameMode = 'classic' | 'sandbox' | 'challenge';

export type OpponentMode = 'bot' | 'local2p';

export type PlayerSide = 'white' | 'black';

export type LaserMode = 'off' | 'short' | 'bank' | 'pro';

export type ShotKind = 'direct' | 'queen' | 'bank' | 'kick' | 'break';

export type TurnPhase = 'aiming' | 'moving' | 'bot_thinking' | 'gameover';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Disc {
  id: string;
  kind: CoinKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  pocketed: boolean;
  pocketProgress: number; // 0..1 sink animation
  pocketTarget?: Vec2;
  rotation: number;
}

export interface Pocket {
  id: number;
  x: number;
  y: number;
  label: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface AimAssistSettings {
  laserMode: LaserMode;
  ghostBall: boolean;
  pocketLock: boolean;
  showAllLines: boolean;
  aimSnap: boolean;
  autoLockOnTurn: boolean;
  autoPlaySpeed: 'normal' | 'fast';
  magnetAssist: boolean;
  magnetStrength: number; // 0..100
  showPowerNumbers: boolean;
}

export interface RaySegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  bounced: boolean;
}

export interface GhostImpact {
  ghostPos: Vec2;
  hitCoin: Disc;
  coinSegments: RaySegment[];
  strikerDeflectSegments: RaySegment[];
  coinHitsPocket: number | null; // pocket id
  strikerScratchRisk: boolean;
  cutAngleDeg: number;
}

export interface AimPrediction {
  strikerSegments: RaySegment[];
  impact: GhostImpact | null;
}

export interface PocketLockCandidate {
  coinId: string;
  pocketId: number;
  isBank: boolean;
  ghostPos: Vec2;
  score: number;
}

export interface ShotSolution {
  strikerX: number;
  angle: number; // radians
  power: number; // 0.15..1.0
  coinId: string;
  pocketId: number;
  isBank: boolean;
  isKick?: boolean;
  shotKind: ShotKind;
  verifiedPocket?: boolean;
  cutAngleDeg: number;
  confidence: number; // 0..100
  ghostPos: Vec2;
  bankPoint?: Vec2;
  kickPoint?: Vec2;
}

export interface TurnSnapshot {
  discs: Disc[];
  currentPlayer: PlayerSide;
  whiteScore: number;
  blackScore: number;
  queenState: 'on_board' | 'pending_white' | 'pending_black' | 'covered_white' | 'covered_black';
  strikerX: number;
  shotsTaken: number;
  streak: number;
}

export interface ChallengePreset {
  id: string;
  title: string;
  subtitle: string;
  parShots: number;
  strikerX: number;
  coins: Array<{ kind: 'white' | 'black' | 'queen'; x: number; y: number }>;
  hint: string;
}

export interface SoundEvents {
  coinHit?: number; // 0..1 intensity
  wallHit?: number;
  strikerHit?: number;
  pocketDrop?: CoinKind;
}

export interface PersistedData {
  settings: AimAssistSettings;
  muted: boolean;
  bestStreak: number;
  completedChallenges: string[];
  winsVsBot: number;
}
