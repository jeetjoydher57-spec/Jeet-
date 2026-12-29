import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CarromCanvas } from './components/CarromCanvas';
import { ControlPanel } from './components/ControlPanel';
import { OverlayModal } from './components/OverlayModal';
import { solveBestShot, solveTopShots } from './game/aimSolver';
import { carromAudio } from './game/audio';
import {
  BASELINE_MAX_X,
  BASELINE_MIN_X,
  CENTER,
  COIN_MASS,
  COIN_RADIUS,
  DEFAULT_SETTINGS,
  FIXED_DT,
  STORAGE_KEY,
  STRIKER_MASS,
  STRIKER_RADIUS,
} from './game/constants';
import {
  cloneDiscs,
  findNearestValidStrikerX,
  getBaselineY,
  speedFromPower,
  stepPhysics,
} from './game/physics';
import { CHALLENGE_PRESETS, createChallengeDiscs, createStandardRack, createStriker } from './game/presets';
import type {
  AimAssistSettings,
  AimPrediction,
  CoinKind,
  Disc,
  GameMode,
  OpponentMode,
  Particle,
  PersistedData,
  PlayerSide,
  ShotSolution,
  TurnPhase,
  TurnSnapshot,
} from './game/types';

function loadPersisted(): PersistedData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        settings: DEFAULT_SETTINGS,
        muted: false,
        bestStreak: 0,
        completedChallenges: [],
        winsVsBot: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedData>;
    return {
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      muted: Boolean(parsed.muted),
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
      completedChallenges: Array.isArray(parsed.completedChallenges) ? parsed.completedChallenges : [],
      winsVsBot: typeof parsed.winsVsBot === 'number' ? parsed.winsVsBot : 0,
    };
  } catch {
    return {
      settings: DEFAULT_SETTINGS,
      muted: false,
      bestStreak: 0,
      completedChallenges: [],
      winsVsBot: 0,
    };
  }
}

