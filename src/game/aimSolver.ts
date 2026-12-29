import {
  BASELINE_MAX_X,
  BASELINE_MIN_X,
  COIN_MASS,
  COIN_RADIUS,
  FIXED_DT,
  FRICTION_EXP,
  FRICTION_LINEAR,
  PLAY_MAX,
  PLAY_MIN,
  POCKET_CAPTURE_RADIUS,
  POCKETS,
  RESTITUTION_DISC,
  RESTITUTION_WALL,
  STRIKER_MASS,
  STRIKER_RADIUS,
} from './constants';
import {
  cloneDiscs,
  isStrikerPositionValid,
  powerFromSpeed,
  speedFromPower,
  stepPhysics,
} from './physics';
import type {
  AimPrediction,
  Disc,
  GhostImpact,
  LaserMode,
  PlayerSide,
  PocketLockCandidate,
  RaySegment,
  ShotKind,
  ShotSolution,
  Vec2,
} from './types';

interface RayWallHit {
  t: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
}

function raycastWalls(ox: number, oy: number, dx: number, dy: number, radius: number): RayWallHit | null {
  const minX = PLAY_MIN + radius;
  const maxX = PLAY_MAX - radius;
  const minY = PLAY_MIN + radius;
  const maxY = PLAY_MAX - radius;

  let bestT = Infinity;
  let nx = 0;
  let ny = 0;

  if (dx < -1e-6) {
    const t = (minX - ox) / dx;
    if (t > 1e-4 && t < bestT) {
      bestT = t;
      nx = 1;
      ny = 0;
    }
  } else if (dx > 1e-6) {
    const t = (maxX - ox) / dx;
    if (t > 1e-4 && t < bestT) {
      bestT = t;
      nx = -1;
      ny = 0;
    }
  }

  if (dy < -1e-6) {
    const t = (minY - oy) / dy;
    if (t > 1e-4 && t < bestT) {
      bestT = t;
      nx = 0;
      ny = 1;
    }
  } else if (dy > 1e-6) {
    const t = (maxY - oy) / dy;
    if (t > 1e-4 && t < bestT) {
      bestT = t;
      nx = 0;
      ny = -1;
    }
  }

  if (!Number.isFinite(bestT)) return null;
  return {
    t: bestT,
    x: ox + dx * bestT,
    y: oy + dy * bestT,
    nx,
    ny,
  };
}

function raycastPocket(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  radiusBuffer = 0
): { t: number; pocketId: number } | null {
  let bestT = maxDist;
  let hitPocketId: number | null = null;
  const r = POCKET_CAPTURE_RADIUS + radiusBuffer;

  for (const p of POCKETS) {
    const fx = ox - p.x;
    const fy = oy - p.y;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * c;
    if (disc < 0) continue;
    const sqrtD = Math.sqrt(disc);
    const t = (-b - sqrtD) / 2;
    if (t > 2 && t < bestT) {
      bestT = t;
      hitPocketId = p.id;
    }
  }

  if (hitPocketId === null) return null;
  return { t: bestT, pocketId: hitPocketId };
}

function raycastDiscs(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  moverRadius: number,
  discs: Disc[],
  excludeId: string,
  maxDist: number
): { t: number; disc: Disc } | null {
  let bestT = maxDist;
  let bestDisc: Disc | null = null;

  for (const d of discs) {
    if (d.pocketed || d.id === excludeId || d.kind === 'striker') continue;
    const sumR = moverRadius + d.radius;
    const fx = ox - d.x;
    const fy = oy - d.y;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - sumR * sumR;
    if (c < 0) {
      // Already overlapping right at start
      continue;
    }
    const discriminant = b * b - 4 * c;
    if (discriminant < 0) continue;
    const t = (-b - Math.sqrt(discriminant)) / 2;
    if (t > 0.5 && t < bestT) {
      bestT = t;
      bestDisc = d;
    }
  }

  if (!bestDisc) return null;
  return { t: bestT, disc: bestDisc };
}

/**
 * Trace a coin or striker path through walls up to `maxBounces`, stopping when it enters a pocket or exceeds `maxLength`.
 */
