import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Cpu, HardDrive, Layers } from 'lucide-react';
import {
  PAGED_PRESETS,
  PreemptionPolicy,
  simulatePagedComparison,
} from '../sim/pagedAttentionSim';
import { Lang, PlaybackControls } from './PlaybackControls';

interface PagedAttentionViewProps {
  lang: Lang;
}

export const PagedAttentionView: React.FC<PagedAttentionViewProps> = ({ lang }) => {
  const [presetId, setPresetId] = useState(PAGED_PRESETS[0].id);
  const [totalBlocks, setTotalBlocks] = useState(PAGED_PRESETS[0].totalBlocks);
  const [pcieGBps, setPcieGBps] = useState(32);
  const [policy, setPolicy] = useState<PreemptionPolicy>('recompute');
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(460);

  const activePreset = useMemo(
    () => PAGED_PRESETS.find((p) => p.id === presetId) ?? PAGED_PRESETS[0],
    [presetId]
  );

  const comparison = useMemo(
    () =>
      simulatePagedComparison(
        activePreset.requests,
        totalBlocks,
        activePreset.blockSize,
        activePreset.maxSeqLenReserve,
        pcieGBps
      ),
    [activePreset, totalBlocks, pcieGBps]
  );

  const activeRun = policy === 'recompute' ? comparison.recomputeRun : comparison.swapRun;
  const maxStep = Math.max(0, activeRun.snapshots.length - 1);
  const snapshot = activeRun.snapshots[Math.min(currentStep, maxStep)];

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
    const p = PAGED_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setPresetId(id);
    setTotalBlocks(p.totalBlocks);
    setSelectedReqId(null);
    setCurrentStep(0);
    setIsPlaying(false);
  };

  return (
    <div className="space-y-4">
      {/* Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-400">{lang === 'zh' ? '场景:' : 'Scenario:'}</span>
          {PAGED_PRESETS.map((p) => (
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
          {/* Preemption Policy Toggle */}
          <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => {
                setPolicy('recompute');
                setCurrentStep(0);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                policy === 'recompute'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Recompute ({lang === 'zh' ? '重计算' : 'HBM'})
            </button>
            <button
              type="button"
              onClick={() => {
                setPolicy('swap');
                setCurrentStep(0);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                policy === 'swap'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Swap ({lang === 'zh' ? '换出至 CPU' : 'PCIe'})
            </button>
          </div>

          <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
            <span className="text-slate-500">HBM Blocks</span>
            <select
              value={totalBlocks}
              onChange={(e) => {
                setTotalBlocks(Number(e.target.value));
                setCurrentStep(0);
              }}
              className="bg-transparent font-semibold text-slate-900 outline-none"
            >
              {[20, 24, 28, 32, 40].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
            <span className="text-slate-500">PCIe</span>
            <select
              value={pcieGBps}
              onChange={(e) => setPcieGBps(Number(e.target.value))}
              className="bg-transparent font-semibold text-slate-900 outline-none"
            >
              {[16, 32, 64].map((bw) => (
                <option key={bw} value={bw}>
                  {bw} GB/s
                </option>
              ))}
            </select>
          </label>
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
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? 'KV 显存碎片浪费率' : 'KV Memory Waste'}
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums">
            <span className="text-emerald-600">{activeRun.avgPagedWastePct.toFixed(1)}%</span>
            <span className="mx-1.5 text-sm font-normal text-slate-400">vs</span>
            <span className="text-rose-600">{activeRun.avgContiguousWastePct.toFixed(0)}%</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === 'zh' ? 'Paged 仅尾块浪费 vs 连续预留' : 'Paged last-block vs Contiguous'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? '峰值并发请求数' : 'Peak Concurrency'}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {activeRun.peakConcurrentPaged}
            <span className="ml-1.5 text-xs font-normal text-slate-400">
              vs {activeRun.maxConcurrentContiguous} ({lang === 'zh' ? '连续预留上限' : 'Contiguous cap'})
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === 'zh' ? '无外部碎片，动态按块分配' : 'Zero external fragmentation'}
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5">
          <div className="text-[11px] text-blue-700">
            {lang === 'zh' ? 'LIFO 抢占开销对比 (Recompute vs Swap)' : 'Preemption Overhead (Recompute vs Swap)'}
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums">
            <span className="text-blue-700">{comparison.recomputeRun.preemptionOverheadMs.toFixed(1)}ms</span>
            <span className="mx-1 text-xs font-normal text-slate-400">vs</span>
            <span className="text-amber-700">{comparison.swapRun.preemptionOverheadMs.toFixed(1)}ms</span>
          </div>
          <div className="mt-0.5 text-[11px] text-blue-700">
            {comparison.recomputeRun.totalPreemptions > 0
              ? lang === 'zh'
                ? `HBM 3.35TB/s 重算远快于 PCIe ${pcieGBps}GB/s Swap`
                : `HBM recompute beats ${pcieGBps} GB/s PCIe swap`
              : lang === 'zh'
              ? '当前容量未触发抢占（可减小 Blocks 触发）'
              : 'No preemption triggered (lower blocks to trigger)'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? '当前物理块占用' : 'Physical HBM Blocks'}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {snapshot?.allocatedBlockCount ?? 0}
            <span className="ml-1 text-sm font-normal text-slate-400">/ {totalBlocks}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === 'zh'
              ? `块大小 ${activePreset.blockSize} tok · 累计抢占 ${snapshot?.cumulativePreemptions ?? 0} 次`
              : `${activePreset.blockSize} tok/blk · ${snapshot?.cumulativePreemptions ?? 0} preemptions`}
          </div>
        </div>
      </div>

      {/* Live Preemption Event Banner */}
      {snapshot?.preemptionEvent && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs font-medium text-amber-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>{snapshot.preemptionEvent}</span>
        </div>
      )}

      {/* Main Split: Physical HBM Grid + Logical-to-Physical Block Table */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: GPU HBM Block Pool + CPU Swap Space */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  {lang === 'zh' ? 'GPU HBM 物理 KV 显存块池' : 'GPU HBM Physical KV Block Pool'}
                </h3>
              </div>
              <span className="text-xs text-slate-400">
                {lang === 'zh' ? '点击右侧请求行可高亮对应物理块' : 'Click any request to highlight its blocks'}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {snapshot?.blocks.map((blk) => {
                const isSelected = selectedReqId && blk.ownerReqId === selectedReqId;
                const isDimmed = selectedReqId && blk.ownerReqId !== selectedReqId;
                const fillPct = (blk.tokensUsed / blk.blockSize) * 100;

                return (
                  <button
                    key={blk.blockId}
                    type="button"
                    onClick={() =>
                      setSelectedReqId((cur) =>
                        blk.ownerReqId && cur !== blk.ownerReqId ? blk.ownerReqId : null
                      )
                    }
                    style={
                      blk.status === 'allocated'
                        ? {
                            borderColor: blk.ownerColor ?? '#94a3b8',
                            backgroundColor: `${blk.ownerColor}14`,
                          }
                        : undefined
                    }
                    className={`relative flex flex-col justify-between rounded-lg border p-2 text-left transition ${
                      blk.status === 'free'
                        ? 'border-dashed border-slate-200 bg-slate-50/70 text-slate-400'
                        : 'text-slate-800'
                    } ${isSelected ? 'scale-[1.04] ring-2 ring-slate-900 ring-offset-1' : ''} ${
                      isDimmed ? 'opacity-35' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-slate-400">P{blk.blockId}</span>
                      {blk.status === 'allocated' && (
                        <span
                          style={{ color: blk.ownerColor ?? undefined }}
                          className="font-bold"
                        >
                          {blk.ownerReqId}
                        </span>
                      )}
                    </div>

                    <div className="my-1 text-center text-[10px] font-semibold tabular-nums">
                      {blk.status === 'allocated' ? (
                        <span>
                          L{blk.logicalIdx} · {blk.tokensUsed}/{blk.blockSize}
                        </span>
                      ) : (
                        <span className="font-normal text-slate-300">FREE</span>
                      )}
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/90">
                      <div
                        style={{
                          width: `${fillPct}%`,
                          backgroundColor: blk.ownerColor ?? '#cbd5e1',
                        }}
                        className="h-full transition-all duration-200"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CPU RAM Swap Space */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-amber-600" />
                <h4 className="text-xs font-semibold text-slate-800">
                  {lang === 'zh'
                    ? 'CPU 内存 Swap 暂存区（仅 Swap 抢占策略使用）'
                    : 'CPU Host RAM Swap Space (Used in Swap Policy)'}
                </h4>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                PCIe {pcieGBps} GB/s
              </span>
            </div>
            {snapshot && snapshot.cpuSwappedBlocks.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {snapshot.cpuSwappedBlocks.map((sb, i) => (
                  <span
                    key={i}
                    style={{ borderColor: sb.color, color: sb.color }}
                    className="rounded-md border bg-white px-2 py-1 font-mono text-[10px] font-semibold"
                  >
                    {sb.reqId}:L{sb.logicalIdx} ({sb.tokensUsed}t)
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">
                {policy === 'recompute'
                  ? lang === 'zh'
                    ? 'Recompute 模式下不走 PCIe 换出，被抢占请求直接释放显存块并在空闲后通过 HBM 高速重算。'
                    : 'Recompute frees victim blocks immediately and re-prefills at HBM speed without touching PCIe.'
                  : lang === 'zh'
                  ? '当前无换出块（当 HBM 满载触发抢占时，受害者 KV 块将通过 PCIe 换出至此）。'
                  : 'No swapped blocks at this step (evicted victim blocks appear here during HBM pressure).'}
              </p>
            )}
          </div>
        </div>

        {/* Right: Logical -> Physical Block Table Inspector */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
          <div className="mb-3 flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              {lang === 'zh' ? '逻辑块 → 物理块映射表 (Block Table)' : 'Logical → Physical Block Table'}
            </h3>
          </div>

          <div className="space-y-2">
            {snapshot?.requestTables.map((row) => {
              const isSelected = selectedReqId === row.reqId;
              return (
                <div
                  key={row.reqId}
                  onClick={() =>
                    setSelectedReqId((cur) => (cur === row.reqId ? null : row.reqId))
                  }
                  className={`cursor-pointer rounded-lg border p-2.5 text-xs transition ${
                    isSelected
                      ? 'border-slate-900 bg-slate-50 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: row.color }}
                        className="h-2.5 w-2.5 rounded-full"
                      />
                      <span className="font-semibold text-slate-900">{row.label}</span>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                        {row.currentTokens}/{row.targetTokens} tok
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {row.preemptCount > 0 && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                          {lang === 'zh' ? `抢占×${row.preemptCount}` : `Preempt×${row.preemptCount}`}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          row.status === 'running'
                            ? 'bg-emerald-50 text-emerald-700'
                            : row.status === 'swapped'
                            ? 'bg-amber-50 text-amber-700'
                            : row.status === 'completed'
                            ? 'bg-slate-100 text-slate-500'
                            : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {row.status}
                      </span>
                    </div>
                  </div>

                  {row.physicalBlocks.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                      {row.physicalBlocks.map((pid, logicalIdx) => (
                        <span
                          key={logicalIdx}
                          className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-slate-700"
                        >
                          L{logicalIdx}
                          <ArrowRight className="h-2.5 w-2.5 text-slate-400" />
                          <strong style={{ color: row.color }}>P{pid}</strong>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[10px] text-slate-400">
                      {row.status === 'completed'
                        ? lang === 'zh'
                          ? '已释放全部物理块'
                          : 'All blocks freed'
                        : row.status === 'swapped'
                        ? lang === 'zh'
                          ? 'KV 已换出至 CPU RAM'
                          : 'KV swapped to CPU RAM'
                        : lang === 'zh'
                        ? '等待分配 HBM 块'
                        : 'Waiting for HBM blocks'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
