import { Crosshair, Play, RotateCcw, SkipForward, Square, Undo2, Volume2, VolumeX, Zap } from 'lucide-react';
import type {
  AimAssistSettings,
  ChallengePreset,
  GameMode,
  LaserMode,
  OpponentMode,
  PlayerSide,
  ShotSolution,
} from '../game/types';

interface ControlPanelProps {
  mode: GameMode;
  onModeChange: (mode: GameMode) => void;
  opponent: OpponentMode;
  onOpponentChange: (opp: OpponentMode) => void;
  currentPlayer: PlayerSide;
  whiteRemaining: number;
  blackRemaining: number;
  whiteScore: number;
  blackScore: number;
  queenState: 'on_board' | 'pending_white' | 'pending_black' | 'covered_white' | 'covered_black';
  turnMessage: string;
  streak: number;
  bestStreak: number;
  canAim: boolean;
  canUndo: boolean;
  aimPower: number;
  onPowerChange: (power: number) => void;
  settings: AimAssistSettings;
  onSettingsChange: (patch: Partial<AimAssistSettings>) => void;
  activeSolution: ShotSolution | null;
  solutionIndex: number;
  solutionCount: number;
  autoPlayActive: boolean;
  onToggleAutoPlay: () => void;
  onCycleTarget: () => void;
  livePocketHit: boolean;
  liveScratchRisk: boolean;
  liveLockCount: number;
  liveCutAngle: number | null;
  onAutoAim: () => void;
  onFireClick: () => void;
  onUndo: () => void;
  onReset: () => void;
  muted: boolean;
  onToggleMute: () => void;
  challenges: ChallengePreset[];
  activeChallengeId: string;
  completedChallenges: string[];
  shotsTaken: number;
  onSelectChallenge: (id: string) => void;
}

const LASER_OPTIONS: Array<{ value: LaserMode; label: string }> = [
  { value: 'off', label: 'Off' },
  { value: 'short', label: 'Short' },
  { value: 'bank', label: 'Bank' },
  { value: 'pro', label: 'Pro' },
];