function traceBallPath(
  ox: number,
  oy: number,
  dirX: number,
  dirY: number,
  radius: number,
  maxBounces: number,
  maxLength: number,
  discs: Disc[],
  ignoreId: string,
  checkPocketBuffer = 2
): { segments: RaySegment[]; hitPocketId: number | null } {
  const segments: RaySegment[] = [];
  let cx = ox;
  let cy = oy;
  let dx = dirX;
  let dy = dirY;
  let remaining = maxLength;
  let hitPocketId: number | null = null;

  for (let b = 0; b <= maxBounces && remaining > 5; b++) {
    const wall = raycastWalls(cx, cy, dx, dy, radius);
    const limitDist = wall ? Math.min(wall.t, remaining) : remaining;

    const pocketHit = raycastPocket(cx, cy, dx, dy, limitDist + 14, checkPocketBuffer);
    const coinHit = raycastDiscs(cx, cy, dx, dy, radius, discs, ignoreId, limitDist);

    // Check pocket first if closer
    if (pocketHit && (!coinHit || pocketHit.t < coinHit.t)) {
      segments.push({
        x1: cx,
        y1: cy,
        x2: POCKETS[pocketHit.pocketId].x,
        y2: POCKETS[pocketHit.pocketId].y,
        bounced: b > 0,
      });
      hitPocketId = pocketHit.pocketId;
      break;
    }

    if (coinHit) {
      segments.push({
        x1: cx,
        y1: cy,
        x2: cx + dx * coinHit.t,
        y2: cy + dy * coinHit.t,
        bounced: b > 0,
      });
      break;
    }

    if (wall && wall.t <= remaining) {
      segments.push({
        x1: cx,
        y1: cy,
        x2: wall.x,
        y2: wall.y,
        bounced: b > 0,
      });
      remaining -= wall.t;
      cx = wall.x + wall.nx * 0.6;
      cy = wall.y + wall.ny * 0.6;
      const dot = dx * wall.nx + dy * wall.ny;
      dx = dx - 2 * dot * wall.nx;
      dy = dy - 2 * dot * wall.ny;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
    } else {
      segments.push({
        x1: cx,
        y1: cy,
        x2: cx + dx * remaining,
        y2: cy + dy * remaining,
        bounced: b > 0,
      });
      break;
    }
  }

  return { segments, hitPocketId };
}

/**
 * Full real-time prediction from the striker position along `angle`.
 * Matches the real engine's disc radii, wall bounds, and elastic deflection math.
 */
export function predictAim(
  discs: Disc[],
  striker: Disc,
  angle: number,
  laserMode: LaserMode,
  showGhost: boolean,
  magnetBuffer = 0
): AimPrediction {
  const maxBounces = laserMode === 'pro' ? 4 : laserMode === 'bank' ? 2 : laserMode === 'short' ? 1 : 0;
  const maxTotalLen =
    laserMode === 'pro' ? 1950 : laserMode === 'bank' ? 1180 : laserMode === 'short' ? 380 : 120;

  let ox = striker.x;
  let oy = striker.y;
  let dx = Math.cos(angle);
  let dy = Math.sin(angle);
  let remaining = maxTotalLen;

  const strikerSegments: RaySegment[] = [];
  let impact: GhostImpact | null = null;

  for (let b = 0; b <= maxBounces && remaining > 4; b++) {
    const wall = raycastWalls(ox, oy, dx, dy, STRIKER_RADIUS);
    const limitDist = wall ? Math.min(wall.t, remaining) : remaining;
    const pocketHit = raycastPocket(ox, oy, dx, dy, limitDist + 10, -2);
    const discHit = raycastDiscs(ox, oy, dx, dy, STRIKER_RADIUS, discs, striker.id, limitDist);

    if (discHit && (!pocketHit || discHit.t < pocketHit.t)) {
      const gx = ox + dx * discHit.t;
      const gy = oy + dy * discHit.t;
      strikerSegments.push({
        x1: ox,
        y1: oy,
        x2: gx,
        y2: gy,
        bounced: b > 0,
      });

      if (showGhost) {
        const hitCoin = discHit.disc;
        const cnx = hitCoin.x - gx;
        const cny = hitCoin.y - gy;
        const clen = Math.hypot(cnx, cny) || 1;
        const nx = cnx / clen;
        const ny = cny / clen;

        // Cut angle between incoming striker direction and collision normal
        const cosCut = Math.max(-1, Math.min(1, dx * nx + dy * ny));
        const cutAngleDeg = (Math.acos(cosCut) * 180) / Math.PI;

        // Predict target coin path with up to 2 wall bounces in pro mode
        const coinTrace = traceBallPath(
          hitCoin.x,
          hitCoin.y,
          nx,
          ny,
          COIN_RADIUS,
          laserMode === 'pro' ? 2 : laserMode === 'bank' ? 1 : 0,
          laserMode === 'pro' ? 880 : laserMode === 'bank' ? 540 : 280,
          discs,
          hitCoin.id,
          2 + magnetBuffer
        );

        // Predict striker post-impact velocity vector using exact elastic impulse formula
        const invM1 = 1 / STRIKER_MASS;
        const invM2 = 1 / COIN_MASS;
        const velAlongN = -dx * nx - dy * ny; // relative v_coin - v_striker along n
        const j = (-(1 + RESTITUTION_DISC) * velAlongN) / (invM1 + invM2);
        const svx = dx - j * invM1 * nx;
        const svy = dy - j * invM1 * ny;
        const sLen = Math.hypot(svx, svy) || 1;

        const deflectTrace = traceBallPath(
          gx,
          gy,
          svx / sLen,
          svy / sLen,
          STRIKER_RADIUS,
          laserMode === 'pro' ? 1 : 0,
          laserMode === 'pro' ? 340 : laserMode === 'bank' ? 230 : 120,
          discs,
          hitCoin.id,
          -1
        );

        impact = {
          ghostPos: { x: gx, y: gy },
          hitCoin,
          coinSegments: coinTrace.segments,
          strikerDeflectSegments: deflectTrace.segments,
          coinHitsPocket: coinTrace.hitPocketId,
          strikerScratchRisk: deflectTrace.hitPocketId !== null,
          cutAngleDeg,
        };
      }
      break;
    }

    if (pocketHit) {
      strikerSegments.push({
        x1: ox,
        y1: oy,
        x2: POCKETS[pocketHit.pocketId].x,
        y2: POCKETS[pocketHit.pocketId].y,
        bounced: b > 0,
      });
      break;
    }

    if (wall && wall.t <= remaining) {
      strikerSegments.push({
        x1: ox,
        y1: oy,
        x2: wall.x,
        y2: wall.y,
        bounced: b > 0,
      });
      remaining -= wall.t;
      ox = wall.x + wall.nx * 0.6;
      oy = wall.y + wall.ny * 0.6;
      const dot = dx * wall.nx + dy * wall.ny;
      dx = dx - 2 * dot * wall.nx;
      dy = dy - 2 * dot * wall.ny;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
    } else {
      strikerSegments.push({
        x1: ox,
        y1: oy,
        x2: ox + dx * remaining,
        y2: oy + dy * remaining,
        bounced: b > 0,
      });
      break;
    }
  }

  return { strikerSegments, impact };
}

