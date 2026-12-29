import React, { useEffect, useMemo, useState } from 'react';
import { GitBranch, Lock, Plus, Trash2 } from 'lucide-react';
import {
  RADIX_PRESETS,
  RadixRequestSpec,
  RadixTreeNode,
  simulateRadixCache,
} from '../sim/radixCacheSim';
import { Lang, PlaybackControls } from './PlaybackControls';

interface RadixCacheViewProps {
  lang: Lang;
}

interface PositionedNode {
  node: RadixTreeNode;
  x: number;
  y: number;
  depth: number;
}

/**
 * Simple deterministic top-down tree layout for SVG rendering of the Radix Tree.
 */
function layoutRadixTree(nodes: RadixTreeNode[]): {
  positioned: PositionedNode[];
  edges: { from: PositionedNode; to: PositionedNode }[];
  width: number;
  height: number;
} {
  const map = new Map(nodes.map((n) => [n.id, n]));
  const root = map.get('root');
  if (!root) return { positioned: [], edges: [], width: 640, height: 220 };

  // Compute leaf count per subtree for balanced horizontal spacing
  const leafCount = new Map<string, number>();
  const calcLeaves = (id: string): number => {
    const n = map.get(id);
    if (!n || n.childrenIds.length === 0) {
      leafCount.set(id, 1);
      return 1;
    }
    const sum = n.childrenIds.reduce((acc, cid) => acc + calcLeaves(cid), 0);
    leafCount.set(id, Math.max(1, sum));
    return Math.max(1, sum);
  };
  calcLeaves('root');

  const COL_W = 164;
  const ROW_H = 82;
  const PAD_X = 36;
  const PAD_Y = 34;

  const positioned: PositionedNode[] = [];
  const posMap = new Map<string, PositionedNode>();
  let maxDepth = 0;

  const assign = (id: string, depth: number, xStart: number, xSpan: number) => {
    const n = map.get(id);
    if (!n) return;
    maxDepth = Math.max(maxDepth, depth);
    const x = xStart + xSpan / 2;
    const y = PAD_Y + depth * ROW_H;
    const p: PositionedNode = { node: n, x, y, depth };
    positioned.push(p);
    posMap.set(id, p);

    const totalChildLeaves = n.childrenIds.reduce((s, cid) => s + (leafCount.get(cid) ?? 1), 0);
    let cursor = xStart;
    for (const cid of n.childrenIds) {
      const childSpan = ((leafCount.get(cid) ?? 1) / Math.max(1, totalChildLeaves)) * xSpan;
      assign(cid, depth + 1, cursor, childSpan);
      cursor += childSpan;
    }
  };

  const totalLeaves = leafCount.get('root') ?? 1;
  const svgW = Math.max(660, totalLeaves * COL_W + PAD_X * 2);
  assign('root', 0, PAD_X, svgW - PAD_X * 2);
  const svgH = Math.max(240, (maxDepth + 1) * ROW_H + PAD_Y * 1.6);

  const edges: { from: PositionedNode; to: PositionedNode }[] = [];
  for (const p of positioned) {
    if (p.node.parentId) {
      const parent = posMap.get(p.node.parentId);
      if (parent) edges.push({ from: parent, to: p });
    }
  }

  return { positioned, edges, width: svgW, height: svgH };
}

