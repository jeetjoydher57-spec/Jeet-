import { useEffect, useRef } from 'react';
import {
  BASELINE_MAX_X,
  BASELINE_MIN_X,
  BOARD_SIZE,
  CENTER,
  MAX_PULL_DISTANCE,
  MIN_PULL_DISTANCE,
  PLAY_MAX,
  PLAY_MIN,
} from '../game/constants';
import { predictAim, scanPocketLocks, snapAngleToBestPocket } from '../game/aimSolver';
import { findNearestValidStrikerX, getBaselineY, isStrikerPositionValid } from '../game/physics';
import { CarromRenderer } from '../game/renderer';
import type {
  AimAssistSettings,
  AimPrediction,
  Disc,
  GameMode,
  Particle,
  PlayerSide,
  ShotSolution,
} from '../game/types';

interface CarromCanvasProps {
  discsRef: React.MutableRefObject<Disc[]>;
  particlesRef: React.MutableRefObject<Particle[]>;
  mode: GameMode;
  currentPlayer: PlayerSide;
  canAim: boolean;
  aimAngle: number;
  aimPower: number;
  hintSolutions: ShotSolution[];
  activeSolution: ShotSolution | null;
  autoPlayActive: boolean;
  settings: AimAssistSettings;
  onAimChange: (angle: number, power: number, clearSolution: boolean) => void;
  onStrikerMove: (x: number) => void;
  onFireShot: (angle: number, power: number) => void;
  onSandboxCoinMove: (coinId: string, x: number, y: number) => void;
  onLivePrediction?: (prediction: AimPrediction | null, lockCount: number) => void;
}