/**
 * Check if a straight line segment between A and B is unobstructed by any other coin.
 */
function hasClearCorridor(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  moverRadius: number,
  discs: Disc[],
  ignoreIds: string[]
): boolean {
  const vx = bx - ax;
  const vy = by - ay;
  const len = Math.hypot(vx, vy);
  if (len < 1) return true;
  const dx = vx / len;
  const dy = vy / len;

  for (const d of discs) {
    if (d.pocketed || d.kind === 'striker' || ignoreIds.includes(d.id)) continue;
    const fx = ax - d.x;
    const fy = ay - d.y;
    const proj = -(fx * dx + fy * dy);
    if (proj <= 0 || proj >= len - 2) continue;
    const closestX = ax + dx * proj;
    const closestY = ay + dy * proj;
    const distSq = (closestX - d.x) ** 2 + (closestY - d.y) ** 2;
    const clearR = moverRadius + d.radius + 1.5;
    if (distSq < clearR * clearR) return false;
  }
  return true;
}

/**
 * Exact stopping distance under `dv/dt = -FRICTION_EXP * v - FRICTION_LINEAR`.
 */
function stoppingDistance(speed: number): number {
  const k = FRICTION_EXP;
  const c = FRICTION_LINEAR;
  if (speed <= 0) return 0;
  return speed / k - (c / (k * k)) * Math.log(1 + (k * speed) / c);
}

/**
 * Invert `stoppingDistance(speed) = dist` via fast binary search.
 */
function speedForDistance(dist: number): number {
  let lo = 0;
  let hi = 2400;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) * 0.5;
    if (stoppingDistance(mid) < dist) lo = mid;
    else hi = mid;
  }
  return hi;
}

/**
 * Estimate required initial striker speed so the target coin cleanly covers `coinDist`
 * after the striker travels `strikerDist` under the exact board friction ODE.
 */
function estimateRequiredSpeed(strikerDist: number, coinDist: number, cosCut: number): number {
  // Coin needs enough exit speed to roll through the pocket well cleanly
  const coinExitSpeed = speedForDistance(coinDist + 115);
  // Elastic transfer from striker (2.35) to coin (1.0) along normal
  const transfer = ((1 + RESTITUTION_DISC) * STRIKER_MASS) / (STRIKER_MASS + COIN_MASS);
  const safeCos = Math.max(0.32, cosCut);
  const impactStrikerSpeed = coinExitSpeed / (transfer * safeCos);

  // Invert friction forward over `strikerDist` so striker still carries `impactStrikerSpeed` on contact:
  // distance from start to impact = stoppingDistance(v0) - stoppingDistance(vImpact)
  const totalStopDist = stoppingDistance(impactStrikerSpeed) + strikerDist;
  const requiredStart = speedForDistance(totalStopDist);
  return Math.max(420, Math.min(1460, requiredStart));
}

function getEligibleCoins(
  discs: Disc[],
  player: PlayerSide,
  allowAny: boolean,
  preferQueen: boolean
): Disc[] {
  const active = discs.filter((d) => !d.pocketed && d.kind !== 'striker');
  if (allowAny) return active;

  const queen = active.find((d) => d.kind === 'queen');
  const own = active.filter((d) => d.kind === player);

  if (preferQueen && queen) {
    return [queen, ...own];
  }
  if (own.length > 0) {
    return queen ? [...own, queen] : own;
  }
  return queen ? [queen] : active;
}

/**
 * Compute mirror reflection of a pocket across each of the 4 cushions for 1-rail bank shots.
 */
