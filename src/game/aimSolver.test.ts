import test from 'node:test';
import assert from 'node:assert/strict';
import {
  predictAim,
  simulateShotOutcome,
  snapAngleToBestPocket,
  solveBestShot,
  solveTopShots,
} from './aimSolver';
import { BASELINE_MAX_X, BASELINE_MIN_X, BASELINE_Y_WHITE, COIN_MASS, COIN_RADIUS, POCKETS, STRIKER_MASS, STRIKER_RADIUS } from './constants';
import { createStandardRack, createStriker } from './presets';
import type { Disc } from './types';

function makeCoin(id: string, kind: 'white' | 'black' | 'queen', x: number, y: number): Disc {
  return {
    id,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: COIN_RADIUS,
    mass: COIN_MASS,
    pocketed: false,
    pocketProgress: 0,
    rotation: 0,
  };
}

test('solveBestShot returns a valid power break shot on standard opening rack', () => {
  const rack = createStandardRack();
  const sol = solveBestShot(rack, 'white', BASELINE_Y_WHITE, {
    allowAny: false,
    preferQueen: true,
    verifyWithPhysics: true,
  });

  assert.ok(sol, 'Expected a valid opening shot solution');
  assert.ok(sol.strikerX >= BASELINE_MIN_X && sol.strikerX <= BASELINE_MAX_X);
  assert.ok(sol.power >= 0.8 && sol.power <= 1.0, `Expected high break power, got ${sol.power}`);
  assert.equal(sol.shotKind, 'break');
});

test('solveBestShot pockets an unobstructed direct white coin cleanly in physics sim', () => {
  const discs: Disc[] = [
    makeCoin('white_target', 'white', 175, 190),
    createStriker(360, BASELINE_Y_WHITE),
  ];

  const sol = solveBestShot(discs, 'white', BASELINE_Y_WHITE, {
    allowAny: false,
    verifyWithPhysics: true,
  });

  assert.ok(sol, 'Expected a valid shot solution');
  assert.equal(sol.coinId, 'white_target');
  assert.equal(sol.verifiedPocket, true, 'Expected physics verifier to confirm pocketing');

  const outcome = simulateShotOutcome(
    discs,
    'white',
    BASELINE_Y_WHITE,
    sol.strikerX,
    sol.angle,
    sol.power
  );
  assert.ok(outcome.pocketedIds.includes('white_target'), 'Target coin should drop into pocket');
  assert.equal(outcome.strikerFouled, false, 'Striker should not scratch');
});

test('solveTopShots returns multiple distinct ranked shots when available', () => {
  const discs: Disc[] = [
    makeCoin('white_left', 'white', 180, 210),
    makeCoin('white_right', 'white', 620, 210),
    makeCoin('queen_mid', 'queen', 400, 260),
    createStriker(400, BASELINE_Y_WHITE),
  ];

  const list = solveTopShots(discs, 'white', BASELINE_Y_WHITE, {
    allowAny: false,
    preferQueen: true,
    maxResults: 3,
    verifyWithPhysics: true,
  });

  assert.equal(list.length, 3, 'Expected 3 ranked solutions');
  const uniqueCoins = new Set(list.map((s) => s.coinId));
  assert.equal(uniqueCoins.size, 3, 'Top 3 should prioritize distinct coins');
  assert.ok(list[0].confidence >= list[2].confidence || list[0].verifiedPocket);
});

test('predictAim in pro mode traces multi-rail reflections beyond short mode', () => {
  const striker = createStriker(400, BASELINE_Y_WHITE);
  const discs: Disc[] = [striker];
  const angle = -Math.PI / 5;

  const shortPred = predictAim(discs, striker, angle, 'short', true);
  const proPred = predictAim(discs, striker, angle, 'pro', true);

  assert.ok(
    proPred.strikerSegments.length > shortPred.strikerSegments.length,
    `Expected pro mode (${proPred.strikerSegments.length}) to trace more bounces than short mode (${shortPred.strikerSegments.length})`
  );
});

test('solveBestShot finds a legal bank or kick shot when direct corridor is blocked', () => {
  // Coin sits near top-left; black guards block direct diagonal path from baseline
  const discs: Disc[] = [
    makeCoin('white_guarded', 'white', 190, 240),
    makeCoin('guard_1', 'black', 230, 340),
    makeCoin('guard_2', 'black', 280, 360),
    makeCoin('guard_3', 'black', 330, 380),
    createStriker(400, BASELINE_Y_WHITE),
  ];

  const sol = solveBestShot(discs, 'white', BASELINE_Y_WHITE, {
    allowAny: false,
    verifyWithPhysics: true,
    includeKicks: true,
  });

  assert.ok(sol, 'Expected solver to find an alternative shot around blockers');
  assert.ok(sol.strikerX >= BASELINE_MIN_X && sol.strikerX <= BASELINE_MAX_X);
});

test('snapAngleToBestPocket snaps near-miss angle onto pocket ghost-ball line and ignores far angles', () => {
  const coin = makeCoin('white_snap', 'white', 200, 200);
  const striker = createStriker(340, BASELINE_Y_WHITE);
  const discs = [coin, striker];

  const pocket = POCKETS[0];
  const pdx = pocket.x - coin.x;
  const pdy = pocket.y - coin.y;
  const pDist = Math.hypot(pdx, pdy);
  const gx = coin.x - (pdx / pDist) * (STRIKER_RADIUS + COIN_RADIUS);
  const gy = coin.y - (pdy / pDist) * (STRIKER_RADIUS + COIN_RADIUS);
  const exactAngle = Math.atan2(gy - striker.y, gx - striker.x);

  const near = snapAngleToBestPocket(discs, striker, exactAngle + 0.03, 'white', false);
  assert.equal(near.snappedCoinId, 'white_snap');
  assert.ok(Math.abs(near.angle - exactAngle) < 0.001);

  const far = snapAngleToBestPocket(discs, striker, exactAngle + 0.35, 'white', false);
  assert.equal(far.snappedCoinId, null);
  assert.ok(Math.abs(far.angle - (exactAngle + 0.35)) < 0.0001);
});
