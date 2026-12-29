export interface ChunkedPromptArrival {
  id: string;
  label: string;
  arrivalStep: number;
  promptTokens: number;
  color: string;
}

export interface ChunkedStepRecord {
  step: number;
  timeMs: number;
  stepDurationMs: number;
  decodeTokens: number;
  prefillChunkTokens: number;
  activePrefillId: string | null;
  activePrefillProgressPct: number;
  /** Effective ITL experienced by active Decode users in this step */
  decodeItlMs: number;
  slaViolated: boolean;
}

export interface ChunkedRunResult {
  mode: 'standard' | 'chunked';
  steps: ChunkedStepRecord[];
  maxItlMs: number;
  p99ItlMs: number;
  avgItlMs: number;
  slaViolations: number;
  avgTtftMs: number;
  totalTimeMs: number;
}

export interface ChunkedComparison {
  standardRun: ChunkedRunResult;
  chunkedRun: ChunkedRunResult;
  maxItlReductionPct: number;
  slaViolationsPrevented: number;
}

export interface ChunkedPreset {
  id: string;
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
  activeDecodeUsers: number;
  totalDecodeSteps: number;
  tokenBudget: number;
  tpotSlaMs: number;
  arrivals: ChunkedPromptArrival[];
}

export const CHUNKED_PRESETS: ChunkedPreset[] = [
  {
    id: 'rag-4k-spike',
    labelZh: 'RAG 4K 长提示突发（5 路在线 Decode）',
    labelEn: 'RAG 4K Prompt Spike (5 Active Decodes)',
    descZh: '5 位用户流畅生成时突然涌入 4096 Token RAG 文档：无分块瞬间卡顿 300ms+，Chunked 稳控 SLA 内',
    descEn: 'A 4096-token RAG prompt hits 5 active decode users: standard stalls >300ms while Chunked stays under SLA',
    activeDecodeUsers: 5,
    totalDecodeSteps: 28,
    tokenBudget: 512,
    tpotSlaMs: 45,
    arrivals: [
      { id: 'P1', label: 'RAG-4K', arrivalStep: 4, promptTokens: 4096, color: '#e11d48' },
      { id: 'P2', label: 'Doc-2K', arrivalStep: 15, promptTokens: 2048, color: '#7c3aed' },
    ],
  },
  {
    id: 'agent-burst',
    labelZh: 'Agent 工具返回连续双波峰',
    labelEn: 'Agent Tool-Return Double Burst',
    descZh: '连续 3 个 2K~3K 的网页/代码检索返回，观察 Token Budget 如何平滑切分吸收算力',
    descEn: 'Three rapid 2K-3K tool observations arrive back-to-back during active serving',
    activeDecodeUsers: 6,
    totalDecodeSteps: 32,
    tokenBudget: 512,
    tpotSlaMs: 45,
    arrivals: [
      { id: 'P1', label: 'Search-2.5K', arrivalStep: 3, promptTokens: 2560, color: '#2563eb' },
      { id: 'P2', label: 'Code-3K', arrivalStep: 11, promptTokens: 3072, color: '#d97706' },
      { id: 'P3', label: 'Log-2K', arrivalStep: 20, promptTokens: 2048, color: '#059669' },
    ],
  },
];

function computePercentile(values: number[], pct: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((pct / 100) * sorted.length));
  return sorted[idx];
}

/**
 * Roofline-grounded forward-pass latency model for piggybacked Decode + Prefill chunks:
 * - Decode alone is memory-bound (reads weights + KV -> ~18 ms floor) with ~85% Tensor Cores idle!
 * - Adding up to ~256-384 prefill tokens piggybacks into those idle Tensor Cores with small marginal latency!
 * - Beyond the hardware ridge point (~300 tokens), step latency scales linearly with compute FLOPs.
 */
function estimateStepDurationMs(
  decodeTokens: number,
  prefillChunkTokens: number,
  baseDecodeMs = 18
): number {
  const memTimeMs = baseDecodeMs + decodeTokens * 0.45 + prefillChunkTokens * 0.004;
  // Compute-bound line crosses ~18 ms around ~260 tokens (realistic H100 BF16 Ridge Point!)
  const computeTimeMs = (decodeTokens + prefillChunkTokens) * 0.072;
  return Math.max(memTimeMs, computeTimeMs);
}