function getReflectedBankTargets(coin: Disc, pocket: Vec2): Array<{ mirrorPocket: Vec2; wallPoint: Vec2 }> {
  const minX = PLAY_MIN + COIN_RADIUS;
  const maxX = PLAY_MAX - COIN_RADIUS;
  const minY = PLAY_MIN + COIN_RADIUS;
  const maxY = PLAY_MAX - COIN_RADIUS;

  const mirrors: Vec2[] = [
    { x: 2 * minX - pocket.x, y: pocket.y }, // left wall
    { x: 2 * maxX - pocket.x, y: pocket.y }, // right wall
    { x: pocket.x, y: 2 * minY - pocket.y }, // top wall
    { x: pocket.x, y: 2 * maxY - pocket.y }, // bottom wall
  ];

  const results: Array<{ mirrorPocket: Vec2; wallPoint: Vec2 }> = [];
  for (let i = 0; i < mirrors.length; i++) {
    const m = mirrors[i];
    const dx = m.x - coin.x;
    const dy = m.y - coin.y;
    let t = -1;
    if (i === 0 && Math.abs(dx) > 1e-4) t = (minX - coin.x) / dx;
    if (i === 1 && Math.abs(dx) > 1e-4) t = (maxX - coin.x) / dx;
    if (i === 2 && Math.abs(dy) > 1e-4) t = (minY - coin.y) / dy;
    if (i === 3 && Math.abs(dy) > 1e-4) t = (maxY - coin.y) / dy;
    if (t > 0.08 && t < 0.92) {
      const wx = coin.x + dx * t;
      const wy = coin.y + dy * t;
      if (wx >= minX - 1 && wx <= maxX + 1 && wy >= minY - 1 && wy <= maxY + 1) {
        results.push({ mirrorPocket: m, wallPoint: { x: wx, y: wy } });
      }
    }
  }
  return results;
}

/**
 * Compute mirror reflection of a target ghost ball across each of the 4 cushions
 * so the striker can bounce once off a cushion and strike the coin toward a pocket.
 */
function getReflectedKickTargets(
  strikerX: number,
  strikerY: number,
  gx: number,
  gy: number
): Array<{ mirrorGhost: Vec2; wallPoint: Vec2; incomingNx: number; incomingNy: number; kickDist: number }> {
  const minX = PLAY_MIN + STRIKER_RADIUS;
  const maxX = PLAY_MAX - STRIKER_RADIUS;
  const minY = PLAY_MIN + STRIKER_RADIUS;
  const maxY = PLAY_MAX - STRIKER_RADIUS;

  const mirrors: Vec2[] = [
    { x: 2 * minX - gx, y: gy }, // left wall
    { x: 2 * maxX - gx, y: gy }, // right wall
    { x: gx, y: 2 * minY - gy }, // top wall
    { x: gx, y: 2 * maxY - gy }, // bottom wall
  ];

  const results: Array<{
    mirrorGhost: Vec2;
    wallPoint: Vec2;
    incomingNx: number;
    incomingNy: number;
    kickDist: number;
  }> = [];

  for (let i = 0; i < mirrors.length; i++) {
    const m = mirrors[i];
    const dx = m.x - strikerX;
    const dy = m.y - strikerY;
    let t = -1;
    if (i === 0 && Math.abs(dx) > 1e-4) t = (minX - strikerX) / dx;
    if (i === 1 && Math.abs(dx) > 1e-4) t = (maxX - strikerX) / dx;
    if (i === 2 && Math.abs(dy) > 1e-4) t = (minY - strikerY) / dy;
    if (i === 3 && Math.abs(dy) > 1e-4) t = (maxY - strikerY) / dy;
    if (t <= 0.1 || t >= 0.9) continue;

    const wx = strikerX + dx * t;
    const wy = strikerY + dy * t;
    // Stay away from pocket mouths on kick bounces
    if (wx < minX + 26 && wy < minY + 26) continue;
    if (wx > maxX - 26 && wy < minY + 26) continue;
    if (wx < minX + 26 && wy > maxY - 26) continue;
    if (wx > maxX - 26 && wy > maxY - 26) continue;
    if (wx < minX - 1 || wx > maxX + 1 || wy < minY - 1 || wy > maxY + 1) continue;

    const seg2x = gx - wx;
    const seg2y = gy - wy;
    const seg2Len = Math.hypot(seg2x, seg2y);
    if (seg2Len < 16) continue;
    const seg1Len = Math.hypot(wx - strikerX, wy - strikerY);
    if (seg1Len < 16) continue;

    results.push({
      mirrorGhost: m,
      wallPoint: { x: wx, y: wy },
      incomingNx: seg2x / seg2Len,
      incomingNy: seg2y / seg2Len,
      kickDist: seg1Len + seg2Len,
    });
  }

  return results;
}

/**
 * Headless fast physics simulation using the board's exact stepPhysics function.
 * Used to verify and calibrate auto-aim shot candidates so Auto-Play pockets cleanly.
 */
