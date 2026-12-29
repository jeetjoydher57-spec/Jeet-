import {
  BASELINE_END_MARGIN,
  BASELINE_INSET,
  BOARD_SIZE,
  CENTER,
  COLORS,
  FRAME_THICKNESS,
  PLAY_MAX,
  PLAY_MIN,
  PLAY_SIZE,
  POCKET_VISUAL_RADIUS,
  POCKETS,
  STRIKER_RADIUS,
} from './constants';
import type {
  AimAssistSettings,
  AimPrediction,
  Disc,
  Particle,
  PlayerSide,
  PocketLockCandidate,
  ShotSolution,
} from './types';

export interface RenderState {
  discs: Disc[];
  particles: Particle[];
  currentPlayer: PlayerSide;
  canAim: boolean;
  isDraggingAim: boolean;
  aimAngle: number;
  aimPower: number;
  prediction: AimPrediction | null;
  pocketLocks: PocketLockCandidate[];
  hintSolutions: ShotSolution[];
  activeSolution: ShotSolution | null;
  autoPlayActive: boolean;
  snappedCoinId: string | null;
  settings: AimAssistSettings;
  draggedCoinId: string | null;
  timeSec: number;
  invalidStriker: boolean;
  showBaselineHint: boolean;
}

export class CarromRenderer {
  private boardCanvas: HTMLCanvasElement;

  constructor() {
    this.boardCanvas = document.createElement('canvas');
    this.boardCanvas.width = BOARD_SIZE;
    this.boardCanvas.height = BOARD_SIZE;
    this.bakeBoardSurface();
  }

  /**
   * Pre-renders the heirloom birch plywood & rosewood tournament board onto an offscreen canvas
   * for crisp 60fps performance and rich natural wood grain.
   */
  private bakeBoardSurface() {
    const ctx = this.boardCanvas.getContext('2d');
    if (!ctx) return;

    // 1. Outer rosewood hardwood frame with mitered corners
    ctx.fillStyle = COLORS.frameOuter;
    this.roundRect(ctx, 0, 0, BOARD_SIZE, BOARD_SIZE, 28);
    ctx.fill();

    // Rich frame gradient bevel
    const frameGrad = ctx.createLinearGradient(0, 0, BOARD_SIZE, BOARD_SIZE);
    frameGrad.addColorStop(0, '#5E3019');
    frameGrad.addColorStop(0.35, '#462211');
    frameGrad.addColorStop(0.65, '#381B0D');
    frameGrad.addColorStop(1, '#261108');
    ctx.fillStyle = frameGrad;
    this.roundRect(ctx, 5, 5, BOARD_SIZE - 10, BOARD_SIZE - 10, 24);
    ctx.fill();

    // Subtle wood grain lines on rosewood frame
    ctx.save();
    this.roundRect(ctx, 5, 5, BOARD_SIZE - 10, BOARD_SIZE - 10, 24);
    ctx.clip();
    ctx.strokeStyle = 'rgba(20, 8, 3, 0.22)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 65; i++) {
      const y = (i / 65) * BOARD_SIZE;
      ctx.beginPath();
      ctx.moveTo(0, y + Math.sin(i * 1.3) * 4);
      ctx.bezierCurveTo(
        BOARD_SIZE * 0.3,
        y + Math.cos(i * 0.9) * 8,
        BOARD_SIZE * 0.7,
        y - Math.sin(i * 0.7) * 6,
        BOARD_SIZE,
        y + Math.cos(i * 1.1) * 5
      );
      ctx.stroke();
    }
    ctx.restore();

