import {
  BASELINE_MAX_X,
  BASELINE_MIN_X,
  BASELINE_Y_BLACK,
  BASELINE_Y_WHITE,
  FRICTION_EXP,
  FRICTION_LINEAR,
  MAX_SHOT_SPEED,
  MIN_SHOT_SPEED,
  PHYSICS_SUBSTEPS,
  PLAY_MAX,
  PLAY_MIN,
  POCKET_CAPTURE_RADIUS,
  POCKETS,
  RESTITUTION_DISC,
  RESTITUTION_WALL,
  STOP_SPEED_SQ,
  STRIKER_RADIUS,
} from './constants';
import type { CoinKind, Disc, PlayerSide, SoundEvents } from './types';

export function cloneDiscs(discs: Disc[]): Disc[] {
  return discs.map((d) => ({
    ...d,
    pocketTarget: d.pocketTarget ? { ...d.pocketTarget } : undefined,
  }));
}

export function getBaselineY(side: PlayerSide): number {
  return side === 'white' ? BASELINE_Y_WHITE : BASELINE_Y_BLACK;
}

export function isStrikerPositionValid(discs: Disc[], x: number, y: number): boolean {
  if (x < BASELINE_MIN_X - 0.5 || x > BASELINE_MAX_X + 0.5) return false;
  for (const d of discs) {
    if (d.pocketed || d.kind === 'striker') continue;
    const dx = d.x - x;
    const dy = d.y - y;
    const minDist = d.radius + STRIKER_RADIUS + 1.5;
    if (dx * dx + dy * dy < minDist * minDist) return false;
  }
  return true;
}

export function findNearestValidStrikerX(discs: Disc[], targetX: number, y: number): number {
  const clamped = Math.max(BASELINE_MIN_X, Math.min(BASELINE_MAX_X, targetX));
  if (isStrikerPositionValid(discs, clamped, y)) return clamped;

  for (let offset = 2; offset <= BASELINE_MAX_X - BASELINE_MIN_X; offset += 2) {
    const right = clamped + offset;
    if (right <= BASELINE_MAX_X && isStrikerPositionValid(discs, right, y)) return right;
    const left = clamped - offset;
    if (left >= BASELINE_MIN_X && isStrikerPositionValid(discs, left, y)) return left;
  }
  return clamped;
}

export function speedFromPower(power: number): number {
  const p = Math.max(0, Math.min(1, power));
  // Gentle ease-in curve gives crisp precision on soft shots while still packing break power
  const curved = Math.pow(p, 1.18);
  return MIN_SHOT_SPEED + (MAX_SHOT_SPEED - MIN_SHOT_SPEED) * curved;
}

export function powerFromSpeed(speed: number): number {
  const clamped = Math.max(MIN_SHOT_SPEED, Math.min(MAX_SHOT_SPEED, speed));
  const norm = (clamped - MIN_SHOT_SPEED) / (MAX_SHOT_SPEED - MIN_SHOT_SPEED);
  return Math.max(0.08, Math.min(1, Math.pow(norm, 1 / 1.18)));
}

export interface StepResult {
  anyMoving: boolean;
  pocketedThisStep: CoinKind[];
  pocketedDiscIds: string[];
  sounds: SoundEvents;
}

/**
 * Advances all discs by `dt` seconds using sub-stepped elastic disc physics,
 * cushion bounces, powder friction, and optional magnet pocket assist.
 */