export function simulateShotOutcome(
  discs: Disc[],
  player: PlayerSide,
  baselineY: number,
  strikerX: number,
  angle: number,
  power: number,
  magnetAssist = false,
  magnetStrength = 55
): {
  pocketedKinds: string[];
  pocketedIds: string[];
  strikerFouled: boolean;
  ownPocketed: number;
  queenPocketed: boolean;
  oppPocketed: number;
} {
  const simDiscs = cloneDiscs(discs);
  let striker = simDiscs.find((d) => d.kind === 'striker');
  if (!striker) {
    striker = {
      id: 'striker',
      kind: 'striker',
      x: strikerX,
      y: baselineY,
      vx: 0,
      vy: 0,
      radius: STRIKER_RADIUS,
      mass: STRIKER_MASS,
      pocketed: false,
      pocketProgress: 0,
      rotation: 0,
    };
    simDiscs.push(striker);
  } else {
    striker.x = strikerX;
    striker.y = baselineY;
    striker.pocketed = false;
    striker.pocketProgress = 0;
    striker.pocketTarget = undefined;
  }

  const speed = speedFromPower(power);
  striker.vx = Math.cos(angle) * speed;
  striker.vy = Math.sin(angle) * speed;

  const pocketedKinds: string[] = [];
  const pocketedIds: string[] = [];
  const oppSide: PlayerSide = player === 'white' ? 'black' : 'white';

  // Cap at ~3.5 seconds of simulated time (210 frames)
  for (let frame = 0; frame < 210; frame++) {
    const res = stepPhysics(simDiscs, FIXED_DT, magnetAssist, magnetStrength);
    if (res.pocketedThisStep.length > 0) {
      pocketedKinds.push(...res.pocketedThisStep);
      pocketedIds.push(...res.pocketedDiscIds);
    }
    if (!res.anyMoving) break;
  }

  const strikerFouled = pocketedKinds.includes('striker');
  const queenPocketed = pocketedKinds.includes('queen');
  const ownPocketed = pocketedKinds.filter((k) => k === player).length;
  const oppPocketed = pocketedKinds.filter((k) => k === oppSide).length;

  return {
    pocketedKinds,
    pocketedIds,
    strikerFouled,
    ownPocketed,
    queenPocketed,
    oppPocketed,
  };
}

/**
 * Scan from the *current* striker position to highlight all coins that can be pocketed directly or with a crisp cut.
 */
export function scanPocketLocks(
  discs: Disc[],
  striker: Disc,
  player: PlayerSide,
  allowAny: boolean
): PocketLockCandidate[] {
  const coins = getEligibleCoins(discs, player, allowAny, true);
  const candidates: PocketLockCandidate[] = [];

  for (const coin of coins) {
    let bestForCoin: PocketLockCandidate | null = null;
    for (const pocket of POCKETS) {
      const pdx = pocket.x - coin.x;
      const pdy = pocket.y - coin.y;
      const pDist = Math.hypot(pdx, pdy);
      if (pDist < 1) continue;
      const pnx = pdx / pDist;
      const pny = pdy / pDist;

      const gx = coin.x - pnx * (STRIKER_RADIUS + COIN_RADIUS);
      const gy = coin.y - pny * (STRIKER_RADIUS + COIN_RADIUS);
      if (gx < PLAY_MIN + STRIKER_RADIUS || gx > PLAY_MAX - STRIKER_RADIUS) continue;
      if (gy < PLAY_MIN + STRIKER_RADIUS || gy > PLAY_MAX - STRIKER_RADIUS) continue;

      const sdx = gx - striker.x;
      const sdy = gy - striker.y;
      const sDist = Math.hypot(sdx, sdy);
      if (sDist < 12) continue;
      const snx = sdx / sDist;
      const sny = sdy / sDist;

      const cosCut = snx * pnx + sny * pny;
      if (cosCut < 0.34) continue; // > ~70° cut is too thin

      if (!hasClearCorridor(striker.x, striker.y, gx, gy, STRIKER_RADIUS, discs, [coin.id])) continue;
      if (!hasClearCorridor(coin.x, coin.y, pocket.x, pocket.y, COIN_RADIUS, discs, [coin.id])) continue;

      const score = cosCut * 100 - sDist * 0.04 - pDist * 0.05;
      if (!bestForCoin || score > bestForCoin.score) {
        bestForCoin = {
          coinId: coin.id,
          pocketId: pocket.id,
          isBank: false,
          ghostPos: { x: gx, y: gy },
          score,
        };
      }
    }
    if (bestForCoin) candidates.push(bestForCoin);
  }

  return candidates.sort((a, b) => b.score - a.score);
}

export interface SolveOptions {
  allowAny?: boolean;
  preferQueen?: boolean;
  jitter?: number;
  currentStrikerX?: number;
  maxResults?: number;
  verifyWithPhysics?: boolean;
  magnetAssist?: boolean;
  magnetStrength?: number;
  includeKicks?: boolean;
}

function isOpeningCluster(discs: Disc[]): boolean {
  const activeCoins = discs.filter((d) => !d.pocketed && d.kind !== 'striker');
  if (activeCoins.length < 15) return false;
  const inCenter = activeCoins.filter((d) => Math.hypot(d.x - 400, d.y - 400) < 92).length;
  return inCenter >= 12;
}

/**
 * Multi-candidate Auto-Aim Solver: searches baseline striker positions, eligible coins,
 * direct cuts, 1-rail coin banks, and 1-rail striker kicks.
 * Optionally runs a fast headless physics verification pass on top candidates for pinpoint accuracy.
 */