function savePersisted(data: PersistedData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export default function App() {
  const initialPersisted = useMemo(() => loadPersisted(), []);

  const [mode, setMode] = useState<GameMode>('classic');
  const [opponent, setOpponent] = useState<OpponentMode>('bot');
  const [settings, setSettings] = useState<AimAssistSettings>(initialPersisted.settings);
  const [muted, setMuted] = useState<boolean>(initialPersisted.muted);
  const [bestStreak, setBestStreak] = useState<number>(initialPersisted.bestStreak);
  const [completedChallenges, setCompletedChallenges] = useState<string[]>(
    initialPersisted.completedChallenges
  );
  const [winsVsBot, setWinsVsBot] = useState<number>(initialPersisted.winsVsBot);

  const [activeChallengeId, setActiveChallengeId] = useState<string>(CHALLENGE_PRESETS[0].id);
  const [currentPlayer, setCurrentPlayer] = useState<PlayerSide>('white');
  const [turnPhase, setTurnPhase] = useState<TurnPhase>('aiming');
  const [strikerX, setStrikerX] = useState<number>(CENTER);
  const [aimAngle, setAimAngle] = useState<number>(-Math.PI / 2);
  const [aimPower, setAimPower] = useState<number>(0.72);
  const [hintSolutions, setHintSolutions] = useState<ShotSolution[]>([]);
  const [solutionIndex, setSolutionIndex] = useState<number>(0);
  const [activeSolution, setActiveSolution] = useState<ShotSolution | null>(null);
  const [autoPlayActive, setAutoPlayActive] = useState<boolean>(false);

  const [whiteScore, setWhiteScore] = useState<number>(0);
  const [blackScore, setBlackScore] = useState<number>(0);
  const [whiteRemaining, setWhiteRemaining] = useState<number>(9);
  const [blackRemaining, setBlackRemaining] = useState<number>(9);
  const [queenState, setQueenState] = useState<
    'on_board' | 'pending_white' | 'pending_black' | 'covered_white' | 'covered_black'
  >('on_board');
  const [streak, setStreak] = useState<number>(0);
  const [shotsTaken, setShotsTaken] = useState<number>(0);
  const [turnMessage, setTurnMessage] = useState<string>('Drag striker to aim or press Auto-Aim');

  const [livePocketHit, setLivePocketHit] = useState(false);
  const [liveScratchRisk, setLiveScratchRisk] = useState(false);
  const [liveLockCount, setLiveLockCount] = useState(0);
  const [liveCutAngle, setLiveCutAngle] = useState<number | null>(null);
  const [undoCount, setUndoCount] = useState(0);

  const [modalState, setModalState] = useState<{
    title: string;
    subtitle: string;
    stats: Array<{ label: string; value: string }>;
    primaryLabel: string;
    onPrimary: () => void;
    secondaryLabel?: string;
    onSecondary?: () => void;
  } | null>(null);

  const discsRef = useRef<Disc[]>(createStandardRack());
  const particlesRef = useRef<Particle[]>([]);
  const historyRef = useRef<TurnSnapshot[]>([]);
  const shotPocketedRef = useRef<CoinKind[]>([]);
  const botTimerRef = useRef<number | null>(null);
  const autoPlayTimerRef = useRef<number | null>(null);
  const physicsRafRef = useRef<number | null>(null);
  const movingRef = useRef<boolean>(false);

  const latestRef = useRef({
    mode,
    opponent,
    currentPlayer,
    queenState,
    whiteScore,
    blackScore,
    streak,
    bestStreak,
    shotsTaken,
    activeChallengeId,
    completedChallenges,
    winsVsBot,
    settings,
  });
  latestRef.current = {
    mode,
    opponent,
    currentPlayer,
    queenState,
    whiteScore,
    blackScore,
    streak,
    bestStreak,
    shotsTaken,
    activeChallengeId,
    completedChallenges,
    winsVsBot,
    settings,
  };

  useEffect(() => {
    carromAudio.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    savePersisted({
      settings,
      muted,
      bestStreak,
      completedChallenges,
      winsVsBot,
    });
  }, [settings, muted, bestStreak, completedChallenges, winsVsBot]);

  const clearBotTimer = useCallback(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  }, []);

  const clearAutoPlayTimer = useCallback(() => {
    if (autoPlayTimerRef.current !== null) {
      window.clearTimeout(autoPlayTimerRef.current);
      autoPlayTimerRef.current = null;
    }
  }, []);

  // Keep body data-state in sync for accessibility & inspection
  useEffect(() => {
    document.body.dataset.state = turnPhase === 'gameover' || modalState ? 'gameover' : 'playing';
  }, [modalState, turnPhase]);

  const computeHintsForTurn = useCallback(
    (side: PlayerSide, targetMode: GameMode, targetQueenState: string, currentX?: number): ShotSolution[] => {
      const baselineY = getBaselineY(side);
      const st = latestRef.current.settings;
      const list = solveTopShots(discsRef.current, side, baselineY, {
        allowAny: targetMode !== 'classic',
        preferQueen: targetQueenState === 'on_board',
        currentStrikerX: currentX,
        maxResults: 3,
        verifyWithPhysics: true,
        magnetAssist: st.magnetAssist,
        magnetStrength: st.magnetStrength,
        includeKicks: true,
      });
      setHintSolutions(list);
      setSolutionIndex(0);
      return list;
    },
    []
  );

  const syncRemainingCounts = useCallback(() => {
    let w = 0;
    let b = 0;
    for (const d of discsRef.current) {
      if (d.pocketed) continue;
      if (d.kind === 'white') w++;
      if (d.kind === 'black') b++;
    }
    setWhiteRemaining(w);
    setBlackRemaining(b);
    return { w, b };
  }, []);

  const spawnPocketParticles = useCallback((x: number, y: number, kind: CoinKind) => {
    const color =
      kind === 'queen' ? '#EE5962' : kind === 'white' ? '#F8F3E6' : kind === 'black' ? '#E2B15F' : '#F87171';
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * 2 * i) / 16 + Math.random() * 0.25;
      const spd = 45 + Math.random() * 140;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.42 + Math.random() * 0.22,
        maxLife: 0.64,
        size: 2.5 + Math.random() * 2.5,
        color,
      });
    }
  }, []);

  const spawnImpactSparks = useCallback((x: number, y: number, intensity: number) => {
    const count = Math.round(3 + intensity * 5);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 85 * intensity;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.2 + Math.random() * 0.14,
        maxLife: 0.34,
        size: 2 + Math.random() * 1.5,
        color: '#FFF6E2',
      });
    }
  }, []);

  const returnCoinToCenter = useCallback((kind: 'white' | 'black' | 'queen') => {
    const id = `${kind}_ret_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    // Find nearest non-overlapping spot around center rosette
    let rx = CENTER;
    let ry = CENTER;
    const isClear = (x: number, y: number) =>
      discsRef.current.every(
        (d) => d.pocketed || Math.hypot(d.x - x, d.y - y) >= d.radius + COIN_RADIUS + 2
      );

    if (!isClear(rx, ry)) {
      outer: for (let ring = 1; ring <= 8; ring++) {
        const rad = ring * (COIN_RADIUS * 2 + 2);
        const steps = ring * 8;
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const tx = CENTER + Math.cos(a) * rad;
          const ty = CENTER + Math.sin(a) * rad;
          if (isClear(tx, ty)) {
            rx = tx;
            ry = ty;
            break outer;
          }
        }
      }
    }

    discsRef.current.push({
      id,
      kind,
      x: rx,
      y: ry,
      vx: 0,
      vy: 0,
      radius: COIN_RADIUS,
      mass: COIN_MASS,
      pocketed: false,
      pocketProgress: 0,
      rotation: 0,
    });
  }, []);

  const placeStrikerForTurn = useCallback((side: PlayerSide, preferredX?: number) => {
    const y = getBaselineY(side);
    let striker = discsRef.current.find((d) => d.kind === 'striker');
    const safeX = findNearestValidStrikerX(discsRef.current, preferredX ?? CENTER, y);
    if (!striker) {
      striker = createStriker(safeX, y);
      discsRef.current.push(striker);
    } else {
      striker.x = safeX;
      striker.y = y;
      striker.vx = 0;
      striker.vy = 0;
      striker.pocketed = false;
      striker.pocketProgress = 0;
      striker.pocketTarget = undefined;
      striker.radius = STRIKER_RADIUS;
      striker.mass = STRIKER_MASS;
    }
    setStrikerX(safeX);
    setAimAngle(side === 'white' ? -Math.PI / 2 : Math.PI / 2);
  }, []);

  const resetGame = useCallback(
    (nextMode?: GameMode, challengeId?: string) => {
      clearBotTimer();
      clearAutoPlayTimer();
      setAutoPlayActive(false);
      movingRef.current = false;
      if (physicsRafRef.current !== null) {
        cancelAnimationFrame(physicsRafRef.current);
        physicsRafRef.current = null;
      }

      const targetMode = nextMode ?? latestRef.current.mode;
      const targetChallengeId = challengeId ?? latestRef.current.activeChallengeId;
      particlesRef.current = [];
      historyRef.current = [];
      setUndoCount(0);
      setModalState(null);
      setActiveSolution(null);
      setWhiteScore(0);
      setBlackScore(0);
      setQueenState('on_board');
      setStreak(0);
      setShotsTaken(0);
      setCurrentPlayer('white');
      setTurnPhase('aiming');
      setAimPower(0.72);
      setAimAngle(-Math.PI / 2);

      let initialX = CENTER;
      if (targetMode === 'challenge') {
        const preset = CHALLENGE_PRESETS.find((c) => c.id === targetChallengeId) ?? CHALLENGE_PRESETS[0];
        discsRef.current = createChallengeDiscs(preset);
        initialX = preset.strikerX;
        setStrikerX(preset.strikerX);
        setTurnMessage(`Clear all white coins & Queen`);
      } else {
        discsRef.current = createStandardRack();
        setStrikerX(CENTER);
        setTurnMessage(
          targetMode === 'sandbox'
            ? 'Drag coins anywhere to craft trick shots'
            : 'Break shot ready — press Auto-Aim or Auto-Play'
        );
      }

      syncRemainingCounts();
      computeHintsForTurn('white', targetMode, 'on_board', initialX);
    },
    [clearAutoPlayTimer, clearBotTimer, computeHintsForTurn, syncRemainingCounts]
  );

  const fireShotRef = useRef<(angle: number, power: number, isBot?: boolean) => void>(() => {});

  const scheduleBotTurn = useCallback(() => {
    clearBotTimer();
    setTurnPhase('bot_thinking');
    setTurnMessage('Bot is lining up its shot...');

    botTimerRef.current = window.setTimeout(() => {
      const sol = solveBestShot(discsRef.current, 'black', getBaselineY('black'), {
        allowAny: false,
        preferQueen: latestRef.current.queenState === 'on_board',
        jitter: 0.022,
      });
      if (!sol) {
        setCurrentPlayer('white');
        placeStrikerForTurn('white');
        setTurnPhase('aiming');
        return;
      }
      placeStrikerForTurn('black', sol.strikerX);
      setAimAngle(sol.angle);
      setAimPower(sol.power);
      setTurnMessage(sol.isBank ? 'Bot plays a rail bank shot' : 'Bot takes the shot');

      botTimerRef.current = window.setTimeout(() => {
        fireShotRef.current(sol.angle, sol.power, true);
      }, 420);
    }, 620);
  }, [clearBotTimer, placeStrikerForTurn]);

  const resolveShot = useCallback(() => {
    const st = latestRef.current;
    const pocketed = shotPocketedRef.current;
    shotPocketedRef.current = [];

    const side = st.currentPlayer;
    const oppSide: PlayerSide = side === 'white' ? 'black' : 'white';
    const { w, b } = syncRemainingCounts();
    const queenOnBoard = discsRef.current.some((d) => !d.pocketed && d.kind === 'queen');

    const ownPocketed = pocketed.filter((k) => k === side).length;
    const oppPocketed = pocketed.filter((k) => k === oppSide).length;
    const queenPocketed = pocketed.includes('queen');
    const strikerFoul = pocketed.includes('striker');

    // SANDBOX MODE: limitless free experimentation
    if (st.mode === 'sandbox') {
      if (ownPocketed + oppPocketed + (queenPocketed ? 1 : 0) > 0) {
        const nextStreak = st.streak + 1;
        setStreak(nextStreak);
        if (nextStreak > st.bestStreak) setBestStreak(nextStreak);
        setTurnMessage(`Nice shot! ${pocketed.filter((k) => k !== 'striker').length} pocketed`);
      } else {
        setStreak(0);
        setTurnMessage('Slide striker or drag any coin to try again');
      }
      if (w === 0 && b === 0 && !queenOnBoard) {
        discsRef.current = createStandardRack();
        syncRemainingCounts();
        setTurnMessage('Board cleared — fresh rack loaded');
      } else {
        placeStrikerForTurn('white', strikerX);
      }
      setTurnPhase('aiming');
      return;
    }

    // CHALLENGE MODE: clear all white coins + Queen
    if (st.mode === 'challenge') {
      const preset = CHALLENGE_PRESETS.find((c) => c.id === st.activeChallengeId) ?? CHALLENGE_PRESETS[0];
      const remainingTargets = discsRef.current.filter(
        (d) => !d.pocketed && (d.kind === 'white' || d.kind === 'queen')
      ).length;

      if (strikerFoul) {
        setTurnMessage('Scratch! Keep striker out of corner pockets.');
      } else if (pocketed.some((k) => k === 'white' || k === 'queen')) {
        const nextStreak = st.streak + 1;
        setStreak(nextStreak);
        if (nextStreak > st.bestStreak) setBestStreak(nextStreak);
        setTurnMessage(`${remainingTargets} target${remainingTargets === 1 ? '' : 's'} remaining`);
      } else {
        setStreak(0);
        setTurnMessage(`Missed — ${remainingTargets} target${remainingTargets === 1 ? '' : 's'} left`);
      }

      if (remainingTargets === 0) {
        carromAudio.playVictory();
        const shots = st.shotsTaken;
        const idx = CHALLENGE_PRESETS.findIndex((c) => c.id === preset.id);
        const nextPreset = CHALLENGE_PRESETS[(idx + 1) % CHALLENGE_PRESETS.length];
        if (!st.completedChallenges.includes(preset.id)) {
          setCompletedChallenges([...st.completedChallenges, preset.id]);
        }
        setTurnPhase('gameover');
        setModalState({
          title: 'Challenge Cleared',
          subtitle: `You finished "${preset.title}" ${shots <= preset.parShots ? 'at or under par' : 'cleanly'}.`,
          stats: [
            { label: 'Shots taken', value: String(shots) },
            { label: 'Target par', value: String(preset.parShots) },
          ],
          primaryLabel: idx < CHALLENGE_PRESETS.length - 1 ? 'Next Challenge' : 'Replay Pack',
          onPrimary: () => {
            setActiveChallengeId(nextPreset.id);
            resetGame('challenge', nextPreset.id);
          },
          secondaryLabel: 'Retry',
          onSecondary: () => resetGame('challenge', preset.id),
        });
        return;
      }

      placeStrikerForTurn('white', strikerX);
      setTurnPhase('aiming');
      return;
    }

    // CLASSIC MATCH RULES (Queen + Cover + Foul Penalty + Continue Turn)
    let nextQueenState = st.queenState;
    let nextWhiteScore = st.whiteScore;
    let nextBlackScore = st.blackScore;
    let keepTurn = false;
    let note = '';

    // Foul penalty: pocketed striker returns one own coin to center
    if (strikerFoul) {
      note = `${side === 'white' ? 'White' : 'Black'} fouled (striker pocketed)`;
      if (side === 'white' && nextWhiteScore > 0) {
        nextWhiteScore -= 1;
        returnCoinToCenter('white');
      } else if (side === 'black' && nextBlackScore > 0) {
        nextBlackScore -= 1;
        returnCoinToCenter('black');
      }
      if (nextQueenState === `pending_${side}`) {
        nextQueenState = 'on_board';
        returnCoinToCenter('queen');
      }
      keepTurn = false;
      setStreak(0);
    } else {
      if (ownPocketed > 0) {
        keepTurn = true;
        if (side === 'white') nextWhiteScore += ownPocketed;
        else nextBlackScore += ownPocketed;
      }
      if (oppPocketed > 0) {
        if (oppSide === 'white') nextWhiteScore += oppPocketed;
        else nextBlackScore += oppPocketed;
      }

      // Queen capture & cover logic
      if (queenPocketed) {
        if (ownPocketed > 0) {
          nextQueenState = `covered_${side}`;
          if (side === 'white') nextWhiteScore += 3;
          else nextBlackScore += 3;
          keepTurn = true;
          note = 'Queen pocketed and covered (+3)!';
        } else {
          nextQueenState = `pending_${side}`;
          keepTurn = true;
          note = 'Queen down — pocket your coin to cover!';
        }
      } else if (nextQueenState === `pending_${side}`) {
        if (ownPocketed > 0) {
          nextQueenState = `covered_${side}`;
          if (side === 'white') nextWhiteScore += 3;
          else nextBlackScore += 3;
          note = 'Queen covered (+3)!';
        } else {
          nextQueenState = 'on_board';
          returnCoinToCenter('queen');
          note = 'Queen not covered — returned to center';
        }
      } else if (ownPocketed > 0) {
        note = `${side === 'white' ? 'White' : 'Black'} sinks ${ownPocketed} — shoot again`;
      } else {
        note = `${oppSide === 'white' ? 'White' : 'Black'} to play`;
      }

      if (side === 'white') {
        if (ownPocketed > 0 || queenPocketed) {
          const ns = st.streak + ownPocketed + (queenPocketed ? 1 : 0);
          setStreak(ns);
          if (ns > st.bestStreak) setBestStreak(ns);
        } else {
          setStreak(0);
        }
      }
    }

    setQueenState(nextQueenState);
    setWhiteScore(nextWhiteScore);
    setBlackScore(nextBlackScore);
    const updated = syncRemainingCounts();

    // Check match victory
    if (updated.w === 0 || updated.b === 0) {
      carromAudio.playVictory();
      const winner: PlayerSide = updated.w === 0 ? 'white' : 'black';
      if (winner === 'white' && st.opponent === 'bot') {
        setWinsVsBot(st.winsVsBot + 1);
      }
      setTurnPhase('gameover');
      setModalState({
        title: winner === 'white' ? 'White Wins' : st.opponent === 'bot' ? 'Bot Wins' : 'Black Wins',
        subtitle: `Match complete with ${Math.max(nextWhiteScore, nextBlackScore)} points on the board.`,
        stats: [
          { label: 'White score', value: String(nextWhiteScore) },
          { label: st.opponent === 'bot' ? 'Bot score' : 'Black score', value: String(nextBlackScore) },
        ],
        primaryLabel: 'Play Again',
        onPrimary: () => resetGame('classic'),
        secondaryLabel: 'Sandbox',
        onSecondary: () => {
          setMode('sandbox');
          resetGame('sandbox');
        },
      });
      return;
    }

    const nextPlayer = keepTurn ? side : oppSide;
    setCurrentPlayer(nextPlayer);
    setTurnMessage(note);
    placeStrikerForTurn(nextPlayer);

    if (nextPlayer === 'black' && st.opponent === 'bot') {
      scheduleBotTurn();
    } else {
      setTurnPhase('aiming');
    }
  }, [placeStrikerForTurn, resetGame, returnCoinToCenter, scheduleBotTurn, strikerX, syncRemainingCounts]);

  const startPhysicsLoop = useCallback(() => {
    movingRef.current = true;
    let lastTime = performance.now();
    let acc = 0;

    const tick = (now: number) => {
      const elapsed = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      acc += elapsed;

      let stillMoving = false;

      while (acc >= FIXED_DT) {
        const res = stepPhysics(
          discsRef.current,
          FIXED_DT,
          latestRef.current.settings.magnetAssist,
          latestRef.current.settings.magnetStrength,
          spawnPocketParticles,
          spawnImpactSparks
        );
        carromAudio.handleEvents(res.sounds);
        if (res.pocketedThisStep.length > 0) {
          shotPocketedRef.current.push(...res.pocketedThisStep);
        }
        stillMoving = res.anyMoving;
        acc -= FIXED_DT;
      }

      // Advance particle lifetimes
      const pts = particlesRef.current;
      for (let i = pts.length - 1; i >= 0; i--) {
        const p = pts[i];
        p.x += p.vx * elapsed;
        p.y += p.vy * elapsed;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= elapsed;
        if (p.life <= 0) pts.splice(i, 1);
      }

      if (stillMoving || particlesRef.current.length > 0) {
        if (!stillMoving && movingRef.current) {
          // Physics settled while a few sparkles fade out
          movingRef.current = false;
          resolveShot();
        }
        physicsRafRef.current = requestAnimationFrame(tick);
      } else {
        physicsRafRef.current = null;
        if (movingRef.current) {
          movingRef.current = false;
          resolveShot();
        }
      }
    };

    if (physicsRafRef.current !== null) cancelAnimationFrame(physicsRafRef.current);
    physicsRafRef.current = requestAnimationFrame(tick);
  }, [resolveShot, spawnImpactSparks, spawnPocketParticles]);

  const fireShot = useCallback(
    (angle: number, power: number, isBot = false) => {
      if (movingRef.current) return;
      const striker = discsRef.current.find((d) => d.kind === 'striker');
      if (!striker) return;

      // Push snapshot for Undo (skip bot turns to keep player undo crisp)
      if (!isBot) {
        historyRef.current.push({
          discs: cloneDiscs(discsRef.current),
          currentPlayer: latestRef.current.currentPlayer,
          whiteScore: latestRef.current.whiteScore,
          blackScore: latestRef.current.blackScore,
          queenState: latestRef.current.queenState,
          strikerX: striker.x,
          shotsTaken: latestRef.current.shotsTaken,
          streak: latestRef.current.streak,
        });
        if (historyRef.current.length > 25) historyRef.current.shift();
        setUndoCount(historyRef.current.length);
      }

      clearBotTimer();
      setActiveSolution(null);
      shotPocketedRef.current = [];
      setShotsTaken((n) => n + 1);

      const speed = speedFromPower(power);
      striker.vx = Math.cos(angle) * speed;
      striker.vy = Math.sin(angle) * speed;
      carromAudio.playShotRelease(power);
      setTurnPhase('moving');
      setTurnMessage(isBot ? 'Bot shot in play' : 'Shot in play...');
      startPhysicsLoop();
    },
    [clearBotTimer, startPhysicsLoop]
  );
  fireShotRef.current = fireShot;

  const applySolution = useCallback(
    (sol: ShotSolution, side: PlayerSide, idx = 0, playSound = true) => {
      placeStrikerForTurn(side, sol.strikerX);
      setAimAngle(sol.angle);
      setAimPower(sol.power);
      setActiveSolution(sol);
      setSolutionIndex(idx);
      if (playSound) carromAudio.playLockBeep();
      const label =
        sol.shotKind === 'break'
          ? `Break seam locked (${Math.round(sol.power * 100)}% power)`
          : sol.isKick
            ? `1-rail kick locked (${sol.confidence}% match)`
            : sol.isBank
              ? `1-rail bank locked (${sol.confidence}% match)`
              : `${sol.verifiedPocket ? 'Verified pocket lock' : `${Math.round(sol.cutAngleDeg)}° cut`} (${sol.confidence}%)`;
      setTurnMessage(label);
    },
    [placeStrikerForTurn]
  );

  const handleAutoAim = useCallback(() => {
    if (turnPhase !== 'aiming') return;
    const list = computeHintsForTurn(currentPlayer, mode, queenState, strikerX);
    if (list.length === 0) {
      setTurnMessage('No legal target found');
      return;
    }
    applySolution(list[0], currentPlayer, 0, true);
  }, [applySolution, computeHintsForTurn, currentPlayer, mode, queenState, strikerX, turnPhase]);

  const handleCycleTarget = useCallback(() => {
    if (turnPhase !== 'aiming') return;
    const list = hintSolutions.length > 0 ? hintSolutions : computeHintsForTurn(currentPlayer, mode, queenState, strikerX);
    if (list.length === 0) return;
    const nextIdx = activeSolution ? (solutionIndex + 1) % list.length : 0;
    applySolution(list[nextIdx], currentPlayer, nextIdx, true);
  }, [activeSolution, applySolution, computeHintsForTurn, currentPlayer, hintSolutions, mode, queenState, solutionIndex, strikerX, turnPhase]);

  const handleToggleAutoPlay = useCallback(() => {
    setAutoPlayActive((prev) => {
      const next = !prev;
      if (!next) {
        clearAutoPlayTimer();
        setTurnMessage('Auto-Play paused');
      } else {
        setTurnMessage('Auto-Play engaged — locking shot...');
      }
      return next;
    });
  }, [clearAutoPlayTimer]);

  // Compute initial ranked shot lines on first mount
  useEffect(() => {
    computeHintsForTurn('white', mode, queenState, CENTER);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recompute hints & optionally auto-lock or auto-fire whenever a human aiming turn starts
  useEffect(() => {
    clearAutoPlayTimer();
    if (turnPhase !== 'aiming' || modalState) {
      if (turnPhase === 'gameover' || modalState) {
        setAutoPlayActive(false);
      }
      return;
    }

    const list = computeHintsForTurn(currentPlayer, mode, queenState, strikerX);
    const shouldFire = autoPlayActive;
    const shouldLock = shouldFire || settings.autoLockOnTurn;

    if (!shouldLock || list.length === 0) return;

    const top = list[0];
    const lockDelay = shouldFire ? (settings.autoPlaySpeed === 'fast' ? 120 : 280) : 60;
    const fireDelay = settings.autoPlaySpeed === 'fast' ? 220 : 520;

    autoPlayTimerRef.current = window.setTimeout(() => {
      applySolution(top, currentPlayer, 0, shouldFire);
      if (shouldFire) {
        autoPlayTimerRef.current = window.setTimeout(() => {
          if (latestRef.current.mode === mode && !movingRef.current) {
            fireShotRef.current(top.angle, top.power, false);
          }
        }, fireDelay);
      }
    }, lockDelay);

    return () => clearAutoPlayTimer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlayActive, currentPlayer, modalState, mode, settings.autoLockOnTurn, settings.autoPlaySpeed, turnPhase]);

  const handleUndo = useCallback(() => {
    if (movingRef.current || historyRef.current.length === 0) return;
    clearBotTimer();
    clearAutoPlayTimer();
    setAutoPlayActive(false);
    const snap = historyRef.current.pop()!;
    discsRef.current = cloneDiscs(snap.discs);
    setCurrentPlayer(snap.currentPlayer);
    setWhiteScore(snap.whiteScore);
    setBlackScore(snap.blackScore);
    setQueenState(snap.queenState);
    setStrikerX(snap.strikerX);
    setShotsTaken(snap.shotsTaken);
    setStreak(snap.streak);
    setActiveSolution(null);
    setModalState(null);
    setTurnPhase('aiming');
    setUndoCount(historyRef.current.length);
    setTurnMessage('Reverted previous shot');
    syncRemainingCounts();
    computeHintsForTurn(snap.currentPlayer, latestRef.current.mode, snap.queenState, snap.strikerX);
  }, [clearAutoPlayTimer, clearBotTimer, computeHintsForTurn, syncRemainingCounts]);

  const handleStrikerMove = useCallback(
    (x: number) => {
      const baselineY = getBaselineY(currentPlayer);
      const validX = findNearestValidStrikerX(discsRef.current, x, baselineY);
      const striker = discsRef.current.find((d) => d.kind === 'striker');
      if (striker) {
        striker.x = validX;
        striker.y = baselineY;
      }
      setStrikerX(validX);
      setActiveSolution(null);
    },
    [currentPlayer]
  );

  const handleAimChange = useCallback((angle: number, power: number, clearSolution: boolean) => {
    setAimAngle(angle);
    setAimPower(power);
    if (clearSolution) setActiveSolution(null);
  }, []);

  const handleSandboxCoinMove = useCallback((coinId: string, x: number, y: number) => {
    const coin = discsRef.current.find((d) => d.id === coinId);
    if (!coin) return;
    coin.x = x;
    coin.y = y;
    coin.vx = 0;
    coin.vy = 0;
    setActiveSolution(null);
    computeHintsForTurn(currentPlayer, latestRef.current.mode, latestRef.current.queenState, strikerX);
  }, [computeHintsForTurn, currentPlayer, strikerX]);

  const handleLivePrediction = useCallback((pred: AimPrediction | null, lockCount: number) => {
    setLivePocketHit(pred?.impact?.coinHitsPocket != null);
    setLiveScratchRisk(Boolean(pred?.impact?.strikerScratchRisk));
    setLiveCutAngle(pred?.impact ? pred.impact.cutAngleDeg : null);
    setLiveLockCount(lockCount);
  }, []);

  const handleModeChange = useCallback(
    (nextMode: GameMode) => {
      setMode(nextMode);
      resetGame(nextMode);
    },
    [resetGame]
  );

  const handleOpponentChange = useCallback(
    (opp: OpponentMode) => {
      setOpponent(opp);
      if (opp === 'local2p' && turnPhase === 'bot_thinking') {
        clearBotTimer();
        setTurnPhase('aiming');
        setTurnMessage('Black to play');
      }
    },
    [clearBotTimer, turnPhase]
  );

  const handleSelectChallenge = useCallback(
    (id: string) => {
      setActiveChallengeId(id);
      setMode('challenge');
      resetGame('challenge', id);
    },
    [resetGame]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key === 'a') {
        e.preventDefault();
        handleAutoAim();
      } else if (key === 't') {
        e.preventDefault();
        handleToggleAutoPlay();
      } else if (key === 'tab' && turnPhase === 'aiming' && !modalState) {
        e.preventDefault();
        handleCycleTarget();
      } else if (key === ' ' && turnPhase === 'aiming' && !modalState) {
        e.preventDefault();
        fireShot(aimAngle, aimPower);
      } else if (key === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (key === 'r') {
        e.preventDefault();
        resetGame();
      } else if (key === 'arrowleft' && turnPhase === 'aiming') {
        e.preventDefault();
        handleStrikerMove(strikerX - 10);
      } else if (key === 'arrowright' && turnPhase === 'aiming') {
        e.preventDefault();
        handleStrikerMove(strikerX + 10);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    aimAngle,
    aimPower,
    fireShot,
    handleAutoAim,
    handleCycleTarget,
    handleStrikerMove,
    handleToggleAutoPlay,
    handleUndo,
    modalState,
    resetGame,
    strikerX,
    turnPhase,
  ]);

  // Cleanup animation loop on unmount
  useEffect(() => {
    return () => {
      clearBotTimer();
      clearAutoPlayTimer();
      if (physicsRafRef.current !== null) cancelAnimationFrame(physicsRafRef.current);
    };
  }, [clearAutoPlayTimer, clearBotTimer]);

  const canAim = turnPhase === 'aiming' && !modalState;

  return (
    <div className="min-h-screen bg-[#16110D] text-[#F5EFE6] flex flex-col">
      {/* Clean single-row header */}
      <header className="w-full max-w-[1260px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6 border-b border-white/8 shrink-0">
        <span className="font-display text-lg font-semibold tracking-tight text-[#F5EFE6] whitespace-nowrap shrink-0">
          Carrom Aim Master
        </span>

        <nav className="hidden sm:flex items-center gap-5 text-xs text-[#9E9285]">
          <span className="whitespace-nowrap">A Auto-Aim</span>
          <span aria-hidden="true" className="text-white/15">·</span>
          <span className="whitespace-nowrap">T Auto-Play</span>
          <span aria-hidden="true" className="text-white/15">·</span>
          <span className="whitespace-nowrap">Tab Next Target</span>
          <span aria-hidden="true" className="text-white/15">·</span>
          <span className="whitespace-nowrap">Space Fire</span>
        </nav>

        <button
          type="button"
          onClick={() => resetGame()}
          className="px-4 py-2 rounded-lg bg-[#2A2018] border border-white/10 text-xs font-semibold text-[#F5EFE6] hover:bg-[#36291F] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#E2B15F]"
        >
          New Rack
        </button>
      </header>

      {/* Main viewport workspace */}
      <main className="flex-1 w-full max-w-[1260px] mx-auto px-4 sm:px-6 py-5 lg:py-6 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6 lg:gap-8">
        {/* Dominant Board Column */}
        <section className="w-full max-w-[680px] lg:max-w-none lg:flex-1 lg:max-h-[calc(100vh-132px)] flex flex-col items-center gap-3.5">
          <div className="w-full max-w-[min(680px,calc(100vh-178px))]">
            <CarromCanvas
              discsRef={discsRef}
              particlesRef={particlesRef}
              mode={mode}
              currentPlayer={currentPlayer}
              canAim={canAim}
              aimAngle={aimAngle}
              aimPower={aimPower}
              hintSolutions={hintSolutions}
              activeSolution={activeSolution}
              autoPlayActive={autoPlayActive}
              settings={settings}
              onAimChange={handleAimChange}
              onStrikerMove={handleStrikerMove}
              onFireShot={fireShot}
              onSandboxCoinMove={handleSandboxCoinMove}
              onLivePrediction={handleLivePrediction}
            />
          </div>

          {/* Tactile Striker Baseline Slide Bar */}
          <div className="w-full max-w-[min(680px,calc(100vh-178px))] px-4 py-2.5 bg-[#1F1813] border border-white/10 rounded-xl flex items-center gap-4">
            <label htmlFor="baseline-slider" className="text-xs font-medium text-[#B5A899] whitespace-nowrap shrink-0">
              Striker position
            </label>
            <input
              id="baseline-slider"
              type="range"
              min={BASELINE_MIN_X}
              max={BASELINE_MAX_X}
              step={1}
              value={Math.round(strikerX)}
              disabled={!canAim}
              onChange={(e) => handleStrikerMove(Number(e.target.value))}
              className="flex-1 carrom-slider disabled:opacity-40"
            />
            <span className="font-mono tabular-nums text-[11px] text-[#8E8275] w-10 text-right shrink-0">
              {Math.round(((strikerX - BASELINE_MIN_X) / (BASELINE_MAX_X - BASELINE_MIN_X)) * 100)}%
            </span>
          </div>
        </section>

        {/* Right Control Sidebar */}
        <ControlPanel
          mode={mode}
          onModeChange={handleModeChange}
          opponent={opponent}
          onOpponentChange={handleOpponentChange}
          currentPlayer={currentPlayer}
          whiteRemaining={whiteRemaining}
          blackRemaining={blackRemaining}
          whiteScore={whiteScore}
          blackScore={blackScore}
          queenState={queenState}
          turnMessage={turnMessage}
          streak={streak}
          bestStreak={bestStreak}
          canAim={canAim}
          canUndo={undoCount > 0 && turnPhase === 'aiming'}
          aimPower={aimPower}
          onPowerChange={(p) => {
            setAimPower(p);
            setActiveSolution(null);
          }}
          settings={settings}
          onSettingsChange={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          activeSolution={activeSolution}
          solutionIndex={solutionIndex}
          solutionCount={hintSolutions.length}
          autoPlayActive={autoPlayActive}
          onToggleAutoPlay={handleToggleAutoPlay}
          onCycleTarget={handleCycleTarget}
          livePocketHit={livePocketHit}
          liveScratchRisk={liveScratchRisk}
          liveLockCount={liveLockCount}
          liveCutAngle={liveCutAngle}
          onAutoAim={handleAutoAim}
          onFireClick={() => fireShot(aimAngle, aimPower)}
          onUndo={handleUndo}
          onReset={() => resetGame()}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          challenges={CHALLENGE_PRESETS}
          activeChallengeId={activeChallengeId}
          completedChallenges={completedChallenges}
          shotsTaken={shotsTaken}
          onSelectChallenge={handleSelectChallenge}
        />
      </main>

      {modalState && <OverlayModal {...modalState} />}
    </div>
  );
}