export function CarromCanvas({
  discsRef,
  particlesRef,
  mode,
  currentPlayer,
  canAim,
  aimAngle,
  aimPower,
  hintSolutions,
  activeSolution,
  autoPlayActive,
  settings,
  onAimChange,
  onStrikerMove,
  onFireShot,
  onSandboxCoinMove,
  onLivePrediction,
}: CarromCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<CarromRenderer | null>(null);

  const dragStateRef = useRef<{
    type: 'none' | 'slingshot' | 'slide' | 'coin';
    coinId: string | null;
    startX: number;
    startY: number;
    pointerId: number | null;
  }>({ type: 'none', coinId: null, startX: 0, startY: 0, pointerId: null });

  const latestPropsRef = useRef({
    mode,
    currentPlayer,
    canAim,
    aimAngle,
    aimPower,
    hintSolutions,
    activeSolution,
    autoPlayActive,
    settings,
    onAimChange,
    onStrikerMove,
    onFireShot,
    onSandboxCoinMove,
    onLivePrediction,
  });
  latestPropsRef.current = {
    mode,
    currentPlayer,
    canAim,
    aimAngle,
    aimPower,
    hintSolutions,
    activeSolution,
    autoPlayActive,
    settings,
    onAimChange,
    onStrikerMove,
    onFireShot,
    onSandboxCoinMove,
    onLivePrediction,
  };

  const snappedCoinIdRef = useRef<string | null>(null);
  const lastHudEmitRef = useRef(0);
  const lastHudKeyRef = useRef('');
  const cacheRef = useRef<{
    predKey: string;
    prediction: AimPrediction | null;
    lockKey: string;
    pocketLocks: ReturnType<typeof scanPocketLocks>;
  }>({ predKey: '', prediction: null, lockKey: '', pocketLocks: [] });

  useEffect(() => {
    if (!rendererRef.current) {
      rendererRef.current = new CarromRenderer();
    }

    let rafId = 0;
    const renderLoop = (nowMs: number) => {
      const canvas = canvasRef.current;
      const renderer = rendererRef.current;
      if (canvas && renderer) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetPx = Math.round(BOARD_SIZE * dpr);
        if (canvas.width !== targetPx || canvas.height !== targetPx) {
          canvas.width = targetPx;
          canvas.height = targetPx;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          const p = latestPropsRef.current;
          const discs = discsRef.current;
          const striker = discs.find((d) => d.kind === 'striker');
          const magnetBuffer = p.settings.magnetAssist ? (p.settings.magnetStrength / 100) * 14 : 0;

          let prediction: AimPrediction | null = null;
          let pocketLocks: ReturnType<typeof scanPocketLocks> = [];
          let invalidStriker = false;

          if (p.canAim && striker && !striker.pocketed) {
            invalidStriker = !isStrikerPositionValid(discs, striker.x, striker.y);
            let discsSig = '';
            for (let i = 0; i < discs.length; i++) {
              const d = discs[i];
              if (!d.pocketed && d.kind !== 'striker') {
                discsSig += `${d.x.toFixed(0)},${d.y.toFixed(0)};`;
              }
            }
            const shouldPredict =
              p.settings.laserMode !== 'off' ||
              p.settings.ghostBall ||
              dragStateRef.current.type === 'slingshot';
            if (shouldPredict) {
              const predKey = `${striker.x.toFixed(1)}|${striker.y.toFixed(1)}|${p.aimAngle.toFixed(4)}|${p.settings.laserMode}|${p.settings.ghostBall ? 1 : 0}|${magnetBuffer.toFixed(1)}|${discsSig}`;
              if (predKey !== cacheRef.current.predKey) {
                cacheRef.current.predKey = predKey;
                cacheRef.current.prediction = predictAim(
                  discs,
                  striker,
                  p.aimAngle,
                  p.settings.laserMode,
                  p.settings.ghostBall,
                  magnetBuffer
                );
              }
              prediction = cacheRef.current.prediction;
            }
            if (p.settings.pocketLock) {
              const lockKey = `${striker.x.toFixed(1)}|${striker.y.toFixed(1)}|${p.currentPlayer}|${p.mode}|${discsSig}`;
              if (lockKey !== cacheRef.current.lockKey) {
                cacheRef.current.lockKey = lockKey;
                cacheRef.current.pocketLocks = scanPocketLocks(
                  discs,
                  striker,
                  p.currentPlayer,
                  p.mode !== 'classic'
                );
              }
              pocketLocks = cacheRef.current.pocketLocks;
            }
          }

          // Throttle tiny live telemetry updates back to React HUD
          if (p.onLivePrediction && nowMs - lastHudEmitRef.current > 85) {
            const key = `${prediction?.impact?.coinHitsPocket ?? -1}|${Math.round(prediction?.impact?.cutAngleDeg ?? -1)}|${pocketLocks.length}|${prediction?.impact?.strikerScratchRisk ? 1 : 0}`;
            if (key !== lastHudKeyRef.current) {
              lastHudKeyRef.current = key;
              lastHudEmitRef.current = nowMs;
              p.onLivePrediction(prediction, pocketLocks.length);
            }
          }

          renderer.render(ctx, {
            discs,
            particles: particlesRef.current,
            currentPlayer: p.currentPlayer,
            canAim: p.canAim,
            isDraggingAim: dragStateRef.current.type === 'slingshot',
            aimAngle: p.aimAngle,
            aimPower: p.aimPower,
            prediction,
            pocketLocks,
            hintSolutions: p.hintSolutions,
            activeSolution: p.activeSolution,
            autoPlayActive: p.autoPlayActive,
            snappedCoinId: snappedCoinIdRef.current,
            settings: p.settings,
            draggedCoinId: dragStateRef.current.type === 'coin' ? dragStateRef.current.coinId : null,
            timeSec: nowMs / 1000,
            invalidStriker,
            showBaselineHint: dragStateRef.current.type === 'slide' || (p.canAim && p.activeSolution === null),
          });
        }
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [discsRef, particlesRef]);

  function toBoardCoords(e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const canvas = canvasRef.current;
    if (!canvas) return { x: CENTER, y: CENTER };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * BOARD_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * BOARD_SIZE,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = latestPropsRef.current;
    if (!p.canAim) return;
    const pt = toBoardCoords(e);
    const discs = discsRef.current;
    const striker = discs.find((d) => d.kind === 'striker');
    if (!striker) return;

    const baselineY = getBaselineY(p.currentPlayer);

    // 1. Clicking on striker starts slingshot pull-back aim
    const distToStriker = Math.hypot(pt.x - striker.x, pt.y - striker.y);
    if (distToStriker <= striker.radius + 16) {
      dragStateRef.current = {
        type: 'slingshot',
        coinId: null,
        startX: pt.x,
        startY: pt.y,
        pointerId: e.pointerId,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // 2. Sandbox mode: dragging any coin repositions it directly
    if (p.mode === 'sandbox') {
      const hitCoin = discs.find(
        (d) => !d.pocketed && d.kind !== 'striker' && Math.hypot(pt.x - d.x, pt.y - d.y) <= d.radius + 8
      );
      if (hitCoin) {
        dragStateRef.current = {
          type: 'coin',
          coinId: hitCoin.id,
          startX: pt.x,
          startY: pt.y,
          pointerId: e.pointerId,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    // 3. Clicking on the baseline strip slides the striker there smoothly
    if (
      Math.abs(pt.y - baselineY) <= 28 &&
      pt.x >= BASELINE_MIN_X - 18 &&
      pt.x <= BASELINE_MAX_X + 18
    ) {
      const validX = findNearestValidStrikerX(discs, pt.x, baselineY);
      p.onStrikerMove(validX);
      dragStateRef.current = {
        type: 'slide',
        coinId: null,
        startX: pt.x,
        startY: pt.y,
        pointerId: e.pointerId,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // 4. Clicking anywhere else on the board aims directly at that point (and lets you drag immediately)
    const angle = Math.atan2(pt.y - striker.y, pt.x - striker.x);
    p.onAimChange(angle, p.aimPower, true);
    dragStateRef.current = {
      type: 'slingshot',
      coinId: null,
      startX: pt.x,
      startY: pt.y,
      pointerId: e.pointerId,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = latestPropsRef.current;
    if (!p.canAim) return;
    const pt = toBoardCoords(e);
    const discs = discsRef.current;
    const striker = discs.find((d) => d.kind === 'striker');
    if (!striker) return;

    const drag = dragStateRef.current;
    if (drag.type === 'slingshot') {
      const distFromStriker = Math.hypot(pt.x - striker.x, pt.y - striker.y);
      // Support classic pull-back slingshot when dragging behind the striker
      const pullVecX = striker.x - pt.x;
      const pullVecY = striker.y - pt.y;
      const pullLen = Math.hypot(pullVecX, pullVecY);
      if (pullLen >= 8) {
        const startedOnStriker =
          Math.hypot(drag.startX - striker.x, drag.startY - striker.y) <= striker.radius + 16;
        let rawAngle = startedOnStriker
          ? Math.atan2(pullVecY, pullVecX)
          : Math.atan2(pt.y - striker.y, pt.x - striker.x);
        const power = startedOnStriker
          ? Math.max(0.14, Math.min(1, (pullLen - 10) / MAX_PULL_DISTANCE))
          : Math.max(0.22, Math.min(1, distFromStriker / 340));

        if (p.settings.aimSnap) {
          const snapped = snapAngleToBestPocket(
            discs,
            striker,
            rawAngle,
            p.currentPlayer,
            p.mode !== 'classic'
          );
          rawAngle = snapped.angle;
          snappedCoinIdRef.current = snapped.snappedCoinId;
        } else {
          snappedCoinIdRef.current = null;
        }
        p.onAimChange(rawAngle, power, true);
      }
      return;
    }

    if (drag.type === 'slide') {
      const baselineY = getBaselineY(p.currentPlayer);
      const validX = findNearestValidStrikerX(discs, pt.x, baselineY);
      p.onStrikerMove(validX);
      return;
    }

    if (drag.type === 'coin' && drag.coinId) {
      const clampedX = Math.max(PLAY_MIN + 20, Math.min(PLAY_MAX - 20, pt.x));
      const clampedY = Math.max(PLAY_MIN + 20, Math.min(PLAY_MAX - 20, pt.y));
      p.onSandboxCoinMove(drag.coinId, clampedX, clampedY);
      return;
    }

    // Gentle hover laser tracking when not locked to an auto-aim solution
    if (e.pointerType === 'mouse' && !p.activeSolution && !p.autoPlayActive && p.settings.laserMode !== 'off') {
      const dy = pt.y - striker.y;
      const dx = pt.x - striker.x;
      if (Math.hypot(dx, dy) > striker.radius + 14) {
        let angle = Math.atan2(dy, dx);
        if (p.settings.aimSnap) {
          const snapped = snapAngleToBestPocket(
            discs,
            striker,
            angle,
            p.currentPlayer,
            p.mode !== 'classic'
          );
          angle = snapped.angle;
          snappedCoinIdRef.current = snapped.snappedCoinId;
        } else {
          snappedCoinIdRef.current = null;
        }
        p.onAimChange(angle, p.aimPower, false);
      }
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = latestPropsRef.current;
    const drag = dragStateRef.current;
    if (drag.pointerId !== null && e.currentTarget.hasPointerCapture(drag.pointerId)) {
      e.currentTarget.releasePointerCapture(drag.pointerId);
    }

    if (drag.type === 'slingshot' && p.canAim) {
      const pt = toBoardCoords(e);
      const striker = discsRef.current.find((d) => d.kind === 'striker');
      const startedOnStriker =
        striker && Math.hypot(drag.startX - striker.x, drag.startY - striker.y) <= striker.radius + 16;

      if (startedOnStriker && striker) {
        const pullLen = Math.hypot(striker.x - pt.x, striker.y - pt.y);
        if (pullLen >= MIN_PULL_DISTANCE + 8) {
          const angle = Math.atan2(striker.y - pt.y, striker.x - pt.x);
          const power = Math.max(0.16, Math.min(1, (pullLen - 10) / MAX_PULL_DISTANCE));
          dragStateRef.current = { type: 'none', coinId: null, startX: 0, startY: 0, pointerId: null };
          p.onFireShot(angle, power);
          return;
        }
      }
    }

    dragStateRef.current = { type: 'none', coinId: null, startX: 0, startY: 0, pointerId: null };
  }

  return (
    <div className="relative w-full aspect-square select-none touch-none">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`w-full h-full block rounded-[22px] shadow-[0_24px_60px_rgba(0,0,0,0.62)] ${
          canAim ? 'cursor-crosshair' : 'cursor-default'
        }`}
        aria-label="Interactive Carrom board canvas"
        data-testid="carrom-canvas"
      />
    </div>
  );
}