export function solveTopShots(
  discs: Disc[],
  player: PlayerSide,
  baselineY: number,
  options: SolveOptions = {}
): ShotSolution[] {
  const {
    allowAny = false,
    preferQueen = true,
    jitter = 0,
    currentStrikerX,
    maxResults = 3,
    verifyWithPhysics = true,
    magnetAssist = false,
    magnetStrength = 55,
    includeKicks = true,
  } = options;

  const coins = getEligibleCoins(discs, player, allowAny, preferQueen);
  if (coins.length === 0) return [];

  type ScoredSolution = ShotSolution & { score: number };
  const pool: ScoredSolution[] = [];
  const bestByCoinPocket = new Map<string, ScoredSolution>();

  const recordCandidate = (sol: ScoredSolution) => {
    const key = `${sol.coinId}:${sol.pocketId}:${sol.isBank ? 'b' : sol.isKick ? 'k' : 'd'}`;
    const existing = bestByCoinPocket.get(key);
    if (!existing || sol.score > existing.score) {
      bestByCoinPocket.set(key, sol);
    }
  };

  const evalCandidate = (
    strikerX: number,
    coin: Disc,
    pocketId: number,
    gx: number,
    gy: number,
    pnx: number,
    pny: number,
    coinDist: number,
    isBank: boolean,
    bankPoint?: Vec2,
    isKick = false,
    kickPoint?: Vec2,
    overrideAngle?: number,
    overrideDist?: number
  ) => {
    if (!isStrikerPositionValid(discs, strikerX, baselineY)) return;
    const sdx = gx - strikerX;
    const sdy = gy - baselineY;
    const sDist = overrideDist ?? Math.hypot(sdx, sdy);
    if (sDist < 18) return;

    let snx = sdx / (Math.hypot(sdx, sdy) || 1);
    let sny = sdy / (Math.hypot(sdx, sdy) || 1);
    if (isKick && kickPoint) {
      const kx = gx - kickPoint.x;
      const ky = gy - kickPoint.y;
      const kLen = Math.hypot(kx, ky) || 1;
      snx = kx / kLen;
      sny = ky / kLen;
    }

    const cosCut = snx * pnx + sny * pny;
    const minCos = isKick ? 0.5 : isBank ? 0.42 : 0.34;
    if (cosCut < minCos) return;

    if (!isKick) {
      if (!hasClearCorridor(strikerX, baselineY, gx, gy, STRIKER_RADIUS, discs, [coin.id])) return;
    }

    const angle = overrideAngle ?? Math.atan2(sdy, sdx);
    const speed = estimateRequiredSpeed(isKick ? sDist * 1.18 : sDist, coinDist, cosCut);
    const power = powerFromSpeed(speed);

    const cutAngleDeg = (Math.acos(Math.min(1, cosCut)) * 180) / Math.PI;
    const queenBonus = coin.kind === 'queen' && preferQueen ? 28 : 0;
    const bankPenalty = isBank ? 24 : 0;
    const kickPenalty = isKick ? 34 : 0;
    const moveBonus = currentStrikerX !== undefined ? -Math.abs(strikerX - currentStrikerX) * 0.01 : 0;

    // Scratch avoidance
    const invM1 = 1 / STRIKER_MASS;
    const invM2 = 1 / COIN_MASS;
    const velAlongN = -snx * pnx - sny * pny;
    const j = (-(1 + RESTITUTION_DISC) * velAlongN) / (invM1 + invM2);
    const svx = snx - j * invM1 * pnx;
    const svy = sny - j * invM1 * pny;
    const sLen = Math.hypot(svx, svy) || 1;
    const deflectPocket = raycastPocket(gx, gy, svx / sLen, svy / sLen, 260, 4);
    const scratchPenalty = deflectPocket ? 72 : 0;

    const score =
      cosCut * 120 -
      coinDist * 0.072 -
      sDist * 0.03 +
      queenBonus -
      bankPenalty -
      kickPenalty -
      scratchPenalty +
      moveBonus;

    const confidence = Math.max(
      18,
      Math.min(
        99,
        Math.round(
          cosCut * 88 +
            (isKick ? -22 : isBank ? -14 : 12) -
            coinDist * 0.022 +
            (scratchPenalty ? -32 : 0)
        )
      )
    );

    const shotKind: ShotKind = isKick
      ? 'kick'
      : isBank
        ? 'bank'
        : coin.kind === 'queen'
          ? 'queen'
          : 'direct';

    recordCandidate({
      score,
      strikerX,
      angle,
      power,
      coinId: coin.id,
      pocketId,
      isBank,
      isKick,
      shotKind,
      cutAngleDeg,
      confidence,
      ghostPos: { x: gx, y: gy },
      bankPoint,
      kickPoint,
    });
  };

  for (const coin of coins) {
    for (const pocket of POCKETS) {
      // 1. Direct cut / straight-in shot
      const pdx = pocket.x - coin.x;
      const pdy = pocket.y - coin.y;
      const pDist = Math.hypot(pdx, pdy);
      if (pDist > 1 && hasClearCorridor(coin.x, coin.y, pocket.x, pocket.y, COIN_RADIUS, discs, [coin.id])) {
        const pnx = pdx / pDist;
        const pny = pdy / pDist;
        const gx = coin.x - pnx * (STRIKER_RADIUS + COIN_RADIUS);
        const gy = coin.y - pny * (STRIKER_RADIUS + COIN_RADIUS);

        if (
          gx >= PLAY_MIN + STRIKER_RADIUS &&
          gx <= PLAY_MAX - STRIKER_RADIUS &&
          gy >= PLAY_MIN + STRIKER_RADIUS &&
          gy <= PLAY_MAX - STRIKER_RADIUS
        ) {
          let foundDirect = false;
          if (Math.abs(pny) > 0.12) {
            const tLine = (baselineY - gy) / pny;
            if (tLine < -10) {
              const idealX = gx + pnx * tLine;
              if (idealX >= BASELINE_MIN_X && idealX <= BASELINE_MAX_X) {
                evalCandidate(idealX, coin, pocket.id, gx, gy, pnx, pny, pDist, false);
                foundDirect = true;
              }
            }
          }
          for (let sx = BASELINE_MIN_X; sx <= BASELINE_MAX_X; sx += 18) {
            evalCandidate(sx, coin, pocket.id, gx, gy, pnx, pny, pDist, false);
          }

          // 3. 1-rail striker kick shots (great when a guard blocks the direct corridor)
          if (includeKicks && (!foundDirect || bestByCoinPocket.size < 4)) {
            for (let sx = BASELINE_MIN_X; sx <= BASELINE_MAX_X; sx += 44) {
              if (!isStrikerPositionValid(discs, sx, baselineY)) continue;
              const kicks = getReflectedKickTargets(sx, baselineY, gx, gy);
              for (const k of kicks) {
                if (
                  !hasClearCorridor(sx, baselineY, k.wallPoint.x, k.wallPoint.y, STRIKER_RADIUS, discs, [coin.id]) ||
                  !hasClearCorridor(k.wallPoint.x, k.wallPoint.y, gx, gy, STRIKER_RADIUS, discs, [coin.id])
                ) {
                  continue;
                }
                const kickAngle = Math.atan2(k.wallPoint.y - baselineY, k.wallPoint.x - sx);
                evalCandidate(
                  sx,
                  coin,
                  pocket.id,
                  gx,
                  gy,
                  pnx,
                  pny,
                  pDist,
                  false,
                  undefined,
                  true,
                  k.wallPoint,
                  kickAngle,
                  k.kickDist
                );
              }
            }
          }
        }
      }

      // 2. 1-rail coin bank shots
      const banks = getReflectedBankTargets(coin, pocket);
      for (const bank of banks) {
        const seg1 = Math.hypot(bank.wallPoint.x - coin.x, bank.wallPoint.y - coin.y);
        const seg2 = Math.hypot(pocket.x - bank.wallPoint.x, pocket.y - bank.wallPoint.y);
        if (
          !hasClearCorridor(coin.x, coin.y, bank.wallPoint.x, bank.wallPoint.y, COIN_RADIUS, discs, [coin.id]) ||
          !hasClearCorridor(bank.wallPoint.x, bank.wallPoint.y, pocket.x, pocket.y, COIN_RADIUS, discs, [coin.id])
        ) {
          continue;
        }
        const bdx = bank.wallPoint.x - coin.x;
        const bdy = bank.wallPoint.y - coin.y;
        const bnx = bdx / (seg1 || 1);
        const bny = bdy / (seg1 || 1);
        const gx = coin.x - bnx * (STRIKER_RADIUS + COIN_RADIUS);
        const gy = coin.y - bny * (STRIKER_RADIUS + COIN_RADIUS);
        if (gx < PLAY_MIN + STRIKER_RADIUS || gx > PLAY_MAX - STRIKER_RADIUS) continue;
        if (gy < PLAY_MIN + STRIKER_RADIUS || gy > PLAY_MAX - STRIKER_RADIUS) continue;

        for (let sx = BASELINE_MIN_X; sx <= BASELINE_MAX_X; sx += 26) {
          evalCandidate(sx, coin, pocket.id, gx, gy, bnx, bny, (seg1 + seg2) * 1.15, true, bank.wallPoint);
        }
      }
    }
  }

  pool.push(...bestByCoinPocket.values());
  pool.sort((a, b) => b.score - a.score);

  // Deduplicate keeping top candidates across distinct coins first
  const shortlisted: ScoredSolution[] = [];
  const usedCoins = new Set<string>();
  for (const cand of pool) {
    if (shortlisted.length >= Math.max(maxResults * 3, 9)) break;
    if (!usedCoins.has(cand.coinId)) {
      shortlisted.push(cand);
      usedCoins.add(cand.coinId);
    }
  }
  for (const cand of pool) {
    if (shortlisted.length >= Math.max(maxResults * 3, 10)) break;
    if (!shortlisted.includes(cand)) shortlisted.push(cand);
  }

  // Opening break shot: smash the seam cleanly if tightly clustered and no high-confidence direct cut
  if (isOpeningCluster(discs) && (shortlisted.length === 0 || shortlisted[0].confidence < 72)) {
    const breakX = isStrikerPositionValid(discs, 342, baselineY) ? 342 : 400;
    const seamTarget = { x: 400 + (breakX < 400 ? -18 : 18), y: 400 };
    const breakAngle = Math.atan2(seamTarget.y - baselineY, seamTarget.x - breakX);
    shortlisted.unshift({
      score: 145,
      strikerX: breakX,
      angle: breakAngle,
      power: 0.94,
      coinId: coins[0].id,
      pocketId: 0,
      isBank: false,
      shotKind: 'break',
      cutAngleDeg: 0,
      confidence: 88,
      ghostPos: seamTarget,
    });
  }

  // Fallback chip shot if completely snookered
  if (shortlisted.length === 0) {
    const target = coins[0];
    const sx = Math.max(BASELINE_MIN_X, Math.min(BASELINE_MAX_X, target.x));
    const safeX = isStrikerPositionValid(discs, sx, baselineY)
      ? sx
      : BASELINE_MIN_X + (BASELINE_MAX_X - BASELINE_MIN_X) / 2;
    const angle = Math.atan2(target.y - baselineY, target.x - safeX);
    shortlisted.push({
      score: 1,
      strikerX: safeX,
      angle,
      power: 0.78,
      coinId: target.id,
      pocketId: 0,
      isBank: false,
      shotKind: 'direct',
      cutAngleDeg: 0,
      confidence: 32,
      ghostPos: { x: target.x, y: target.y },
    });
  }

  // Physics verification pass: test top candidates against the real engine & calibrate power
  if (verifyWithPhysics && jitter === 0) {
    const checkCount = Math.min(shortlisted.length, 6);
    for (let i = 0; i < checkCount; i++) {
      const cand = shortlisted[i];
      if (cand.shotKind === 'break') continue;
      const powersToTry = [
        cand.power,
        Math.min(0.99, cand.power + 0.12),
        Math.max(0.36, cand.power - 0.1),
        0.94,
      ];
      let verified = false;
      for (const p of powersToTry) {
        const res = simulateShotOutcome(
          discs,
          player,
          baselineY,
          cand.strikerX,
          cand.angle,
          p,
          magnetAssist,
          magnetStrength
        );
        const targetPocketed = allowAny
          ? res.pocketedIds.includes(cand.coinId) || res.ownPocketed + res.oppPocketed + (res.queenPocketed ? 1 : 0) > 0
          : res.pocketedIds.includes(cand.coinId) || res.ownPocketed > 0 || res.queenPocketed;

        if (targetPocketed && !res.strikerFouled) {
          cand.power = p;
          cand.verifiedPocket = true;
          cand.confidence = Math.min(99, Math.max(cand.confidence, 93 + (res.queenPocketed ? 5 : 0)));
          cand.score += 140 + (res.ownPocketed + (res.queenPocketed ? 2 : 0)) * 20;
          verified = true;
          break;
        } else if (res.strikerFouled && p === cand.power) {
          cand.score -= 80;
          cand.confidence = Math.max(15, cand.confidence - 30);
        }
      }
      if (!verified) {
        cand.verifiedPocket = false;
      }
    }
    shortlisted.sort((a, b) => b.score - a.score);
  }

  // Pick final top results preferring distinct target coins first so cycling targets jumps between coins
  const orderedFinal: ScoredSolution[] = [];
  const finalCoins = new Set<string>();
  for (const cand of shortlisted) {
    if (orderedFinal.length >= maxResults) break;
    if (!finalCoins.has(cand.coinId)) {
      orderedFinal.push(cand);
      finalCoins.add(cand.coinId);
    }
  }
  for (const cand of shortlisted) {
    if (orderedFinal.length >= maxResults) break;
    if (!orderedFinal.includes(cand)) orderedFinal.push(cand);
  }

  const final = orderedFinal.map(({ score: _s, ...sol }) => {
    if (jitter > 0) {
      return {
        ...sol,
        angle: sol.angle + (Math.random() * 2 - 1) * jitter,
        power: Math.max(0.35, Math.min(0.98, sol.power + (Math.random() * 2 - 1) * (jitter * 1.2))),
      };
    }
    return sol;
  });

  return final;
}

