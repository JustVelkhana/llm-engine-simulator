import React from 'react';
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';

export type Lang = 'zh' | 'en';

interface PlaybackControlsProps {
  currentStep: number;
  maxStep: number;
  isPlaying: boolean;
  speedMs: number;
  onTogglePlay: () => void;
  onStepChange: (step: number) => void;
  onReset: () => void;
  onSpeedChange: (ms: number) => void;
  lang: Lang;
}

export const PlaybackControls: React.FC<PlaybackControlsProps> = ({
  currentStep,
  maxStep,
  isPlaying,
  speedMs,
  onTogglePlay,
  onStepChange,
  onReset,
  onSpeedChange,
  lang,
}) => {
  const safeMax = Math.max(0, maxStep);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onReset}
          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          title={lang === 'zh' ? '重置' : 'Reset'}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onStepChange(Math.max(0, currentStep - 1))}
          disabled={currentStep <= 0}
          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
          title={lang === 'zh' ? '上一步' : 'Prev Step'}
        >
          <SkipBack className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onTogglePlay}
          className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {isPlaying
            ? lang === 'zh'
              ? '暂停'
              : 'Pause'
            : currentStep >= safeMax
            ? lang === 'zh'
              ? '重播'
              : 'Replay'
            : lang === 'zh'
            ? '播放'
            : 'Play'}
        </button>
        <button
          type="button"
          onClick={() => onStepChange(Math.min(safeMax, currentStep + 1))}
          disabled={currentStep >= safeMax}
          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
          title={lang === 'zh' ? '下一步' : 'Next Step'}
        >
          <SkipForward className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrubber */}
      <div className="flex min-w-[180px] flex-1 items-center gap-2.5">
        <span className="text-[11px] font-medium text-slate-500 tabular-nums">
          Step {currentStep} / {safeMax}
        </span>
        <input
          type="range"
          min={0}
          max={safeMax}
          value={Math.min(currentStep, safeMax)}
          onChange={(e) => onStepChange(parseInt(e.target.value, 10) || 0)}
          className="h-1.5 flex-1 cursor-pointer accent-blue-600"
        />
      </div>

      {/* Speed selector */}
      <div className="flex items-center gap-1 text-[11px]">
        <span className="text-slate-400">{lang === 'zh' ? '倍速' : 'Speed'}:</span>
        {[
          { label: '0.5×', ms: 900 },
          { label: '1×', ms: 480 },
          { label: '2×', ms: 240 },
          { label: '4×', ms: 110 },
        ].map((opt) => (
          <button
            key={opt.label}
            type="button"
            onClick={() => onSpeedChange(opt.ms)}
            className={`rounded-md px-2 py-0.5 font-medium transition ${
              speedMs === opt.ms
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
};