function runChunkedMode(
  mode: 'standard' | 'chunked',
  activeDecodeUsers: number,
  totalDecodeSteps: number,
  tokenBudget: number,
  tpotSlaMs: number,
  arrivals: ChunkedPromptArrival[]
): ChunkedRunResult {
  const budget = Math.max(64, Math.round(tokenBudget));
  const queue = arrivals.map((a) => ({
    spec: a,
    remainingTokens: a.promptTokens,
    arrivalTimeMs: -1,
    doneTimeMs: -1,
  }));

  const steps: ChunkedStepRecord[] = [];
  let timeMs = 0;
  let decodeStepsCompleted = 0;
  let stepIdx = 0;
  let pendingDecodeCarryMs = 0; // In standard mode, prefill-only step stalls decode users until next decode step

  const MAX_STEPS = 120;

  while (
    stepIdx < MAX_STEPS &&
    (decodeStepsCompleted < totalDecodeSteps || queue.some((q) => q.remainingTokens > 0))
  ) {
    // Mark arrival timestamps
    for (const q of queue) {
      if (q.arrivalTimeMs < 0 && q.spec.arrivalStep <= decodeStepsCompleted) {
        q.arrivalTimeMs = timeMs;
      }
    }

    const readyPrefill = queue.find(
      (q) => q.arrivalTimeMs >= 0 && q.remainingTokens > 0
    );

    if (mode === 'standard') {
      if (readyPrefill) {
        // Monolithic Prefill-First step: stalls all active decode users!
        const chunk = readyPrefill.remainingTokens;
        const dur = estimateStepDurationMs(0, chunk);
        readyPrefill.remainingTokens = 0;
        timeMs += dur;
        readyPrefill.doneTimeMs = timeMs;
        pendingDecodeCarryMs += dur;

        // Record the stall spike step
        steps.push({
          step: stepIdx,
          timeMs,
          stepDurationMs: dur,
          decodeTokens: 0,
          prefillChunkTokens: chunk,
          activePrefillId: readyPrefill.spec.id,
          activePrefillProgressPct: 100,
          decodeItlMs: dur, // Active decode users visibly frozen for dur ms
          slaViolated: dur > tpotSlaMs,
        });
      } else {
        // Normal Decode step
        const dur = estimateStepDurationMs(activeDecodeUsers, 0);
        const experiencedItl = dur + pendingDecodeCarryMs;
        pendingDecodeCarryMs = 0;
        timeMs += dur;
        decodeStepsCompleted++;

        steps.push({
          step: stepIdx,
          timeMs,
          stepDurationMs: dur,
          decodeTokens: activeDecodeUsers,
          prefillChunkTokens: 0,
          activePrefillId: null,
          activePrefillProgressPct: 0,
          decodeItlMs: experiencedItl,
          slaViolated: experiencedItl > tpotSlaMs,
        });
      }
    } else {
      // Chunked Prefill: piggyback Decode + Prefill chunk within Token Budget!
      const decodeTok = decodeStepsCompleted < totalDecodeSteps ? activeDecodeUsers : 0;
      const prefillBudget = Math.max(32, budget - decodeTok);
      let chunk = 0;
      let activeId: string | null = null;
      let progressPct = 0;

      if (readyPrefill) {
        chunk = Math.min(readyPrefill.remainingTokens, prefillBudget);
        readyPrefill.remainingTokens -= chunk;
        activeId = readyPrefill.spec.id;
        progressPct = Math.round(
          ((readyPrefill.spec.promptTokens - readyPrefill.remainingTokens) /
            readyPrefill.spec.promptTokens) *
            100
        );
      }

      const dur = estimateStepDurationMs(decodeTok, chunk);
      timeMs += dur;
      if (readyPrefill && readyPrefill.remainingTokens === 0) {
        readyPrefill.doneTimeMs = timeMs;
      }
      if (decodeTok > 0) {
        decodeStepsCompleted++;
      }

      steps.push({
        step: stepIdx,
        timeMs,
        stepDurationMs: dur,
        decodeTokens: decodeTok,
        prefillChunkTokens: chunk,
        activePrefillId: activeId,
        activePrefillProgressPct: progressPct,
        decodeItlMs: dur,
        slaViolated: dur > tpotSlaMs,
      });
    }

    stepIdx++;
  }

  const decodeItls = steps
    .filter((s) => s.decodeTokens > 0 || s.prefillChunkTokens > 0)
    .map((s) => s.decodeItlMs);
  const maxItlMs = decodeItls.length > 0 ? Math.max(...decodeItls) : 0;
  const p99ItlMs = computePercentile(decodeItls, 99);
  const avgItlMs =
    decodeItls.length > 0 ? decodeItls.reduce((a, b) => a + b, 0) / decodeItls.length : 0;
  const slaViolations = steps.filter((s) => s.decodeTokens > 0 && s.slaViolated).length;

  const ttfts = queue
    .filter((q) => q.doneTimeMs > 0 && q.arrivalTimeMs >= 0)
    .map((q) => q.doneTimeMs - q.arrivalTimeMs);
  const avgTtftMs = ttfts.length > 0 ? ttfts.reduce((a, b) => a + b, 0) / ttfts.length : 0;

  return {
    mode,
    steps,
    maxItlMs,
    p99ItlMs,
    avgItlMs,
    slaViolations,
    avgTtftMs,
    totalTimeMs: timeMs,
  };
}

export function simulateChunkedPrefill(
  activeDecodeUsers: number,
  totalDecodeSteps: number,
  tokenBudget: number,
  tpotSlaMs: number,
  arrivals: ChunkedPromptArrival[]
): ChunkedComparison {
  const standardRun = runChunkedMode(
    'standard',
    activeDecodeUsers,
    totalDecodeSteps,
    tokenBudget,
    tpotSlaMs,
    arrivals
  );
  const chunkedRun = runChunkedMode(
    'chunked',
    activeDecodeUsers,
    totalDecodeSteps,
    tokenBudget,
    tpotSlaMs,
    arrivals
  );
  const maxItlReductionPct =
    standardRun.maxItlMs > 0
      ? ((standardRun.maxItlMs - chunkedRun.maxItlMs) / standardRun.maxItlMs) * 100
      : 0;
  const slaViolationsPrevented = Math.max(
    0,
    standardRun.slaViolations - chunkedRun.slaViolations
  );
  return {
    standardRun,
    chunkedRun,
    maxItlReductionPct,
    slaViolationsPrevented,
  };
}