export function stepPhysics(
  discs: Disc[],
  dt: number,
  magnetAssist: boolean,
  magnetStrength: number,
  onPocketParticle?: (x: number, y: number, kind: CoinKind) => void,
  onImpactSpark?: (x: number, y: number, intensity: number) => void
): StepResult {
  const subDt = dt / PHYSICS_SUBSTEPS;
  const sounds: SoundEvents = {};
  const pocketedThisStep: CoinKind[] = [];
  const pocketedDiscIds: string[] = [];

  const magnetRadiusBonus = magnetAssist ? (magnetStrength / 100) * 26 : 0;
  const magnetPull = magnetAssist ? 320 + (magnetStrength / 100) * 760 : 0;

  for (let s = 0; s < PHYSICS_SUBSTEPS; s++) {
    // 1. Move active discs & apply wall bounces / pocket checks
    for (const d of discs) {
      if (d.pocketed) {
        d.pocketProgress = Math.min(1, d.pocketProgress + subDt * 5.2);
        if (d.pocketTarget) {
          d.x += (d.pocketTarget.x - d.x) * Math.min(1, subDt * 18);
          d.y += (d.pocketTarget.y - d.y) * Math.min(1, subDt * 18);
        }
        continue;
      }

      // Optional magnet assist bends coins gently toward nearby corner pockets
      if (magnetAssist && d.kind !== 'striker') {
        const speed = Math.hypot(d.vx, d.vy);
        if (speed > 25) {
          const influenceR = POCKET_CAPTURE_RADIUS + 26 + magnetRadiusBonus;
          for (const p of POCKETS) {
            const dx = p.x - d.x;
            const dy = p.y - d.y;
            const dist = Math.hypot(dx, dy);
            if (dist < influenceR && dist > 1) {
              const falloff = 1 - dist / influenceR;
              const pull = magnetPull * falloff * falloff * subDt;
              d.vx += (dx / dist) * pull;
              d.vy += (dy / dist) * pull;
            }
          }
        }
      }

      d.x += d.vx * subDt;
      d.y += d.vy * subDt;

      // Subtle spin illusion proportional to motion
      d.rotation += (d.vx * 0.012 - d.vy * 0.008) * subDt;

      // Pocket capture check
      let dropped = false;
      for (const p of POCKETS) {
        const dx = d.x - p.x;
        const dy = d.y - p.y;
        const captureR =
          d.kind === 'striker'
            ? POCKET_CAPTURE_RADIUS - 1.5
            : POCKET_CAPTURE_RADIUS + (magnetAssist ? (magnetStrength / 100) * 8 : 0);
        if (dx * dx + dy * dy <= captureR * captureR) {
          d.pocketed = true;
          d.pocketProgress = 0.08;
          d.pocketTarget = { x: p.x, y: p.y };
          d.vx = 0;
          d.vy = 0;
          pocketedThisStep.push(d.kind);
          pocketedDiscIds.push(d.id);
          sounds.pocketDrop = d.kind;
          onPocketParticle?.(p.x, p.y, d.kind);
          dropped = true;
          break;
        }
      }
      if (dropped) continue;

      // Wall bounce check (skip tiny corner pocket mouths so discs slide into pockets smoothly)
      const nearCornerX = d.x < PLAY_MIN + 46 || d.x > PLAY_MAX - 46;
      const nearCornerY = d.y < PLAY_MIN + 46 || d.y > PLAY_MAX - 46;

      if (!nearCornerY || d.y >= PLAY_MIN + 24) {
        if (d.x - d.radius < PLAY_MIN) {
          if (!nearCornerY) {
            d.x = PLAY_MIN + d.radius;
            const impact = Math.abs(d.vx) / MAX_SHOT_SPEED;
            d.vx = Math.abs(d.vx) * RESTITUTION_WALL;
            if (impact > 0.05) {
              sounds.wallHit = Math.max(sounds.wallHit ?? 0, Math.min(1, impact * 1.4));
            }
          } else {
            d.x = Math.max(PLAY_MIN + d.radius * 0.45, d.x);
          }
        } else if (d.x + d.radius > PLAY_MAX) {
          if (!nearCornerY) {
            d.x = PLAY_MAX - d.radius;
            const impact = Math.abs(d.vx) / MAX_SHOT_SPEED;
            d.vx = -Math.abs(d.vx) * RESTITUTION_WALL;
            if (impact > 0.05) {
              sounds.wallHit = Math.max(sounds.wallHit ?? 0, Math.min(1, impact * 1.4));
            }
          } else {
            d.x = Math.min(PLAY_MAX - d.radius * 0.45, d.x);
          }
        }
      }

      if (!nearCornerX || d.x >= PLAY_MIN + 24) {
        if (d.y - d.radius < PLAY_MIN) {
          if (!nearCornerX) {
            d.y = PLAY_MIN + d.radius;
            const impact = Math.abs(d.vy) / MAX_SHOT_SPEED;
            d.vy = Math.abs(d.vy) * RESTITUTION_WALL;
            if (impact > 0.05) {
              sounds.wallHit = Math.max(sounds.wallHit ?? 0, Math.min(1, impact * 1.4));
            }
          } else {
            d.y = Math.max(PLAY_MIN + d.radius * 0.45, d.y);
          }
        } else if (d.y + d.radius > PLAY_MAX) {
          if (!nearCornerX) {
            d.y = PLAY_MAX - d.radius;
            const impact = Math.abs(d.vy) / MAX_SHOT_SPEED;
            d.vy = -Math.abs(d.vy) * RESTITUTION_WALL;
            if (impact > 0.05) {
              sounds.wallHit = Math.max(sounds.wallHit ?? 0, Math.min(1, impact * 1.4));
            }
          } else {
            d.y = Math.min(PLAY_MAX - d.radius * 0.45, d.y);
          }
        }
      }
    }

    // 2. Disc-disc elastic collisions
    const n = discs.length;
    for (let i = 0; i < n; i++) {
      const a = discs[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < n; j++) {
        const b = discs[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dy * dy;

        if (distSq >= minDist * minDist || distSq < 0.0001) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const ny = dy / dist;

        // Positional overlap correction weighted by inverse mass
        const invMassA = 1 / a.mass;
        const invMassB = 1 / b.mass;
        const invMassSum = invMassA + invMassB;
        const overlap = minDist - dist;
        const corrX = (overlap / invMassSum) * nx;
        const corrY = (overlap / invMassSum) * ny;
        a.x -= corrX * invMassA;
        a.y -= corrY * invMassA;
        b.x += corrX * invMassB;
        b.y += corrY * invMassB;

        // Relative velocity along normal
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;

        if (velAlongNormal > 0) continue;

        const impulse = (-(1 + RESTITUTION_DISC) * velAlongNormal) / invMassSum;
        const ix = impulse * nx;
        const iy = impulse * ny;

        a.vx -= ix * invMassA;
        a.vy -= iy * invMassA;
        b.vx += ix * invMassB;
        b.vy += iy * invMassB;

        const intensity = Math.min(1, Math.abs(velAlongNormal) / 980);
        if (intensity > 0.06) {
          const hitX = a.x + nx * a.radius;
          const hitY = a.y + ny * a.radius;
          if (a.kind === 'striker' || b.kind === 'striker') {
            sounds.strikerHit = Math.max(sounds.strikerHit ?? 0, intensity);
          } else {
            sounds.coinHit = Math.max(sounds.coinHit ?? 0, intensity);
          }
          if (intensity > 0.35 && s === 0) {
            onImpactSpark?.(hitX, hitY, intensity);
          }
        }
      }
    }

    // 3. Apply powder-board friction (exponential + linear sliding resistance)
    const expDecay = Math.exp(-FRICTION_EXP * subDt);
    for (const d of discs) {
      if (d.pocketed) continue;
      let vx = d.vx * expDecay;
      let vy = d.vy * expDecay;
      const speedSq = vx * vx + vy * vy;

      if (speedSq <= STOP_SPEED_SQ) {
        d.vx = 0;
        d.vy = 0;
        continue;
      }

      const speed = Math.sqrt(speedSq);
      const nextSpeed = Math.max(0, speed - FRICTION_LINEAR * subDt);
      if (nextSpeed < 12) {
        d.vx = 0;
        d.vy = 0;
      } else {
        const scale = nextSpeed / speed;
        d.vx = vx * scale;
        d.vy = vy * scale;
      }
    }
  }

  let anyMoving = false;
  for (const d of discs) {
    if (!d.pocketed && (d.vx !== 0 || d.vy !== 0)) {
      anyMoving = true;
      break;
    }
    if (d.pocketed && d.pocketProgress < 0.99) {
      anyMoving = true;
    }
  }

  return { anyMoving, pocketedThisStep, pocketedDiscIds, sounds };
}