/**
 * Convenience wrapper returning the #1 highest-confidence legal shot.
 */
export function solveBestShot(
  discs: Disc[],
  player: PlayerSide,
  baselineY: number,
  options: SolveOptions = {}
): ShotSolution | null {
  const results = solveTopShots(discs, player, baselineY, { ...options, maxResults: 1 });
  return results[0] ?? null;
}

/**
 * Gentle Aim-Snap magnet: if the player's manual aim angle is within `thresholdRad`
 * of a directly pocketable coin's ghost-ball angle from the current striker position,
 * snap cleanly onto that exact pocket angle.
 */
export function snapAngleToBestPocket(
  discs: Disc[],
  striker: Disc,
  rawAngle: number,
  player: PlayerSide,
  allowAny: boolean,
  thresholdRad = (4.2 * Math.PI) / 180
): { angle: number; snappedCoinId: string | null } {
  const locks = scanPocketLocks(discs, striker, player, allowAny);
  let bestDiff = thresholdRad;
  let snappedAngle = rawAngle;
  let snappedCoinId: string | null = null;

  for (const lock of locks) {
    const targetAngle = Math.atan2(lock.ghostPos.y - striker.y, lock.ghostPos.x - striker.x);
    let diff = Math.abs(targetAngle - rawAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < bestDiff) {
      bestDiff = diff;
      snappedAngle = targetAngle;
      snappedCoinId = lock.coinId;
    }
  }

  return { angle: snappedAngle, snappedCoinId };
}
