import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Plus, ShieldCheck } from 'lucide-react';
import {
  CHUNKED_PRESETS,
  ChunkedPromptArrival,
  simulateChunkedPrefill,
} from '../sim/chunkedPrefillSim';
import { Lang, PlaybackControls } from './PlaybackControls';

interface ChunkedPrefillViewProps {
  lang: Lang;
}

export const ChunkedPrefillView: React.FC<ChunkedPrefillViewProps> = ({ lang }) => {
  const [presetId, setPresetId] = useState(CHUNKED_PRESETS[0].id);
  const [activeDecodeUsers, setActiveDecodeUsers] = useState(CHUNKED_PRESETS[0].activeDecodeUsers);
  const [tokenBudget, setTokenBudget] = useState(CHUNKED_PRESETS[0].tokenBudget);
  const [tpotSlaMs, setTpotSlaMs] = useState(CHUNKED_PRESETS[0].tpotSlaMs);
  const [arrivals, setArrivals] = useState<ChunkedPromptArrival[]>(CHUNKED_PRESETS[0].arrivals);
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(380);

  const preset = useMemo(
    () => CHUNKED_PRESETS.find((p) => p.id === presetId) ?? CHUNKED_PRESETS[0],
    [presetId]
  );

  const cmp = useMemo(
    () =>
      simulateChunkedPrefill(
        activeDecodeUsers,
        preset.totalDecodeSteps,
        tokenBudget,
        tpotSlaMs,
        arrivals
      ),
    [activeDecodeUsers, preset.totalDecodeSteps, tokenBudget, tpotSlaMs, arrivals]
  );

  const maxStep = Math.max(
    0,
    Math.max(cmp.standardRun.steps.length, cmp.chunkedRun.steps.length) - 1
  );

  useEffect(() => {
    if (!isPlaying) return;
    if (currentStep >= maxStep) {
      setIsPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setCurrentStep((s) => Math.min(maxStep, s + 1)), speedMs);
    return () => window.clearTimeout(t);
  }, [isPlaying, currentStep, maxStep, speedMs]);

  const loadPreset = (id: string) => {
    const found = CHUNKED_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(id);
    setActiveDecodeUsers(found.activeDecodeUsers);
    setTokenBudget(found.tokenBudget);
    setTpotSlaMs(found.tpotSlaMs);
    setArrivals(found.arrivals);
    setCurrentStep(0);
    setIsPlaying(false);
  };

  const injectLongPrompt = () => {
    const nextIdx = arrivals.length + 1;
    const nextStep = Math.min(preset.totalDecodeSteps - 4, Math.max(2, currentStep + 1));
    setArrivals((prev) => [
      ...prev,
      {
        id: `P${nextIdx}`,
        label: `Prompt-${nextIdx} (4K)`,
        arrivalStep: nextStep,
        promptTokens: 4096,
        color: '#0891b2',
      },
    ]);
  };

  // SVG ITL Time-Series Geometry
  const width = 720;
  const height = 250;
  const pad = { top: 22, right: 24, bottom: 34, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const totalXSteps = Math.max(1, maxStep);
  const maxY = Math.max(
    tpotSlaMs * 1.6,
    cmp.standardRun.maxItlMs * 1.12,
    cmp.chunkedRun.maxItlMs * 1.2,
    100
  );

  const toX = (stepIdx: number) => pad.left + (stepIdx / totalXSteps) * plotW;
  const toY = (ms: number) => pad.top + plotH - (Math.min(maxY, Math.max(0, ms)) / maxY) * plotH;

  const stdPoints = cmp.standardRun.steps
    .slice(0, currentStep + 1)
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(s.decodeItlMs).toFixed(1)}`)
    .join(' ');
  const chkPoints = cmp.chunkedRun.steps
    .slice(0, currentStep + 1)
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(s.decodeItlMs).toFixed(1)}`)
    .join(' ');

  const stdCur = cmp.standardRun.steps[Math.min(currentStep, cmp.standardRun.steps.length - 1)];
  const chkCur = cmp.chunkedRun.steps[Math.min(currentStep, cmp.chunkedRun.steps.length - 1)];

  return (
    <div className="space-y-4">
      {/* Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-400">{lang === 'zh' ? '场景:' : 'Scenario:'}</span>
          {CHUNKED_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => loadPreset(p.id)}
              title={lang === 'zh' ? p.descZh : p.descEn}
              className={`rounded-full border px-3 py-1 text-xs transition ${
                presetId === p.id
                  ? 'border-blue-300 bg-blue-50 font-medium text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {lang === 'zh' ? p.labelZh : p.labelEn}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
            <span className="text-slate-500">Token Budget</span>
            <select
              value={tokenBudget}
              onChange={(e) => setTokenBudget(Number(e.target.value))}
              className="bg-transparent font-semibold text-blue-700 outline-none"
            >
              {[256, 384, 512, 768, 1024, 2048].map((b) => (
                <option key={b} value={b}>
                  {b} tok
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
            <span className="text-slate-500">TPOT SLA</span>
            <select
              value={tpotSlaMs}
              onChange={(e) => setTpotSlaMs(Number(e.target.value))}
              className="bg-transparent font-semibold text-slate-900 outline-none"
            >
              {[30, 40, 45, 55, 70].map((ms) => (
                <option key={ms} value={ms}>
                  {ms} ms
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={injectLongPrompt}
            className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 font-medium text-rose-700 hover:bg-rose-100"
          >
            <Plus className="h-3.5 w-3.5" />
            {lang === 'zh' ? '注入 4K 长提示' : '+ Inject 4K Prompt'}
          </button>
        </div>
      </div>

      {/* Playback */}
      <PlaybackControls
        currentStep={currentStep}
        maxStep={maxStep}
        isPlaying={isPlaying}
        speedMs={speedMs}
        onTogglePlay={() => {
          if (currentStep >= maxStep) {
            setCurrentStep(0);
            setIsPlaying(true);
          } else {
            setIsPlaying((p) => !p);
          }
        }}
        onStepChange={(s) => {
          setIsPlaying(false);
          setCurrentStep(s);
        }}
        onReset={() => {
          setIsPlaying(false);
          setCurrentStep(0);
        }}
        onSpeedChange={setSpeedMs}
        lang={lang}
      />

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
          <div className="text-[11px] text-emerald-700">
            {lang === 'zh' ? 'Decode 最大卡顿尖峰削峰' : 'Max Decode Stall Cut'}
          </div>
          <div className="mt-1 flex items-baseline gap-1 text-2xl font-bold text-emerald-900 tabular-nums">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            -{cmp.maxItlReductionPct.toFixed(0)}%
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-700 tabular-nums">
            {cmp.standardRun.maxItlMs.toFixed(0)}ms → {cmp.chunkedRun.maxItlMs.toFixed(0)}ms
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? 'P99 单 Token 延迟 (ITL)' : 'P99 Inter-Token Latency'}
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums">
            <span className="text-blue-600">{cmp.chunkedRun.p99ItlMs.toFixed(0)}ms</span>
            <span className="mx-1.5 text-sm font-normal text-slate-400">vs</span>
            <span className="text-rose-600">{cmp.standardRun.p99ItlMs.toFixed(0)}ms</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === 'zh' ? 'Chunked vs 无分块 Prefill-First' : 'Chunked vs Prefill-First'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? `违背 TPOT SLA (${tpotSlaMs}ms) 次数` : `TPOT SLA (${tpotSlaMs}ms) Breaches`}
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums">
            <span
              className={
                cmp.chunkedRun.slaViolations === 0 ? 'text-emerald-600' : 'text-amber-600'
              }
            >
              {cmp.chunkedRun.slaViolations}
            </span>
            <span className="mx-1.5 text-sm font-normal text-slate-400">vs</span>
            <span className="text-rose-600">{cmp.standardRun.slaViolations}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === 'zh'
              ? `Chunked 避免 ${cmp.slaViolationsPrevented} 次卡顿`
              : `Prevented ${cmp.slaViolationsPrevented} stalls`}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? '长提示平均 TTFT 权衡' : 'Prompt TTFT Tradeoff'}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {cmp.chunkedRun.avgTtftMs.toFixed(0)}
            <span className="ml-1 text-xs font-normal text-slate-400">
              ms (Std {cmp.standardRun.avgTtftMs.toFixed(0)}ms)
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === 'zh'
              ? 'Budget 越小 ITL 越平、TTFT 略增'
              : 'Smaller budget = smoother ITL, slightly longer TTFT'}
          </div>
        </div>
      </div>

      {/* Main SVG ITL Time-Series Comparison Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              {lang === 'zh'
                ? '实时 Decode 步长延迟 (ITL / TPOT) 尖峰对比曲线'
                : 'Live Decode Inter-Token Latency (ITL / TPOT) Spike Comparison'}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-rose-500" />
              {lang === 'zh' ? '无分块 Prefill-First（卡顿尖峰）' : 'Standard Prefill-First'}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-blue-600" />
              {lang === 'zh' ? `Chunked Prefill (Budget=${tokenBudget})` : `Chunked (Budget=${tokenBudget})`}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 border-t border-dashed border-amber-500" />
              SLA ({tpotSlaMs}ms)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full min-w-[500px] select-none">
            {/* Horizontal gridlines */}
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const val = Math.round(maxY * f);
              const y = toY(val);
              return (
                <g key={f}>
                  <line x1={pad.left} y1={y} x2={pad.left + plotW} y2={y} stroke="#f1f5f9" strokeWidth="1" />
                  <text x={pad.left - 8} y={y + 3.5} textAnchor="end" className="fill-slate-400 text-[10px]">
                    {val}ms
                  </text>
                </g>
              );
            })}

            {/* SLA threshold line */}
            <line
              x1={pad.left}
              y1={toY(tpotSlaMs)}
              x2={pad.left + plotW}
              y2={toY(tpotSlaMs)}
              stroke="#f59e0b"
              strokeWidth="1.4"
              strokeDasharray="5 4"
            />
            <text
              x={pad.left + plotW - 4}
              y={toY(tpotSlaMs) - 5}
              textAnchor="end"
              className="fill-amber-600 text-[10px] font-semibold"
            >
              TPOT SLA = {tpotSlaMs} ms
            </text>

            {/* Full faint preview tracks */}
            <path
              d={cmp.standardRun.steps
                .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(s.decodeItlMs).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="#fecdd3"
              strokeWidth="1.2"
            />
            <path
              d={cmp.chunkedRun.steps
                .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(s.decodeItlMs).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="#bfdbfe"
              strokeWidth="1.2"
            />

            {/* Active played lines */}
            {stdPoints && (
              <path d={stdPoints} fill="none" stroke="#e11d48" strokeWidth="2.2" strokeLinejoin="round" />
            )}
            {chkPoints && (
              <path d={chkPoints} fill="none" stroke="#2563eb" strokeWidth="2.4" strokeLinejoin="round" />
            )}

            {/* Current Step Cursor */}
            <line
              x1={toX(currentStep)}
              y1={pad.top}
              x2={toX(currentStep)}
              y2={pad.top + plotH}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            {stdCur && (
              <circle
                cx={toX(Math.min(currentStep, cmp.standardRun.steps.length - 1))}
                cy={toY(stdCur.decodeItlMs)}
                r="4.5"
                fill="#e11d48"
                stroke="#ffffff"
                strokeWidth="1.8"
              />
            )}
            {chkCur && (
              <circle
                cx={toX(Math.min(currentStep, cmp.chunkedRun.steps.length - 1))}
                cy={toY(chkCur.decodeItlMs)}
                r="4.5"
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth="1.8"
              />
            )}

            {/* X-axis label */}
            <text x={pad.left + plotW / 2} y={height - 6} textAnchor="middle" className="fill-slate-500 text-[10.5px]">
              {lang === 'zh' ? '调度迭代步数 (Iteration Step)' : 'Scheduler Iteration Step'}
            </text>
          </svg>
        </div>
      </div>

      {/* Current Step Token Packing Comparison */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-rose-200/80 bg-white p-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-rose-800">
              {lang === 'zh' ? `Step ${currentStep} · 无分块 Prefill-First 打包` : `Step ${currentStep} · Standard Prefill-First`}
            </span>
            <span className="font-mono font-semibold text-rose-700 tabular-nums">
              {stdCur ? `${stdCur.stepDurationMs.toFixed(1)} ms` : '—'}
            </span>
          </div>
          {stdCur && (
            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex h-6 w-full overflow-hidden rounded-lg bg-slate-100">
                {stdCur.prefillChunkTokens > 0 ? (
                  <div className="flex w-full items-center justify-center bg-rose-500 text-[11px] font-semibold text-white">
                    {stdCur.activePrefillId}: {stdCur.prefillChunkTokens} Prefill tok (Stalls {activeDecodeUsers} Decodes!)
                  </div>
                ) : (
                  <div
                    style={{ width: `${Math.min(100, Math.max(24, (stdCur.decodeTokens / 64) * 100))}%` }}
                    className="flex min-w-[104px] items-center justify-center whitespace-nowrap bg-slate-700 px-2 text-[11px] font-semibold text-white"
                  >
                    {stdCur.decodeTokens} Decode tok
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {stdCur.prefillChunkTokens > 0
                  ? lang === 'zh'
                    ? '整个长 Prompt 独占 GPU 计算，所有正在 Decode 的用户被迫暂停等待！'
                    : 'Monolithic prefill hogs the GPU — all active Decode users freeze!'
                  : lang === 'zh'
                  ? '仅跑少量 Decode Token，Tensor Core 大量闲置（访存瓶颈）。'
                  : 'Running small Decode tokens only — Tensor Cores mostly idle (memory-bound).'}
              </p>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-blue-200 bg-white p-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-blue-800">
              {lang === 'zh'
                ? `Step ${currentStep} · Chunked Prefill 混批打包 (Budget=${tokenBudget})`
                : `Step ${currentStep} · Chunked Piggyback (Budget=${tokenBudget})`}
            </span>
            <span className="font-mono font-semibold text-blue-700 tabular-nums">
              {chkCur ? `${chkCur.stepDurationMs.toFixed(1)} ms` : '—'}
            </span>
          </div>
          {chkCur && (
            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex h-6 w-full overflow-hidden rounded-lg bg-slate-100">
                {chkCur.decodeTokens > 0 && (
                  <div
                    style={{
                      width: `${Math.max(14, (chkCur.decodeTokens / tokenBudget) * 100)}%`,
                    }}
                    className="flex items-center justify-center bg-emerald-600 px-1 text-[10px] font-semibold text-white"
                  >
                    D:{chkCur.decodeTokens}
                  </div>
                )}
                {chkCur.prefillChunkTokens > 0 && (
                  <div
                    style={{
                      width: `${Math.min(86, (chkCur.prefillChunkTokens / tokenBudget) * 100)}%`,
                    }}
                    className="flex items-center justify-center bg-blue-600 px-1 text-[10px] font-semibold text-white"
                  >
                    {chkCur.activePrefillId} Chunk: {chkCur.prefillChunkTokens} tok ({chkCur.activePrefillProgressPct}%)
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {chkCur.prefillChunkTokens > 0
                  ? lang === 'zh'
                    ? 'Decode 搭便车进同一前向步，Prefill 切片刚好填满原本闲置的 Tensor Core 算力！'
                    : 'Piggybacks prefill chunk onto memory-bound decode step, saturating idle Tensor Cores smoothly!'
                  : lang === 'zh'
                  ? '当前无待处理 Prefill，平稳执行 Decode 迭代。'
                  : 'No pending prefill chunks — running clean Decode iteration.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
