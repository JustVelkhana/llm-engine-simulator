import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Zap } from 'lucide-react';
import {
  BATCHING_PRESETS,
  BatchingRunResult,
  BatchRequestSpec,
  REQ_PALETTE,
  simulateBatchingComparison,
} from '../sim/batchingSim';
import { Lang, PlaybackControls } from './PlaybackControls';

interface BatchingViewProps {
  lang: Lang;
}

const SwimlaneGrid: React.FC<{
  run: BatchingRunResult;
  maxBatchSize: number;
  currentStep: number;
  maxTimelineCols: number;
  title: string;
  badge: string;
  badgeColor: string;
  lang: Lang;
}> = ({
  run,
  maxBatchSize,
  currentStep,
  maxTimelineCols,
  title,
  badge,
  badgeColor,
  lang,
}) => {
  const visibleStep = Math.min(currentStep, Math.max(0, run.frames.length - 1));
  const activeFrame = run.frames[visibleStep];
  const isFinished = currentStep >= run.frames.length - 1;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${badgeColor}`}>
            {badge}
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
          <span>
            {lang === 'zh' ? '耗时' : 'Time'}:{' '}
            <strong className="text-slate-900">
              {(activeFrame?.timeMs ?? run.totalTimeMs).toFixed(0)} ms
            </strong>
          </span>
          <span>
            {lang === 'zh' ? '已完成' : 'Done'}:{' '}
            <strong className="text-slate-900">
              {activeFrame?.completedIds.length ?? 0}
            </strong>
          </span>
          {isFinished && (
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
              {lang === 'zh' ? '全部完成' : 'DONE'}
            </span>
          )}
        </div>
      </div>

      {/* Horizontal Scrollable Iteration Timeline */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-block min-w-full">
          {/* Header step ticks */}
          <div className="mb-1 flex items-center gap-1">
            <div className="w-12 shrink-0 text-[10px] font-medium text-slate-400">Slot</div>
            {Array.from({ length: maxTimelineCols }, (_, t) => (
              <div
                key={t}
                className={`w-9 shrink-0 text-center text-[10px] tabular-nums ${
                  t === currentStep
                    ? 'font-bold text-blue-600'
                    : t < run.frames.length
                    ? 'text-slate-400'
                    : 'text-slate-200'
                }`}
              >
                t{t}
              </div>
            ))}
          </div>

          {/* Slot rows */}
          <div className="space-y-1">
            {Array.from({ length: maxBatchSize }, (_, slotIdx) => (
              <div key={slotIdx} className="flex items-center gap-1">
                <div className="w-12 shrink-0 font-mono text-[10px] text-slate-500">
                  S{slotIdx}
                </div>
                {Array.from({ length: maxTimelineCols }, (_, t) => {
                  const frame = run.frames[t];
                  const cell = frame?.slots[slotIdx];
                  const isFuture = t > currentStep;
                  const isCurrent = t === currentStep;

                  if (!frame || !cell || isFuture) {
                    return (
                      <div
                        key={t}
                        className={`h-7 w-9 shrink-0 rounded border ${
                          isCurrent
                            ? 'border-blue-400 bg-blue-50/30'
                            : 'border-dashed border-slate-100 bg-slate-50/40'
                        }`}
                      />
                    );
                  }

                  if (cell.kind === 'empty') {
                    return (
                      <div
                        key={t}
                        className={`h-7 w-9 shrink-0 rounded border border-slate-100 bg-slate-50 ${
                          isCurrent ? 'ring-2 ring-blue-500' : ''
                        }`}
                      />
                    );
                  }

                  if (cell.kind === 'bubble') {
                    return (
                      <div
                        key={t}
                        title={`${cell.reqLabel} finished — padding bubble waiting for straggler`}
                        className={`flex h-7 w-9 shrink-0 items-center justify-center rounded border border-rose-200 bg-[repeating-linear-gradient(45deg,#fff1f2,#fff1f2_4px,#ffe4e6_4px,#ffe4e6_8px)] text-[9px] font-semibold text-rose-500 ${
                          isCurrent ? 'ring-2 ring-blue-500' : ''
                        }`}
                      >
                        PAD
                      </div>
                    );
                  }

                  const isPrefill = cell.kind === 'prefill';
                  return (
                    <div
                      key={t}
                      title={`${cell.reqLabel} (${isPrefill ? 'Prefill' : 'Decode'} ${cell.tokenProgress})`}
                      style={{
                        backgroundColor: isPrefill ? '#eef2ff' : `${cell.color}18`,
                        borderColor: isPrefill ? '#6366f1' : cell.color ?? '#cbd5e1',
                        color: isPrefill ? '#4338ca' : cell.color ?? '#0f172a',
                      }}
                      className={`flex h-7 w-9 shrink-0 flex-col items-center justify-center rounded border text-[9px] leading-tight font-semibold ${
                        isCurrent ? 'ring-2 ring-blue-500 ring-offset-1' : ''
                      }`}
                    >
                      <span className="truncate">{cell.reqId}</span>
                      <span className="text-[8px] opacity-80">{cell.tokenProgress}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Waiting Queue strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-400">{lang === 'zh' ? '等待队列:' : 'Waiting:'}</span>
          {activeFrame && activeFrame.waitingIds.length > 0 ? (
            activeFrame.waitingIds.map((id) => (
              <span
                key={id}
                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600"
              >
                {id}
              </span>
            ))
          ) : (
            <span className="text-slate-400">{lang === 'zh' ? '空' : 'Empty'}</span>
          )}
        </div>
        <div className="flex items-center gap-3 tabular-nums text-slate-500">
          <span>
            GPU Util:{' '}
            <strong className="text-slate-900">{run.gpuUtilizationPct.toFixed(0)}%</strong>
          </span>
          <span>
            Bubble:{' '}
            <strong className={run.bubbleWastePct > 5 ? 'text-rose-600' : 'text-emerald-600'}>
              {run.bubbleWastePct.toFixed(0)}%
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
};

export const BatchingView: React.FC<BatchingViewProps> = ({ lang }) => {
  const [presetId, setPresetId] = useState(BATCHING_PRESETS[0].id);
  const [maxBatchSize, setMaxBatchSize] = useState(BATCHING_PRESETS[0].maxBatchSize);
  const [requests, setRequests] = useState<BatchRequestSpec[]>(BATCHING_PRESETS[0].requests);
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(420);

  const comparison = useMemo(
    () => simulateBatchingComparison(requests, maxBatchSize),
    [requests, maxBatchSize]
  );

  const maxStep = Math.max(0, comparison.maxSteps - 1);

  useEffect(() => {
    if (!isPlaying) return;
    if (currentStep >= maxStep) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setCurrentStep((s) => Math.min(maxStep, s + 1));
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [isPlaying, currentStep, maxStep, speedMs]);

  const loadPreset = (id: string) => {
    const found = BATCHING_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(id);
    setMaxBatchSize(found.maxBatchSize);
    setRequests(found.requests);
    setCurrentStep(0);
    setIsPlaying(false);
  };

  const injectRequest = (decodeSteps: number) => {
    const nextNum = requests.length + 1;
    const nextReq: BatchRequestSpec = {
      id: `R${nextNum}`,
      label: decodeSteps >= 12 ? `R${nextNum}(Long)` : `R${nextNum}`,
      arrivalStep: Math.min(currentStep, 10),
      prefillSteps: 1,
      decodeSteps,
      color: REQ_PALETTE[(nextNum - 1) % REQ_PALETTE.length],
    };
    setRequests((prev) => [...prev, nextReq]);
  };

  return (
    <div className="space-y-4">
      {/* Top Controls & Presets */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-400">
            {lang === 'zh' ? '测试负载:' : 'Workload:'}
          </span>
          {BATCHING_PRESETS.map((p) => (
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
            <span className="text-slate-500">B_max</span>
            <select
              value={maxBatchSize}
              onChange={(e) => {
                setMaxBatchSize(Number(e.target.value));
                setCurrentStep(0);
              }}
              className="bg-transparent font-semibold text-slate-900 outline-none"
            >
              {[2, 4, 6, 8].map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => injectRequest(4)}
            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {lang === 'zh' ? '注入短请求' : '+ Short Req'}
          </button>
          <button
            type="button"
            onClick={() => injectRequest(14)}
            className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 font-medium text-rose-700 hover:bg-rose-100"
          >
            <Plus className="h-3.5 w-3.5" />
            {lang === 'zh' ? '注入长拖尾' : '+ Straggler'}
          </button>
        </div>
      </div>

      {/* Playback Bar */}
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

      {/* 4 Summary Comparison KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
          <div className="text-[11px] text-emerald-700">
            {lang === 'zh' ? 'Continuous 综合加速比' : 'Continuous Speedup'}
          </div>
          <div className="mt-1 flex items-baseline gap-1.5 text-2xl font-bold text-emerald-900 tabular-nums">
            <Zap className="h-4 w-4 text-emerald-600" />
            {comparison.speedup.toFixed(2)}×
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-700 tabular-nums">
            {comparison.staticRun.totalTimeMs.toFixed(0)}ms →{' '}
            {comparison.continuousRun.totalTimeMs.toFixed(0)}ms
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? 'Padding 气泡浪费对比' : 'Padding Bubble Waste'}
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums">
            <span className="text-rose-600">{comparison.staticRun.bubbleWastePct.toFixed(0)}%</span>
            <span className="mx-1.5 text-sm font-normal text-slate-400">vs</span>
            <span className="text-emerald-600">0%</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === 'zh' ? 'Static 空等 vs 迭代级插队' : 'Static stall vs iteration-level'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? '有效输出吞吐 (tok/s)' : 'Output Throughput'}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {comparison.continuousRun.throughputTokPerSec.toFixed(0)}
            <span className="ml-1 text-xs font-normal text-slate-400">
              vs {comparison.staticRun.throughputTokPerSec.toFixed(0)}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === 'zh' ? 'Continuous vs Static' : 'Continuous vs Static'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? '平均端到端延迟' : 'Avg Request Latency'}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {comparison.continuousRun.avgLatencyMs.toFixed(0)}
            <span className="ml-1 text-xs font-normal text-slate-400">
              ms (vs {comparison.staticRun.avgLatencyMs.toFixed(0)}ms)
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === 'zh' ? '消除队头阻塞等待' : 'Eliminates head-of-line blocking'}
          </div>
        </div>
      </div>

      {/* Synchronized Dual Gantt Timelines */}
      <div className="space-y-4">
        <SwimlaneGrid
          run={comparison.staticRun}
          maxBatchSize={maxBatchSize}
          currentStep={currentStep}
          maxTimelineCols={comparison.maxSteps}
          title={lang === 'zh' ? 'A. Static Batching（请求级批处理）' : 'A. Static Batching (Request-Level)'}
          badge={lang === 'zh' ? '必须等最长序列完成' : 'Waits for Longest Seq'}
          badgeColor="bg-rose-50 text-rose-700"
          lang={lang}
        />

        <SwimlaneGrid
          run={comparison.continuousRun}
          maxBatchSize={maxBatchSize}
          currentStep={currentStep}
          maxTimelineCols={comparison.maxSteps}
          title={
            lang === 'zh'
              ? 'B. Continuous Batching（vLLM / Orca 迭代级调度）'
              : 'B. Continuous Batching (vLLM / Orca Iteration-Level)'
          }
          badge={lang === 'zh' ? '零气泡 · 逐轮释放即插' : '0% Bubble · Instant Refill'}
          badgeColor="bg-emerald-50 text-emerald-700"
          lang={lang}
        />
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border border-indigo-500 bg-indigo-50" />
          Prefill
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border border-blue-500 bg-blue-50" />
          Decode (Token i/N)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border border-rose-200 bg-[repeating-linear-gradient(45deg,#fff1f2,#fff1f2_3px,#ffe4e6_3px,#ffe4e6_6px)]" />
          {lang === 'zh' ? 'Padding 空等气泡（GPU 算力与显存白白闲置）' : 'Padding Bubble (Wasted GPU Slot)'}
        </span>
      </div>
    </div>
  );
};
