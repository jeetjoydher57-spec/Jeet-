import {
  BASELINE_Y_WHITE,
  CENTER,
  COIN_MASS,
  COIN_RADIUS,
  STRIKER_MASS,
  STRIKER_RADIUS,
} from './constants';
import type { ChallengePreset, CoinKind, Disc } from './types';

function makeDisc(id: string, kind: CoinKind, x: number, y: number): Disc {
  const isStriker = kind === 'striker';
  return {
    id,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: isStriker ? STRIKER_RADIUS : COIN_RADIUS,
    mass: isStriker ? STRIKER_MASS : COIN_MASS,
    pocketed: false,
    pocketProgress: 0,
    rotation: 0,
  };
}

export function createStriker(x: number, y: number = BASELINE_Y_WHITE): Disc {
  return makeDisc('striker', 'striker', x, y);
}

/**
 * Standard tournament 19-coin hexagonal rosette rack:
 * 1 Red Queen centered, 6 inner ring alternating W/B, 12 outer ring in authentic petals.
 */
export function createStandardRack(): Disc[] {
  const discs: Disc[] = [];
  const gap = COIN_RADIUS * 2 + 0.6;

  // Queen at center
  discs.push(makeDisc('queen', 'queen', CENTER, CENTER));

  // Inner ring (6 coins): alternating white & black
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 - Math.PI / 2;
    const kind: CoinKind = i % 2 === 0 ? 'white' : 'black';
    discs.push(
      makeDisc(
        `${kind}_in_${i}`,
        kind,
        CENTER + Math.cos(angle) * gap,
        CENTER + Math.sin(angle) * gap
      )
    );
  }

  // Outer ring (12 coins): 6 along corners + 6 between them
  const outerCorners = gap * 2;
  const outerMids = gap * Math.sqrt(3);
  for (let i = 0; i < 6; i++) {
    const angleCorner = (i * Math.PI) / 3 - Math.PI / 2;
    discs.push(
      makeDisc(
        `white_out_${i}`,
        'white',
        CENTER + Math.cos(angleCorner) * outerCorners,
        CENTER + Math.sin(angleCorner) * outerCorners
      )
    );
    const angleMid = angleCorner + Math.PI / 6;
    discs.push(
      makeDisc(
        `black_out_${i}`,
        'black',
        CENTER + Math.cos(angleMid) * outerMids,
        CENTER + Math.sin(angleMid) * outerMids
      )
    );
  }

  discs.push(createStriker(CENTER, BASELINE_Y_WHITE));
  return discs;
}

export function createChallengeDiscs(preset: ChallengePreset): Disc[] {
  const discs: Disc[] = preset.coins.map((c, idx) =>
    makeDisc(`${c.kind}_${idx}`, c.kind, c.x, c.y)
  );
  discs.push(createStriker(preset.strikerX, BASELINE_Y_WHITE));
  return discs;
}

export const CHALLENGE_PRESETS: ChallengePreset[] = [
  {
    id: 'corner_cut',
    title: 'Razor Corner Cut',
    subtitle: 'Sink both white coins and the Queen cleanly in 3 shots.',
    parShots: 3,
    strikerX: 400,
    hint: 'Enable Ghost Ball and align the amber target line straight into the pocket mouth.',
    coins: [
      { kind: 'white', x: 185, y: 170 },
      { kind: 'white', x: 615, y: 205 },
      { kind: 'queen', x: 400, y: 310 },
      { kind: 'black', x: 255, y: 265 },
      { kind: 'black', x: 545, y: 270 },
    ],
  },
  {
    id: 'back_bank',
    title: 'Back-Pocket Bank',
    subtitle: 'Use the top cushion or rebound striker off the rail.',
    parShots: 2,
    strikerX: 300,
    hint: 'Toggle Bank Laser and test hitting the cushion behind the blocker.',
    coins: [
      { kind: 'white', x: 515, y: 540 },
      { kind: 'queen', x: 265, y: 525 },
      { kind: 'black', x: 395, y: 465 },
      { kind: 'black', x: 445, y: 495 },
    ],
  },
  {
    id: 'queen_squeeze',
    title: 'Queen Squeeze',
    subtitle: 'Thread the needle between two black guards to claim the Queen.',
    parShots: 2,
    strikerX: 465,
    hint: 'Slide along the baseline or press Auto-Aim to find the clean corridor.',
    coins: [
      { kind: 'queen', x: 245, y: 230 },
      { kind: 'white', x: 540, y: 260 },
      { kind: 'black', x: 340, y: 370 },
      { kind: 'black', x: 392, y: 345 },
      { kind: 'black', x: 295, y: 290 },
    ],
  },
  {
    id: 'double_rail',
    title: 'Double Corner Sweep',
    subtitle: 'Clear all three white coins lined across the upper rails.',
    parShots: 3,
    strikerX: 250,
    hint: 'Watch the deflection arrow so the striker sets up nicely for your next cut.',
    coins: [
      { kind: 'white', x: 162, y: 195 },
      { kind: 'white', x: 400, y: 150 },
      { kind: 'white', x: 642, y: 190 },
      { kind: 'black', x: 305, y: 250 },
      { kind: 'black', x: 495, y: 250 },
    ],
  },
  {
    id: 'cluster_break',
    title: 'Power Cluster Clear',
    subtitle: 'Open the center cluster and sink the Queen plus two whites.',
    parShots: 4,
    strikerX: 400,
    hint: 'High power right through the weak seam scatters the guards toward the corners.',
    coins: [
      { kind: 'queen', x: 400, y: 350 },
      { kind: 'white', x: 368, y: 350 },
      { kind: 'white', x: 432, y: 350 },
      { kind: 'black', x: 384, y: 320 },
      { kind: 'black', x: 416, y: 320 },
      { kind: 'black', x: 384, y: 380 },
      { kind: 'black', x: 416, y: 380 },
    ],
  },
];