export function ControlPanel({
  mode,
  onModeChange,
  opponent,
  onOpponentChange,
  currentPlayer,
  whiteRemaining,
  blackRemaining,
  whiteScore,
  blackScore,
  queenState,
  turnMessage,
  streak,
  bestStreak,
  canAim,
  canUndo,
  aimPower,
  onPowerChange,
  settings,
  onSettingsChange,
  activeSolution,
  solutionIndex,
  solutionCount,
  autoPlayActive,
  onToggleAutoPlay,
  onCycleTarget,
  livePocketHit,
  liveScratchRisk,
  liveLockCount,
  liveCutAngle,
  onAutoAim,
  onFireClick,
  onUndo,
  onReset,
  muted,
  onToggleMute,
  challenges,
  activeChallengeId,
  completedChallenges,
  shotsTaken,
  onSelectChallenge,
}: ControlPanelProps) {
  const activeChallenge = challenges.find((c) => c.id === activeChallengeId) ?? challenges[0];

  const queenLabel =
    queenState === 'on_board'
      ? 'Queen on board'
      : queenState === 'pending_white'
        ? 'White must cover Queen'
        : queenState === 'pending_black'
          ? 'Black must cover Queen'
          : queenState === 'covered_white'
            ? 'Queen covered by White'
            : 'Queen covered by Black';

  return (
    <aside className="w-full lg:w-[356px] shrink-0 bg-[#1F1813] border border-white/10 rounded-[18px] p-4 flex flex-col gap-3.5 lg:max-h-[calc(100vh-92px)] lg:overflow-y-auto slim-scroll">
      {/* Mode selector */}
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#140F0C] rounded-lg">
          {([
            { id: 'classic', label: 'Classic' },
            { id: 'sandbox', label: 'Sandbox' },
            { id: 'challenge', label: 'Challenges' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onModeChange(tab.id)}
              className={`px-2 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#E2B15F] ${
                mode === tab.id
                  ? 'bg-[#2E231B] text-[#F5EFE6] shadow-sm'
                  : 'text-[#A79B8E] hover:text-[#F5EFE6]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Classic match state */}
        {mode === 'classic' && (
          <div className="pt-2 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3 pb-3 border-b border-white/8">
              <div className="flex flex-col gap-0.5">
                <span className={`text-xs font-medium ${currentPlayer === 'white' ? 'text-[#E2B15F]' : 'text-[#A79B8E]'}`}>
                  White{currentPlayer === 'white' ? ' · Turn' : ''}
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="font-mono tabular-nums text-2xl font-semibold text-[#F5EFE6]">
                    {whiteScore}
                  </span>
                  <span className="text-xs text-[#8E8275] font-mono tabular-nums">
                    {whiteRemaining} left
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-0.5 text-right">
                <span className={`text-xs font-medium ${currentPlayer === 'black' ? 'text-[#E2B15F]' : 'text-[#A79B8E]'}`}>
                  {opponent === 'bot' ? 'Bot' : 'Black'}{currentPlayer === 'black' ? ' · Turn' : ''}
                </span>
                <div className="flex items-baseline justify-end gap-2">
                  <span className="text-xs text-[#8E8275] font-mono tabular-nums">
                    {blackRemaining} left
                  </span>
                  <span className="font-mono tabular-nums text-2xl font-semibold text-[#F5EFE6]">
                    {blackScore}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-[#B5A899]">
              <span>{queenLabel}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onOpponentChange('bot')}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    opponent === 'bot' ? 'bg-white/10 text-[#F5EFE6]' : 'text-[#8E8275] hover:text-[#F5EFE6]'
                  }`}
                >
                  vs Bot
                </button>
                <button
                  type="button"
                  onClick={() => onOpponentChange('local2p')}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    opponent === 'local2p' ? 'bg-white/10 text-[#F5EFE6]' : 'text-[#8E8275] hover:text-[#F5EFE6]'
                  }`}
                >
                  2P Local
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Sandbox summary */}
        {mode === 'sandbox' && (
          <div className="pt-1 pb-3 border-b border-white/8 text-xs leading-relaxed text-[#B5A899]">
            Drag any coin to reposition it on the wood. Slide the striker along the baseline and test bank angles with full laser paths.
          </div>
        )}

        {/* Challenge selector */}
        {mode === 'challenge' && (
          <div className="pt-1 pb-3 border-b border-white/8 flex flex-col gap-2">
            <div className="flex flex-col gap-1">
              {challenges.map((c, idx) => {
                const isActive = c.id === activeChallengeId;
                const isDone = completedChallenges.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectChallenge(c.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-left text-xs transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#2E231B] text-[#F5EFE6]'
                        : 'text-[#A79B8E] hover:bg-white/5 hover:text-[#F5EFE6]'
                    }`}
                  >
                    <span className="truncate">
                      {idx + 1}. {c.title}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] shrink-0 ml-2 text-[#8E8275]">
                      {isDone ? 'Cleared' : `Par ${c.parShots}`}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="text-xs text-[#B5A899] leading-snug pt-1">
              {activeChallenge.hint}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#8E8275]">
              Shots {shotsTaken} / Par {activeChallenge.parShots}
            </div>
          </div>
        )}
      </div>

      {/* Live shot feedback + Primary Auto-Aim & Fire Actions */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 text-xs min-h-[18px]">
          <span className="text-[#D8CCC0] truncate">{turnMessage}</span>
          {livePocketHit ? (
            <span className="font-mono tabular-nums text-[#34D399] font-medium shrink-0">
              Pocket Lock
            </span>
          ) : liveScratchRisk ? (
            <span className="font-mono tabular-nums text-[#F87171] font-medium shrink-0">
              Scratch Risk
            </span>
          ) : liveCutAngle !== null ? (
            <span className="font-mono tabular-nums text-[#A79B8E] shrink-0">
              Cut {Math.round(liveCutAngle)}°
            </span>
          ) : liveLockCount > 0 ? (
            <span className="font-mono tabular-nums text-[#E2B15F] shrink-0">
              {liveLockCount} open
            </span>
          ) : null}
        </div>

        {/* Shot Power Slider */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="shot-power" className="text-[#B5A899]">
              Shot power
            </label>
            <span className="font-mono tabular-nums text-[#F5EFE6]">
              {Math.round(aimPower * 100)}%
            </span>
          </div>
          <input
            id="shot-power"
            type="range"
            min={16}
            max={100}
            step={1}
            value={Math.round(aimPower * 100)}
            onChange={(e) => onPowerChange(Number(e.target.value) / 100)}
            className="w-full carrom-slider"
          />
        </div>

        {/* Action buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!canAim}
            onClick={onAutoAim}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#2E231B] border border-[#E2B15F]/40 text-[#E2B15F] text-xs font-semibold hover:bg-[#3A2C21] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#E2B15F]"
          >
            <Crosshair className="w-3.5 h-3.5 shrink-0" />
            <span>Auto-Aim</span>
          </button>
          <button
            type="button"
            disabled={!canAim}
            onClick={onFireClick}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#E2B15F] text-[#1A120C] text-xs font-semibold hover:bg-[#ECC27A] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#F5EFE6]"
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>Fire Shot</span>
          </button>
        </div>

        {/* Auto-Play & Cycle Target row */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onToggleAutoPlay}
            aria-pressed={autoPlayActive}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#34D399] ${
              autoPlayActive
                ? 'bg-[#065F46] border border-[#34D399]/60 text-[#ECFDF5] hover:bg-[#047857]'
                : 'bg-[#182420] border border-[#10B981]/35 text-[#34D399] hover:bg-[#1F312B]'
            }`}
          >
            {autoPlayActive ? (
              <>
                <Square className="w-3 h-3 fill-current shrink-0" />
                <span>Stop Auto-Play</span>
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>Auto-Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!canAim || solutionCount < 2}
            onClick={onCycleTarget}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1A1410] border border-white/10 text-[#D8CCC0] text-xs font-medium hover:bg-[#2A2018] hover:text-[#F5EFE6] disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#E2B15F]"
          >
            <SkipForward className="w-3.5 h-3.5 shrink-0" />
            <span>
              Next Target{solutionCount > 1 ? ` (${solutionIndex + 1}/${solutionCount})` : ''}
            </span>
          </button>
        </div>

        {activeSolution && (
          <div className="text-[11px] font-mono tabular-nums text-[#B5A899] flex items-center justify-between pt-0.5">
            <span>
              {activeSolution.shotKind === 'break'
                ? 'Power seam break'
                : activeSolution.isKick
                  ? '1-Rail kick locked'
                  : activeSolution.isBank
                    ? '1-Rail bank locked'
                    : activeSolution.shotKind === 'queen'
                      ? 'Queen shot locked'
                      : 'Direct cut locked'}
              {activeSolution.verifiedPocket ? ' · Verified' : ''}
            </span>
            <span className={activeSolution.verifiedPocket ? 'text-[#34D399]' : 'text-[#E2B15F]'}>
              {activeSolution.confidence}% match
            </span>
          </div>
        )}
      </div>

      {/* Pro Aim Assist Controls */}
      <div className="pt-3 border-t border-white/8 flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-sm font-semibold text-[#F5EFE6]">
            Aim Guide Tools
          </h2>
          <span className="text-[11px] text-[#8E8275] font-mono tabular-nums">
            Streak {streak} · Best {bestStreak}
          </span>
        </div>

        {/* Laser Path segmented control */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#C7BBAE] whitespace-nowrap">Laser line</span>
          <div className="grid grid-cols-4 gap-0.5 p-0.5 bg-[#140F0C] rounded-md">
            {LASER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSettingsChange({ laserMode: opt.value })}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  settings.laserMode === opt.value
                    ? 'bg-[#0E7C6B] text-[#F5EFE6]'
                    : 'text-[#9B8F83] hover:text-[#F5EFE6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Auto-Play speed */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#C7BBAE] whitespace-nowrap">Auto-play pace</span>
          <div className="grid grid-cols-2 gap-0.5 p-0.5 bg-[#140F0C] rounded-md">
            {([
              { value: 'normal', label: 'Normal' },
              { value: 'fast', label: 'Fast' },
            ] as const).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSettingsChange({ autoPlaySpeed: opt.value })}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  settings.autoPlaySpeed === opt.value
                    ? 'bg-[#2E231B] text-[#E2B15F]'
                    : 'text-[#9B8F83] hover:text-[#F5EFE6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Clean toggle rows */}
        <ToggleRow
          label="Show all open shots"
          description="Marks top 3 ranked pocket paths on board"
          checked={settings.showAllLines}
          onChange={(showAllLines) => onSettingsChange({ showAllLines })}
        />

        <ToggleRow
          label="Snap aim to pocket"
          description="Locks manual laser onto nearby pocket cuts"
          checked={settings.aimSnap}
          onChange={(aimSnap) => onSettingsChange({ aimSnap })}
        />

        <ToggleRow
          label="Auto-lock every turn"
          description="Pre-aims the best shot when your turn starts"
          checked={settings.autoLockOnTurn}
          onChange={(autoLockOnTurn) => onSettingsChange({ autoLockOnTurn })}
        />

        <ToggleRow
          label="Ghost ball & cut line"
          description="Target coin path and striker deflection"
          checked={settings.ghostBall}
          onChange={(ghostBall) => onSettingsChange({ ghostBall })}
        />

        <ToggleRow
          label="Pocket lock highlights"
          description="Marks open coins from current baseline"
          checked={settings.pocketLock}
          onChange={(pocketLock) => onSettingsChange({ pocketLock })}
        />

        <ToggleRow
          label="Magnet pocket assist"
          description="Curves near-miss coins into corners"
          checked={settings.magnetAssist}
          onChange={(magnetAssist) => onSettingsChange({ magnetAssist })}
        />

        {settings.magnetAssist && (
          <div className="flex flex-col gap-1 pl-0.5">
            <div className="flex items-center justify-between text-[11px] text-[#A79B8E]">
              <span>Magnet pull strength</span>
              <span className="font-mono tabular-nums">{settings.magnetStrength}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              step={5}
              value={settings.magnetStrength}
              onChange={(e) => onSettingsChange({ magnetStrength: Number(e.target.value) })}
              className="w-full carrom-slider"
            />
          </div>
        )}
      </div>

      {/* Utilities */}
      <div className="pt-2.5 border-t border-white/8 flex items-center justify-between gap-2 mt-auto">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-md text-xs text-[#C7BBAE] hover:bg-white/8 hover:text-[#F5EFE6] disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5 shrink-0" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-md text-xs text-[#C7BBAE] hover:bg-white/8 hover:text-[#F5EFE6] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Reset</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
          className="p-2 rounded-md text-[#C7BBAE] hover:bg-white/8 hover:text-[#F5EFE6] transition-colors shrink-0"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>
    </aside>
  );
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}

function ToggleRow({ label, description, checked, onChange }: ToggleRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 text-left group focus-visible:outline-2 focus-visible:outline-[#E2B15F] rounded-md py-0.5"
    >
      <div className="min-w-0">
        <div className="text-xs font-medium text-[#E9DFD4] group-hover:text-white transition-colors">
          {label}
        </div>
        <div className="text-[11px] text-[#8E8275] leading-snug">
          {description}
        </div>
      </div>
      <span
        className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
          checked ? 'bg-[#0E7C6B]' : 'bg-white/12'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#F5EFE6] shadow-sm transition-transform duration-150 ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}