    // Brass corner inlays on the wooden frame
    const cornerOffsets = [
      [22, 22],
      [BOARD_SIZE - 22, 22],
      [22, BOARD_SIZE - 22],
      [BOARD_SIZE - 22, BOARD_SIZE - 22],
    ];
    for (const [cx, cy] of cornerOffsets) {
      const rivet = ctx.createRadialGradient(cx - 1.5, cy - 1.5, 0.5, cx, cy, 4.5);
      rivet.addColorStop(0, '#F6DA97');
      rivet.addColorStop(1, '#9A6B25');
      ctx.fillStyle = rivet;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Inner bevel highlight around playfield
    ctx.strokeStyle = 'rgba(235, 198, 138, 0.25)';
    ctx.lineWidth = 2;
    this.roundRect(ctx, PLAY_MIN - 4, PLAY_MIN - 4, PLAY_SIZE + 8, PLAY_SIZE + 8, 8);
    ctx.stroke();

    // 2. Polished birch-plywood playing surface
    const playGrad = ctx.createRadialGradient(CENTER, CENTER - 40, 40, CENTER, CENTER, PLAY_SIZE * 0.78);
    playGrad.addColorStop(0, '#F4DFB7');
    playGrad.addColorStop(0.58, '#E9CA94');
    playGrad.addColorStop(1, '#D7AE6E');
    ctx.save();
    this.roundRect(ctx, PLAY_MIN, PLAY_MIN, PLAY_SIZE, PLAY_SIZE, 6);
    ctx.clip();
    ctx.fillStyle = playGrad;
    ctx.fillRect(PLAY_MIN, PLAY_MIN, PLAY_SIZE, PLAY_SIZE);

    // Fine birch woodgrain stripes (subtle organic warmth)
    for (let i = 0; i < 140; i++) {
      const x = PLAY_MIN + (i / 140) * PLAY_SIZE;
      const alpha = (Math.sin(i * 1.7) * 0.5 + 0.5) * 0.048;
      ctx.fillStyle = i % 2 === 0 ? `rgba(130, 82, 32, ${alpha})` : `rgba(255, 248, 228, ${alpha * 1.1})`;
      ctx.fillRect(x, PLAY_MIN, 4 + (i % 3), PLAY_SIZE);
    }

    // Faint silky boric-powder luster at center
    const powderGrad = ctx.createRadialGradient(CENTER, CENTER, 10, CENTER, CENTER, 290);
    powderGrad.addColorStop(0, 'rgba(255, 252, 244, 0.22)');
    powderGrad.addColorStop(1, 'rgba(255, 252, 244, 0)');
    ctx.fillStyle = powderGrad;
    ctx.fillRect(PLAY_MIN, PLAY_MIN, PLAY_SIZE, PLAY_SIZE);

    // 3. Recessed corner pockets (felt wells + radial depth shadows)
    for (const p of POCKETS) {
      // Soft outer bevel lip
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_VISUAL_RADIUS + 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(42, 22, 12, 0.28)';
      ctx.fill();

      // Dark pocket cavity
      const pGrad = ctx.createRadialGradient(p.x + 2, p.y + 2, 4, p.x, p.y, POCKET_VISUAL_RADIUS);
      pGrad.addColorStop(0, '#070504');
      pGrad.addColorStop(0.72, '#130D0A');
      pGrad.addColorStop(1, '#2D1A11');
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_VISUAL_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = pGrad;
      ctx.fill();

      // Thin subtle inner highlight rim on pocket lip
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_VISUAL_RADIUS, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 4. Classic tournament geometric markings
    this.drawDiagonalArrows(ctx);
    this.drawCenterRosette(ctx);
    this.drawBaselines(ctx);

    // 5. Recessed inner wall shadow cast by the rosewood frame
    ctx.strokeStyle = 'rgba(24, 12, 5, 0.42)';
    ctx.lineWidth = 10;
    this.roundRect(ctx, PLAY_MIN - 2, PLAY_MIN - 2, PLAY_SIZE + 4, PLAY_SIZE + 4, 6);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(24, 12, 5, 0.16)';
    ctx.lineWidth = 20;
    this.roundRect(ctx, PLAY_MIN - 4, PLAY_MIN - 4, PLAY_SIZE + 8, PLAY_SIZE + 8, 6);
    ctx.stroke();

    ctx.restore();

    // Subtle hairline groove around outer lip
    ctx.strokeStyle = 'rgba(255, 224, 178, 0.12)';
    ctx.lineWidth = 1;
    this.roundRect(ctx, 2, 2, BOARD_SIZE - 4, BOARD_SIZE - 4, 27);
    ctx.stroke();
  }

  private drawDiagonalArrows(ctx: CanvasRenderingContext2D) {
    const corners = [
      { cx: PLAY_MIN + 78, cy: PLAY_MIN + 78, angle: (-3 * Math.PI) / 4 },
      { cx: PLAY_MAX - 78, cy: PLAY_MIN + 78, angle: -Math.PI / 4 },
      { cx: PLAY_MIN + 78, cy: PLAY_MAX - 78, angle: (3 * Math.PI) / 4 },
      { cx: PLAY_MAX - 78, cy: PLAY_MAX - 78, angle: Math.PI / 4 },
    ];

    for (const c of corners) {
      ctx.save();
      ctx.translate(CENTER, CENTER);
      ctx.rotate(c.angle);

      // Long thin guide arrow pointing toward pocket
      ctx.strokeStyle = COLORS.inkDark;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(148, 0);
      ctx.lineTo(395, 0);
      ctx.stroke();

      // Decorative curved bow near inner end of arrow (classic Indian carrom motif)
      ctx.beginPath();
      ctx.arc(204, 0, 29, -Math.PI * 0.62, Math.PI * 0.62, false);
      ctx.strokeStyle = COLORS.inkDark;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Red accent arrowhead near pocket
      ctx.fillStyle = COLORS.inkDark;
      ctx.beginPath();
      ctx.moveTo(401, 0);
      ctx.lineTo(385, -6);
      ctx.lineTo(389, 0);
      ctx.lineTo(385, 6);
      ctx.closePath();
      ctx.fill();

      // Small red decorative crescent near tail
      ctx.fillStyle = COLORS.inkRed;
      ctx.beginPath();
      ctx.arc(178, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private drawCenterRosette(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.translate(CENTER, CENTER);

    // Outer circle
    ctx.beginPath();
    ctx.arc(0, 0, 79, 0, Math.PI * 2);
    ctx.strokeStyle = COLORS.inkDark;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 73, 0, Math.PI * 2);
    ctx.strokeStyle = COLORS.inkRed;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Classic 8-point compass star
    const numPoints = 8;
    for (let i = 0; i < numPoints; i++) {
      const a = (i * Math.PI * 2) / numPoints;
      const isCardinal = i % 2 === 0;
      const tipR = isCardinal ? 70 : 54;
      const innerR = 16;

      ctx.save();
      ctx.rotate(a);

      // Left half of star petal (dark)
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(tipR, 0);
      ctx.lineTo(Math.cos(Math.PI / numPoints) * innerR, Math.sin(Math.PI / numPoints) * innerR);
      ctx.closePath();
      ctx.fillStyle = isCardinal ? COLORS.inkDark : COLORS.inkRed;
      ctx.fill();

      // Right half of star petal (soft warm cream tint / outline)
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(tipR, 0);
      ctx.lineTo(Math.cos(-Math.PI / numPoints) * innerR, Math.sin(-Math.PI / numPoints) * innerR);
      ctx.closePath();
      ctx.fillStyle = 'rgba(244, 223, 183, 0.85)';
      ctx.fill();
      ctx.strokeStyle = isCardinal ? COLORS.inkDark : COLORS.inkRed;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.restore();
    }

    // Center red core circle (where Queen rests)
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.inkRed;
    ctx.fill();
    ctx.strokeStyle = COLORS.inkDark;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.restore();
  }

  private drawBaselines(ctx: CanvasRenderingContext2D) {
    const start = PLAY_MIN + BASELINE_END_MARGIN;
    const end = PLAY_MAX - BASELINE_END_MARGIN;
    const offset = BASELINE_INSET;
    const halfBand = 15.5;

    const sides = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];

    for (const rot of sides) {
      ctx.save();
      ctx.translate(CENTER, CENTER);
      ctx.rotate(rot);

      const y = PLAY_MAX - CENTER - offset;

      // Double baseline bars
      ctx.strokeStyle = COLORS.inkDark;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(start - CENTER, y - halfBand);
      ctx.lineTo(end - CENTER, y - halfBand);
      ctx.stroke();

      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(start - CENTER, y + halfBand);
      ctx.lineTo(end - CENTER, y + halfBand);
      ctx.stroke();

      // Vermilion red baseline end-circles
      for (const cx of [start - CENTER, end - CENTER]) {
        ctx.beginPath();
        ctx.arc(cx, y, halfBand, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.inkRed;
        ctx.fill();
        ctx.strokeStyle = COLORS.inkDark;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Crisp ivory inner dot
        ctx.beginPath();
        ctx.arc(cx, y, halfBand * 0.42, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(248, 240, 224, 0.78)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  render(ctx: CanvasRenderingContext2D, state: RenderState) {
    ctx.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);

    // 1. Pre-rendered wood board
    ctx.drawImage(this.boardCanvas, 0, 0);

    const striker = state.discs.find((d) => d.kind === 'striker');

    // 2. Active baseline subtle highlight so players know where they can slide
    if (state.canAim && state.showBaselineHint) {
      const y = state.currentPlayer === 'white' ? PLAY_MAX - BASELINE_INSET : PLAY_MIN + BASELINE_INSET;
      ctx.save();
      const pulse = 0.22 + Math.sin(state.timeSec * 3) * 0.08;
      ctx.strokeStyle = `rgba(14, 124, 107, ${pulse})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(PLAY_MIN + BASELINE_END_MARGIN + 18, y);
      ctx.lineTo(PLAY_MAX - BASELINE_END_MARGIN - 18, y);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Magnet assist aura around pockets when enabled
    if (state.settings.magnetAssist) {
      const r = POCKET_VISUAL_RADIUS + 18 + (state.settings.magnetStrength / 100) * 24;
      for (const p of POCKETS) {
        ctx.save();
        const grad = ctx.createRadialGradient(p.x, p.y, POCKET_VISUAL_RADIUS * 0.8, p.x, p.y, r);
        grad.addColorStop(0, 'rgba(226, 177, 95, 0.22)');
        grad.addColorStop(1, 'rgba(226, 177, 95, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 4. Pocket Lock Highlights on directly pocketable coins
    if (state.canAim && state.settings.pocketLock && state.pocketLocks.length > 0) {
      this.drawPocketLocks(ctx, state);
    }

    // 4b. All open shot corridors (top 3 ranked targets)
    if (state.canAim && state.settings.showAllLines && state.hintSolutions.length > 0) {
      this.drawAllShotLines(ctx, state);
    }

    // 5. Real-time laser prediction & ghost ball
    if (state.canAim && state.prediction && (state.isDraggingAim || state.activeSolution || state.settings.laserMode !== 'off')) {
      this.drawAimPrediction(ctx, state.prediction, state);
    }

    // 5b. Auto-Aim solution markers (bank/kick diamond + target reticle)
    if (state.canAim && state.activeSolution) {
      this.drawActiveSolutionOverlay(ctx, state);
    }

    // 6. All coins (draw sinking coins first so they vanish neatly under active rims)
    const sorted = [...state.discs].sort((a, b) => {
      if (a.pocketed !== b.pocketed) return a.pocketed ? -1 : 1;
      if (a.kind === 'striker') return 1;
      if (b.kind === 'striker') return -1;
      return 0;
    });

    for (const d of sorted) {
      if (d.pocketed && d.pocketProgress >= 0.99) continue;
      this.drawDisc(ctx, d, d.id === state.draggedCoinId, state.invalidStriker && d.kind === 'striker');
    }

    // 6b. Auto-Play lock pulse ring around striker
    if (state.autoPlayActive && striker && !striker.pocketed && state.canAim) {
      ctx.save();
      const pulseR = striker.radius + 7 + Math.sin(state.timeSec * 9) * 3.5;
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(striker.x, striker.y, pulseR, state.timeSec * 2, state.timeSec * 2 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6c. Over-disc rank badges & active lock tag (always readable, never clipped by coins)
    if (state.canAim && state.settings.showAllLines && state.hintSolutions.length > 0) {
      this.drawShotRankBadges(ctx, state);
    }
    if (state.canAim && state.activeSolution) {
      this.drawActiveSolutionBadge(ctx, state);
    }

    // 7. Slingshot tension pullback & live angle/power readout near striker
    if (state.canAim && striker && state.isDraggingAim) {
      this.drawSlingshotHandle(ctx, striker, state);
    }

    // 8. Subtle chalk dust & pocket sparkle particles
    for (const pt of state.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. Corner pocket highlight ring if current aim is predicted to pocket a coin
    if (state.canAim && (state.prediction?.impact?.coinHitsPocket != null || state.activeSolution?.verifiedPocket)) {
      const pocketId = state.prediction?.impact?.coinHitsPocket ?? state.activeSolution?.pocketId;
      if (pocketId != null && POCKETS[pocketId]) {
        const pk = POCKETS[pocketId];
        ctx.save();
        const pulse = 0.72 + Math.sin(state.timeSec * 8) * 0.25;
        ctx.strokeStyle = `rgba(16, 185, 129, ${pulse})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, POCKET_VISUAL_RADIUS + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawAllShotLines(ctx: CanvasRenderingContext2D, state: RenderState) {
    const baselineY = state.currentPlayer === 'white' ? PLAY_MAX - BASELINE_INSET : PLAY_MIN + BASELINE_INSET;
    const active = state.activeSolution;

    // Draw secondary candidates first so #1 / active solution stays cleanest
    for (let i = state.hintSolutions.length - 1; i >= 0; i--) {
      const sol = state.hintSolutions[i];
      if (sol.shotKind === 'break') continue;
      if (
        active &&
        active.coinId === sol.coinId &&
        active.pocketId === sol.pocketId &&
        active.shotKind === sol.shotKind
      ) {
        continue;
      }
      const coin = state.discs.find((d) => !d.pocketed && d.id === sol.coinId);
      const pocket = POCKETS[sol.pocketId];
      if (!coin || !pocket) continue;

      const isTop = i === 0;
      ctx.save();
      ctx.globalAlpha = isTop ? 0.55 : 0.34;
      ctx.strokeStyle = sol.verifiedPocket ? '#059669' : '#B45309';
      ctx.lineWidth = isTop ? 2 : 1.5;
      ctx.setLineDash([4, 6]);
      ctx.lineCap = 'round';

      // Striker baseline marker -> ghost point (or kick point -> ghost point)
      ctx.beginPath();
      ctx.moveTo(sol.strikerX, baselineY);
      if (sol.isKick && sol.kickPoint) {
        ctx.lineTo(sol.kickPoint.x, sol.kickPoint.y);
      }
      ctx.lineTo(sol.ghostPos.x, sol.ghostPos.y);
      ctx.stroke();

      // Coin -> pocket (or bank point -> pocket)
      ctx.beginPath();
      ctx.moveTo(coin.x, coin.y);
      if (sol.isBank && sol.bankPoint) {
        ctx.lineTo(sol.bankPoint.x, sol.bankPoint.y);
      }
      ctx.lineTo(pocket.x, pocket.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawShotRankBadges(ctx: CanvasRenderingContext2D, state: RenderState) {
    const active = state.activeSolution;
    for (let i = state.hintSolutions.length - 1; i >= 0; i--) {
      const sol = state.hintSolutions[i];
      if (sol.shotKind === 'break') continue;
      if (
        active &&
        active.coinId === sol.coinId &&
        active.pocketId === sol.pocketId &&
        active.shotKind === sol.shotKind
      ) {
        continue;
      }
      const coin = state.discs.find((d) => !d.pocketed && d.id === sol.coinId);
      if (!coin) continue;

      const isTop = i === 0;
      const bx = coin.x + coin.radius * 0.85;
      const by = coin.y - coin.radius * 0.85;
      ctx.save();
      ctx.globalAlpha = isTop ? 0.94 : 0.84;
      ctx.fillStyle = sol.verifiedPocket ? '#065F46' : '#78350F';
      ctx.strokeStyle = '#F8F3E6';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, by, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F8F3E6';
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), bx, by + 0.5);
      ctx.restore();
    }
  }

  private drawActiveSolutionOverlay(ctx: CanvasRenderingContext2D, state: RenderState) {
    const sol = state.activeSolution;
    if (!sol) return;
    const coin = state.discs.find((d) => !d.pocketed && d.id === sol.coinId);
    const pocket = POCKETS[sol.pocketId];

    // Cushion bounce diamond marker for bank or kick shots
    const bouncePt = sol.bankPoint ?? sol.kickPoint;
    if (bouncePt) {
      ctx.save();
      ctx.translate(bouncePt.x, bouncePt.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#E2B15F';
      ctx.strokeStyle = '#1A120C';
      ctx.lineWidth = 2;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();
    }

    // Complete bank/kick guide line from coin to pocket if prediction didn't already show it
    if (coin && pocket && sol.isBank && sol.bankPoint) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(coin.x, coin.y);
      ctx.lineTo(sol.bankPoint.x, sol.bankPoint.y);
      ctx.lineTo(pocket.x, pocket.y);
      ctx.stroke();

      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(coin.x, coin.y);
      ctx.lineTo(sol.bankPoint.x, sol.bankPoint.y);
      ctx.lineTo(pocket.x, pocket.y);
      ctx.stroke();
      ctx.restore();
    }

    // Rotating corner bracket lock reticle around target coin
    if (coin && sol.shotKind !== 'break') {
      ctx.save();
      ctx.translate(coin.x, coin.y);
      ctx.rotate(state.timeSec * 0.7);
      const r = coin.radius + 9;
      ctx.strokeStyle = sol.verifiedPocket ? '#059669' : '#B45309';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.3;
        ctx.beginPath();
        ctx.arc(0, 0, r, a, a + 0.45);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawActiveSolutionBadge(ctx: CanvasRenderingContext2D, state: RenderState) {
    const sol = state.activeSolution;
    if (!sol) return;
    const coin = state.discs.find((d) => !d.pocketed && d.id === sol.coinId);
    const anchorX = coin && sol.shotKind !== 'break' ? coin.x : sol.ghostPos.x;
    const anchorY = coin && sol.shotKind !== 'break' ? coin.y - coin.radius - 22 : sol.ghostPos.y - 34;

    const tagText =
      sol.shotKind === 'break'
        ? `BREAK · ${sol.confidence}%`
        : `${sol.isKick ? 'KICK' : sol.isBank ? 'BANK' : sol.verifiedPocket ? 'LOCK' : 'CUT'} · ${sol.confidence}%`;
    const lx = Math.max(PLAY_MIN + 60, Math.min(PLAY_MAX - 60, anchorX));
    const ly = Math.max(PLAY_MIN + 24, Math.min(PLAY_MAX - 24, anchorY));

    ctx.save();
    ctx.font = '600 11px "JetBrains Mono", monospace';
    const w = ctx.measureText(tagText).width + 16;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = sol.verifiedPocket ? 'rgba(6, 78, 59, 0.96)' : 'rgba(22, 17, 13, 0.94)';
    ctx.strokeStyle = sol.verifiedPocket ? '#34D399' : '#E2B15F';
    ctx.lineWidth = 1.4;
    this.roundRect(ctx, lx - w / 2, ly - 10.5, w, 21, 5);
    ctx.fill();
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#F5EFE6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, lx, ly + 0.5);
    ctx.restore();
  }

  private drawPocketLocks(ctx: CanvasRenderingContext2D, state: RenderState) {
    const highlightedIds = new Set(state.pocketLocks.map((c) => c.coinId));
    const bestCoinId = state.pocketLocks[0]?.coinId;

    for (const d of state.discs) {
      if (d.pocketed || !highlightedIds.has(d.id)) continue;
      const isTop = d.id === bestCoinId;
      const isSnapped = d.id === state.snappedCoinId;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(state.timeSec * (isSnapped ? 1.8 : isTop ? 0.9 : 0.45));
      ctx.strokeStyle = isSnapped
        ? 'rgba(16, 185, 129, 0.95)'
        : isTop
          ? 'rgba(14, 124, 107, 0.85)'
          : 'rgba(217, 119, 6, 0.48)';
      ctx.lineWidth = isSnapped ? 3.2 : isTop ? 2.5 : 1.6;
      const r = d.radius + (isSnapped ? 8 : isTop ? 7 : 5);
      for (let i = 0; i < 4; i++) {
        const start = i * (Math.PI / 2) + 0.22;
        const end = start + 0.5;
        ctx.beginPath();
        ctx.arc(0, 0, r, start, end);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawAimPrediction(ctx: CanvasRenderingContext2D, prediction: AimPrediction, state: RenderState) {
    const { laserMode, ghostBall } = state.settings;
    if (laserMode === 'off' && !state.isDraggingAim && !ghostBall) return;

    // Striker laser beam
    ctx.save();
    for (let i = 0; i < prediction.strikerSegments.length; i++) {
      const seg = prediction.strikerSegments[i];
      const alpha = seg.bounced ? 0.58 : 0.86;

      // Soft bright contrast halo so line is readable over dark ink AND light wood
      ctx.strokeStyle = seg.bounced ? `rgba(255, 255, 255, 0.45)` : `rgba(255, 255, 255, 0.62)`;
      ctx.lineWidth = seg.bounced ? 4.5 : 5.5;
      ctx.lineCap = 'round';
      ctx.setLineDash(seg.bounced ? [8, 8] : [10, 7]);
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Main emerald-teal precision laser with animated directional flow in bank/pro mode
      const isPro = state.settings.laserMode === 'pro';
      if (isPro || state.settings.laserMode === 'bank') {
        ctx.lineDashOffset = -state.timeSec * (isPro ? 42 : 24);
      }
      ctx.strokeStyle = seg.bounced
        ? isPro
          ? `rgba(16, 185, 129, ${alpha})`
          : `rgba(14, 124, 107, ${alpha})`
        : isPro
          ? `rgba(5, 150, 105, 0.92)`
          : `rgba(11, 102, 88, ${alpha})`;
      ctx.lineWidth = seg.bounced ? 2.2 : isPro ? 3 : 2.8;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
      ctx.lineDashOffset = 0;

      // Bounce node marker on rail contact
      if (i < prediction.strikerSegments.length - 1) {
        ctx.setLineDash([]);
        ctx.fillStyle = COLORS.laserAccent;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(seg.x2, seg.y2, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();

    // Ghost ball + target coin vector + striker deflection vector
    const impact = prediction.impact;
    if (impact && ghostBall) {
      const { ghostPos, coinSegments, strikerDeflectSegments, coinHitsPocket, strikerScratchRisk } = impact;
      const isLock = coinHitsPocket !== null;

      // Target coin predicted path
      ctx.save();
      for (const seg of coinSegments) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = isLock ? 6.5 : 5;
        ctx.lineCap = 'round';
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        ctx.strokeStyle = isLock ? '#059669' : '#D97706';
        ctx.lineWidth = isLock ? 3.4 : 2.6;
        ctx.setLineDash(seg.bounced ? [7, 5] : []);
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        // Crisp arrow tip at end of coin segment if not pocketed
        if (!isLock) {
          const ang = Math.atan2(seg.y2 - seg.y1, seg.x2 - seg.x1);
          ctx.setLineDash([]);
          ctx.fillStyle = '#D97706';
          ctx.beginPath();
          ctx.moveTo(seg.x2, seg.y2);
          ctx.lineTo(seg.x2 - Math.cos(ang - 0.45) * 9, seg.y2 - Math.sin(ang - 0.45) * 9);
          ctx.lineTo(seg.x2 - Math.cos(ang + 0.45) * 9, seg.y2 - Math.sin(ang + 0.45) * 9);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();

      // Striker post-impact deflection vector
      ctx.save();
      for (const seg of strikerDeflectSegments) {
        ctx.strokeStyle = strikerScratchRisk ? 'rgba(185, 46, 40, 0.85)' : 'rgba(51, 65, 85, 0.62)';
        ctx.lineWidth = strikerScratchRisk ? 2.8 : 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
      }
      ctx.restore();

      // Ghost ball ring at exact impact contact point
      ctx.save();
      ctx.fillStyle = isLock ? 'rgba(16, 185, 129, 0.16)' : 'rgba(255, 255, 255, 0.25)';
      ctx.strokeStyle = isLock ? '#059669' : COLORS.laserPrimary;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(ghostPos.x, ghostPos.y, STRIKER_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner center crosshair dot
      ctx.fillStyle = isLock ? '#059669' : COLORS.laserPrimary;
      ctx.beginPath();
      ctx.arc(ghostPos.x, ghostPos.y, 3, 0, Math.PI * 2);
      ctx.fill();

      // Target coin highlight ring
      ctx.strokeStyle = isLock ? '#059669' : '#D97706';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(impact.hitCoin.x, impact.hitCoin.y, impact.hitCoin.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSlingshotHandle(ctx: CanvasRenderingContext2D, striker: Disc, state: RenderState) {
    const pullLen = 34 + state.aimPower * 120;
    const backX = striker.x - Math.cos(state.aimAngle) * pullLen;
    const backY = striker.y - Math.sin(state.aimAngle) * pullLen;

    ctx.save();

    // Power tension aura ring around striker
    const powerColor =
      state.aimPower > 0.78 ? '#B92E28' : state.aimPower > 0.45 ? '#D97706' : '#0E7C6B';
    ctx.strokeStyle = powerColor;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(
      striker.x,
      striker.y,
      striker.radius + 8 + state.aimPower * 12,
      state.aimAngle - Math.PI * 0.45,
      state.aimAngle + Math.PI * 0.45
    );
    ctx.stroke();

    // Pull cord behind striker
    ctx.strokeStyle = 'rgba(35, 23, 18, 0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(striker.x, striker.y);
    ctx.lineTo(backX, backY);
    ctx.stroke();

    ctx.strokeStyle = powerColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(striker.x, striker.y);
    ctx.lineTo(backX, backY);
    ctx.stroke();

    // Thumb anchor knob
    ctx.fillStyle = '#F5EFE6';
    ctx.strokeStyle = powerColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(backX, backY, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp numeric readout near knob if enabled
    if (state.settings.showPowerNumbers) {
      const pct = Math.round(state.aimPower * 100);
      const label = `${pct}%`;
      const lx = Math.max(PLAY_MIN + 28, Math.min(PLAY_MAX - 28, backX));
      const ly = Math.max(PLAY_MIN + 22, Math.min(PLAY_MAX - 14, backY + (backY > CENTER ? 26 : -22)));
      ctx.font = '600 12px "JetBrains Mono", monospace';
      const w = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(22, 17, 13, 0.88)';
      this.roundRect(ctx, lx - w / 2, ly - 11, w, 21, 5);
      ctx.fill();
      ctx.fillStyle = '#F5EFE6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx, ly - 0.5);
    }

    ctx.restore();
  }

  private drawDisc(ctx: CanvasRenderingContext2D, d: Disc, isDragged: boolean, invalid: boolean) {
    const scale = d.pocketed ? Math.max(0.15, 1 - d.pocketProgress * 0.82) : isDragged ? 1.07 : 1;
    const alpha = d.pocketed ? Math.max(0, 1 - d.pocketProgress) : 1;
    const r = d.radius;

    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.globalAlpha = alpha;
    ctx.scale(scale, scale);

    // Directional soft drop shadow
    if (!d.pocketed) {
      ctx.fillStyle = isDragged ? 'rgba(20, 10, 4, 0.34)' : 'rgba(20, 10, 4, 0.28)';
      ctx.beginPath();
      ctx.arc(isDragged ? 4 : 2.6, isDragged ? 6 : 3.8, r * 1.02, 0, Math.PI * 2);
      ctx.fill();
    }

    if (d.kind === 'white') {
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
      grad.addColorStop(0, '#FFFDF7');
      grad.addColorStop(0.68, '#EDE2C9');
      grad.addColorStop(1, '#CBB792');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#9F8B69';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Lathe-turned grooves
      ctx.strokeStyle = 'rgba(138, 114, 78, 0.42)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
      ctx.stroke();
    } else if (d.kind === 'black') {
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
      grad.addColorStop(0, '#4F4845');
      grad.addColorStop(0.55, '#251F1D');
      grad.addColorStop(1, '#120E0D');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#0D0A09';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(218, 200, 178, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.stroke();
    } else if (d.kind === 'queen') {
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
      grad.addColorStop(0, '#EE5962');
      grad.addColorStop(0.58, '#BE2630');
      grad.addColorStop(1, '#791319');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#560C11';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Gold decorative rosette ring on Queen
      ctx.strokeStyle = 'rgba(246, 214, 146, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Heavy translucent ivory-acrylic striker
      const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.28, 2, 0, 0, r);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.55, '#F2E7CF');
      grad.addColorStop(1, '#C5B08B');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = invalid ? '#DC2626' : '#3E271A';
      ctx.lineWidth = invalid ? 3 : 2;
      ctx.stroke();

      // Inner inlaid red ring & starburst
      ctx.save();
      ctx.rotate(d.rotation);
      ctx.strokeStyle = invalid ? '#DC2626' : COLORS.inkRed;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(35, 23, 18, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
        ctx.lineTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6);
        ctx.strokeStyle = COLORS.inkDark;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Crisp top-left specular sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, -r * 0.3, r * 0.34, r * 0.16, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

export { FRAME_THICKNESS };
