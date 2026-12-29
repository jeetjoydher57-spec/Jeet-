import { ArrowRight, RotateCcw } from 'lucide-react';

interface OverlayModalProps {
  title: string;
  subtitle: string;
  stats: Array<{ label: string; value: string }>;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

export function OverlayModal({
  title,
  subtitle,
  stats,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
}: OverlayModalProps) {
  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-[#211914] border border-white/12 rounded-[18px] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.72)] flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <h2 className="font-display text-2xl font-semibold text-[#F5EFE6] tracking-tight">
            {title}
          </h2>
          <p className="text-sm text-[#B5A899] leading-relaxed">
            {subtitle}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 py-3.5 border-y border-white/10">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col gap-0.5">
              <span className="text-[11px] text-[#8E8275]">{s.label}</span>
              <span className="font-mono tabular-nums text-lg font-semibold text-[#F5EFE6]">
                {s.value}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2.5">
          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-medium text-[#C7BBAE] hover:bg-white/8 hover:text-[#F5EFE6] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>{secondaryLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onPrimary}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#E2B15F] text-[#1A120C] text-xs font-semibold hover:bg-[#ECC27A] transition-colors whitespace-nowrap shrink-0"
          >
            <span>{primaryLabel}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