export const RadixCacheView: React.FC<RadixCacheViewProps> = ({ lang }) => {
  const [presetId, setPresetId] = useState(RADIX_PRESETS[0].id);
  const [capacityBlocks, setCapacityBlocks] = useState(RADIX_PRESETS[0].capacityBlocks);
  const [requests, setRequests] = useState<RadixRequestSpec[]>(RADIX_PRESETS[0].requests);
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(650);

  const preset = useMemo(
    () => RADIX_PRESETS.find((p) => p.id === presetId) ?? RADIX_PRESETS[0],
    [presetId]
  );

  const sim = useMemo(
    () => simulateRadixCache(requests, capacityBlocks, preset.blockSize),
    [requests, capacityBlocks, preset.blockSize]
  );

  const maxStep = Math.max(0, sim.snapshots.length - 1);
  const snap = sim.snapshots[Math.min(currentStep, maxStep)];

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
    const found = RADIX_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(id);
    setCapacityBlocks(found.capacityBlocks);
    setRequests(found.requests);
    setCurrentStep(0);
    setIsPlaying(false);
  };

  const injectSharedPrefixRequest = () => {
    const nextIdx = requests.length + 1;
    const baseReq = requests[requests.length - 1] ?? requests[0];
    const sharedPrefix = baseReq.segments.slice(0, Math.min(2, baseReq.segments.length));
    const nextStep = Math.min(maxStep, currentStep + 1);
    setRequests((prev) => [
      ...prev,
      {
        id: `Q${nextIdx}`,
        label: `New-${nextIdx}`,
        arrivalStep: nextStep,
        durationSteps: 2,
        color: '#2563eb',
        segments: [
          ...sharedPrefix,
          { key: `dyn_${nextIdx}`, label: `Follow-up #${nextIdx}`, tokens: 256 },
        ],
      },
    ]);
  };

  const treeLayout = useMemo(() => layoutRadixTree(snap?.nodes ?? []), [snap]);

  return (
    <div className="space-y-4">
      {/* Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-400">{lang === 'zh' ? '场景:' : 'Workload:'}</span>
          {RADIX_PRESETS.map((p) => (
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
            <span className="text-slate-500">Cache Cap</span>
            <select
              value={capacityBlocks}
              onChange={(e) => setCapacityBlocks(Number(e.target.value))}
              className="bg-transparent font-semibold text-slate-900 outline-none"
            >
              {[24, 32, 40, 48, 64].map((c) => (
                <option key={c} value={c}>
                  {c} blk
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={injectSharedPrefixRequest}
            className="flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 font-medium text-emerald-700 hover:bg-emerald-100"
          >
            <Plus className="h-3.5 w-3.5" />
            {lang === 'zh' ? '追加复用前缀请求' : '+ Follow-up Query'}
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
            {lang === 'zh' ? '累计前缀缓存命中率' : 'Cumulative Prefix Hit Rate'}
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-900 tabular-nums">
            {(snap?.cumulativeHitRatePct ?? 0).toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-700 tabular-nums">
            {snap?.cumulativeMatchedTokens ?? 0} / {snap?.cumulativeTotalPromptTokens ?? 0} tok{' '}
            {lang === 'zh' ? '免计算' : 'reused'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? '平均 TTFT 加速比' : 'Avg TTFT Speedup'}
          </div>
          <div className="mt-1 text-2xl font-bold text-blue-600 tabular-nums">
            {(snap?.avgTtftSpeedup ?? 1).toFixed(2)}×
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === 'zh' ? '跳过已缓存前缀的 Prefill GEMM' : 'Skips prefill GEMM on cached prefix'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? '活跃 CoW 共享省下 KV 块' : 'Active CoW Shared Blocks Saved'}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {snap?.cowBlocksSaved ?? 0}
            <span className="ml-1 text-xs font-normal text-slate-400">blocks</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === 'zh' ? '并发请求零拷贝共用物理前缀' : 'Zero-copy shared prefix blocks'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">
            {lang === 'zh' ? '缓存池占用 / LRU 淘汰' : 'Cache Pool / LRU Evictions'}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {snap?.usedCacheBlocks ?? 0}
            <span className="ml-1 text-sm font-normal text-slate-400">/ {capacityBlocks} blk</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {lang === 'zh'
              ? `已淘汰 ${snap?.evictionEvents.length ?? 0} 个冷叶子节点`
              : `${snap?.evictionEvents.length ?? 0} cold leaves evicted`}
          </div>
        </div>
      </div>

      {/* Latest Step Event */}
      {snap?.latestEvent && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 px-4 py-2.5 text-xs font-medium text-blue-900">
          Step {snap.step}: {snap.latestEvent}
        </div>
      )}

      {/* Radix Tree SVG Canvas */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              {lang === 'zh'
                ? 'RadixAttention 前缀缓存树（RefCount 锁保护 + 叶子节点 LRU 淘汰）'
                : 'RadixAttention Prefix Cache Tree (RefCount Pinning + Leaf LRU Eviction)'}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-emerald-500 bg-emerald-100" />
              {lang === 'zh' ? '命中复用' : 'Cache Hit'}
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-blue-500 bg-blue-100" />
              {lang === 'zh' ? '新插入' : 'Inserted'}
            </span>
            <span className="flex items-center gap-1">
              <Lock className="h-3 w-3 text-indigo-600" />
              RefCount &gt; 0 ({lang === 'zh' ? '活跃锁定' : 'Pinned'})
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-rose-300 bg-rose-50" />
              {lang === 'zh' ? 'LRU 已淘汰' : 'Evicted'}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${treeLayout.width} ${treeLayout.height}`}
            className="mx-auto h-auto w-full min-w-[600px] select-none"
          >
            {/* Edges */}
            {treeLayout.edges.map(({ from, to }) => {
              const isEvicted = to.node.evicted;
              const isHit = to.node.highlighted === 'hit';
              const midY = (from.y + to.y) / 2;
              return (
                <path
                  key={`${from.node.id}-${to.node.id}`}
                  d={`M ${from.x} ${from.y + 22} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${to.y - 24}`}
                  fill="none"
                  stroke={isEvicted ? '#fda4af' : isHit ? '#10b981' : '#cbd5e1'}
                  strokeWidth={isHit ? '2.2' : '1.4'}
                  strokeDasharray={isEvicted ? '4 4' : undefined}
                />
              );
            })}

            {/* Nodes */}
            {treeLayout.positioned.map(({ node, x, y }) => {
              if (node.id === 'root') {
                return (
                  <g key={node.id} transform={`translate(${x}, ${y})`}>
                    <rect
                      x="-36"
                      y="-16"
                      width="72"
                      height="32"
                      rx="16"
                      fill="#0f172a"
                    />
                    <text
                      x="0"
                      y="4"
                      textAnchor="middle"
                      className="fill-white text-[11px] font-semibold"
                    >
                      ROOT
                    </text>
                  </g>
                );
              }

              const isEvicted = node.evicted;
              const isHit = node.highlighted === 'hit';
              const isNew = node.highlighted === 'inserted';
              const isPinned = node.refCount > 0 && !isEvicted;

              const fill = isEvicted
                ? '#fff1f2'
                : isHit
                ? '#ecfdf5'
                : isNew
                ? '#eff6ff'
                : '#ffffff';
              const stroke = isEvicted
                ? '#f43f5e'
                : isHit
                ? '#10b981'
                : isNew
                ? '#2563eb'
                : isPinned
                ? '#6366f1'
                : '#cbd5e1';

              return (
                <g key={node.id} transform={`translate(${x}, ${y})`} opacity={isEvicted ? 0.6 : 1}>
                  <rect
                    x="-73"
                    y="-24"
                    width="146"
                    height="48"
                    rx="10"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isHit || isNew ? '2' : '1.3'}
                    strokeDasharray={isEvicted ? '4 3' : undefined}
                  />
                  <text
                    x="0"
                    y="-6"
                    textAnchor="middle"
                    className={`text-[10.5px] font-semibold ${
                      isEvicted ? 'fill-rose-600 line-through' : 'fill-slate-900'
                    }`}
                  >
                    {node.label.length > 19 ? `${node.label.slice(0, 18)}…` : node.label}
                  </text>
                  <text
                    x="0"
                    y="9"
                    textAnchor="middle"
                    className="fill-slate-500 font-mono text-[9.5px]"
                  >
                    {node.tokens}t · {node.blocks}b · hit:{node.hitCount}
                  </text>

                  {/* RefCount pill */}
                  {!isEvicted && (
                    <g transform="translate(54, -24)">
                      <rect
                        x="-14"
                        y="-8"
                        width="28"
                        height="16"
                        rx="8"
                        fill={isPinned ? '#4f46e5' : '#e2e8f0'}
                      />
                      <text
                        x="0"
                        y="3"
                        textAnchor="middle"
                        className={`font-mono text-[9px] font-bold ${
                          isPinned ? 'fill-white' : 'fill-slate-600'
                        }`}
                      >
                        r={node.refCount}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Bottom Split: Request Hit Log + LRU Eviction Log */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-8">
          <h4 className="mb-2.5 text-xs font-semibold text-slate-900">
            {lang === 'zh' ? '请求前缀命中与 TTFT 加速明细' : 'Request Prefix Hit & TTFT Speedup Log'}
          </h4>
          {snap && snap.requestLogs.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] text-slate-400">
                    <th className="py-1.5 font-medium">Req</th>
                    <th className="py-1.5 font-medium">{lang === 'zh' ? '命中 / 总长' : 'Hit / Total'}</th>
                    <th className="py-1.5 font-medium">{lang === 'zh' ? '命中率' : 'Hit %'}</th>
                    <th className="py-1.5 font-medium">TTFT (Base → Cached)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {snap.requestLogs.map((log) => (
                    <tr key={log.reqId}>
                      <td className="py-1.5 font-semibold text-slate-800">{log.label}</td>
                      <td className="py-1.5 font-mono text-[11px] text-slate-600">
                        {log.matchedTokens} / {log.totalPromptTokens} tok
                      </td>
                      <td className="py-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            log.hitRatePct >= 50
                              ? 'bg-emerald-50 text-emerald-700'
                              : log.hitRatePct > 0
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {log.hitRatePct.toFixed(0)}%
                        </span>
                      </td>
                      <td className="py-1.5 font-mono text-[11px]">
                        <span className="text-slate-400">{log.baselineTtftMs.toFixed(0)}ms</span>
                        <span className="mx-1 text-slate-300">→</span>
                        <strong className="text-emerald-700">{log.cachedTtftMs.toFixed(0)}ms</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              {lang === 'zh' ? '点击播放观察请求命中前缀树的过程' : 'Press Play to watch prefix hits'}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-4">
          <div className="mb-2 flex items-center gap-1.5">
            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
            <h4 className="text-xs font-semibold text-slate-900">
              {lang === 'zh' ? 'LRU 淘汰日志' : 'LRU Eviction Log'}
            </h4>
          </div>
          {snap && snap.evictionEvents.length > 0 ? (
            <ul className="space-y-1.5 font-mono text-[11px] text-rose-800">
              {snap.evictionEvents.map((ev, i) => (
                <li key={i} className="rounded bg-rose-50 px-2 py-1">
                  {ev}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-slate-400">
              {lang === 'zh'
                ? '尚未触发 LRU 淘汰（可切到「RAG 文档池」预设或调低 Cache Cap 观察冷叶子节点淘汰）。'
                : 'No LRU evictions yet (switch to RAG Pool preset or lower Cache Cap to trigger).'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
