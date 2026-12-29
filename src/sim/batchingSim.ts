export interface BatchRequestSpec {
  id: string;
  label: string;
  arrivalStep: number;
  prefillSteps: number; // Number of prefill iterations (typically 1-2)
  decodeSteps: number;  // Number of decode tokens to generate
  color: string;
}

export type SlotCellKind = 'empty' | 'prefill' | 'decode' | 'bubble';

export interface SlotCell {
  slotIndex: number;
  kind: SlotCellKind;
  reqId: string | null;
  reqLabel: string | null;
  color: string | null;
  tokenProgress?: string; // e.g. "3/8"
}

export interface BatchingStepFrame {
  step: number;
  timeMs: number;
  stepDurationMs: number;
  slots: SlotCell[];
  waitingIds: string[];
  completedIds: string[];
  activeSlots: number;
  bubbleSlots: number;
  tokensGeneratedThisStep: number;
  cumulativeTokens: number;
  cumulativeActiveSlotSteps: number;
  cumulativeBubbleSlotSteps: number;
  cumulativeTotalSlotSteps: number;
}

export interface BatchingRunResult {
  mode: 'static' | 'continuous';
  frames: BatchingStepFrame[];
  totalSteps: number;
  totalTimeMs: number;
  totalOutputTokens: number;
  throughputTokPerSec: number;
  gpuUtilizationPct: number;
  bubbleWastePct: number;
  avgTtftMs: number;
  avgLatencyMs: number;
}

export interface BatchingComparison {
  staticRun: BatchingRunResult;
  continuousRun: BatchingRunResult;
  speedup: number;
  bubbleReductionPct: number;
  maxSteps: number;
}

export interface BatchingPreset {
  id: string;
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
  maxBatchSize: number;
  requests: BatchRequestSpec[];
}

export const REQ_PALETTE = [
  '#2563eb', // blue
  '#059669', // emerald
  '#d97706', // amber
  '#7c3aed', // violet
  '#0891b2', // cyan
  '#e11d48', // rose
  '#4f46e5', // indigo
  '#16a34a', // green
  '#ea580c', // orange
  '#9333ea', // purple
  '#0284c7', // sky
  '#db2777', // pink
];

export const BATCHING_PRESETS: BatchingPreset[] = [
  {
    id: 'mixed-straggler',
    labelZh: '长短请求混跑（典型气泡）',
    labelEn: 'Mixed Short & Long (Classic Bubbles)',
    descZh: '每批夹杂 1 个长思考请求与多个短问答，Static Batching 产生大量 Padding 空等气泡',
    descEn: 'Short Q&A mixed with long reasoning chains exposes severe padding bubbles in Static Batching',
    maxBatchSize: 4,
    requests: [
      { id: 'R1', label: 'R1', arrivalStep: 0, prefillSteps: 1, decodeSteps: 4, color: REQ_PALETTE[0] },
      { id: 'R2', label: 'R2', arrivalStep: 0, prefillSteps: 1, decodeSteps: 14, color: REQ_PALETTE[1] },
      { id: 'R3', label: 'R3', arrivalStep: 0, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[2] },
      { id: 'R4', label: 'R4', arrivalStep: 0, prefillSteps: 1, decodeSteps: 5, color: REQ_PALETTE[3] },
      { id: 'R5', label: 'R5', arrivalStep: 1, prefillSteps: 1, decodeSteps: 6, color: REQ_PALETTE[4] },
      { id: 'R6', label: 'R6', arrivalStep: 2, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[5] },
      { id: 'R7', label: 'R7', arrivalStep: 3, prefillSteps: 1, decodeSteps: 11, color: REQ_PALETTE[6] },
      { id: 'R8', label: 'R8', arrivalStep: 3, prefillSteps: 1, decodeSteps: 4, color: REQ_PALETTE[7] },
      { id: 'R9', label: 'R9', arrivalStep: 5, prefillSteps: 1, decodeSteps: 5, color: REQ_PALETTE[8] },
      { id: 'R10', label: 'R10', arrivalStep: 6, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[9] },
      { id: 'R11', label: 'R11', arrivalStep: 7, prefillSteps: 1, decodeSteps: 6, color: REQ_PALETTE[10] },
      { id: 'R12', label: 'R12', arrivalStep: 8, prefillSteps: 1, decodeSteps: 4, color: REQ_PALETTE[11] },
    ],
  },
  {
    id: 'cot-extreme',
    labelZh: '极端长 CoT 拖尾场景',
    labelEn: 'Extreme CoT Straggler',
    descZh: '1 个超长推理请求（20 步）把同批 3 个短请求彻底锁死在 Static 队列中',
    descEn: 'One 20-step reasoning request stalls an entire static batch while Continuous flies through',
    maxBatchSize: 4,
    requests: [
      { id: 'R1', label: 'R1(CoT)', arrivalStep: 0, prefillSteps: 2, decodeSteps: 20, color: REQ_PALETTE[5] },
      { id: 'R2', label: 'R2', arrivalStep: 0, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[0] },
      { id: 'R3', label: 'R3', arrivalStep: 0, prefillSteps: 1, decodeSteps: 2, color: REQ_PALETTE[1] },
      { id: 'R4', label: 'R4', arrivalStep: 0, prefillSteps: 1, decodeSteps: 4, color: REQ_PALETTE[2] },
      { id: 'R5', label: 'R5', arrivalStep: 1, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[3] },
      { id: 'R6', label: 'R6', arrivalStep: 1, prefillSteps: 1, decodeSteps: 4, color: REQ_PALETTE[4] },
      { id: 'R7', label: 'R7', arrivalStep: 2, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[6] },
      { id: 'R8', label: 'R8', arrivalStep: 2, prefillSteps: 1, decodeSteps: 5, color: REQ_PALETTE[7] },
      { id: 'R9', label: 'R9', arrivalStep: 4, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[8] },
      { id: 'R10', label: 'R10', arrivalStep: 5, prefillSteps: 1, decodeSteps: 4, color: REQ_PALETTE[9] },
      { id: 'R11', label: 'R11', arrivalStep: 6, prefillSteps: 1, decodeSteps: 4, color: REQ_PALETTE[10] },
      { id: 'R12', label: 'R12', arrivalStep: 7, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[11] },
      { id: 'R13', label: 'R13', arrivalStep: 8, prefillSteps: 1, decodeSteps: 4, color: REQ_PALETTE[0] },
      { id: 'R14', label: 'R14', arrivalStep: 9, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[1] },
    ],
  },
  {
    id: 'high-concurrency',
    labelZh: '6 槽高并发突发流',
    labelEn: '6-Slot High-Concurrency Burst',
    descZh: 'B_max=6 突发流量，观察迭代级调度如何持续拉满 100% 槽位利用率',
    descEn: 'B_max=6 burst arrival showing iteration-level scheduling sustaining near-100% slot fill',
    maxBatchSize: 6,
    requests: [
      { id: 'R1', label: 'R1', arrivalStep: 0, prefillSteps: 1, decodeSteps: 10, color: REQ_PALETTE[0] },
      { id: 'R2', label: 'R2', arrivalStep: 0, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[1] },
      { id: 'R3', label: 'R3', arrivalStep: 0, prefillSteps: 1, decodeSteps: 5, color: REQ_PALETTE[2] },
      { id: 'R4', label: 'R4', arrivalStep: 0, prefillSteps: 1, decodeSteps: 12, color: REQ_PALETTE[3] },
      { id: 'R5', label: 'R5', arrivalStep: 0, prefillSteps: 1, decodeSteps: 4, color: REQ_PALETTE[4] },
      { id: 'R6', label: 'R6', arrivalStep: 0, prefillSteps: 1, decodeSteps: 2, color: REQ_PALETTE[5] },
      { id: 'R7', label: 'R7', arrivalStep: 1, prefillSteps: 1, decodeSteps: 6, color: REQ_PALETTE[6] },
      { id: 'R8', label: 'R8', arrivalStep: 1, prefillSteps: 1, decodeSteps: 4, color: REQ_PALETTE[7] },
      { id: 'R9', label: 'R9', arrivalStep: 2, prefillSteps: 1, decodeSteps: 8, color: REQ_PALETTE[8] },
      { id: 'R10', label: 'R10', arrivalStep: 2, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[9] },
      { id: 'R11', label: 'R11', arrivalStep: 3, prefillSteps: 1, decodeSteps: 5, color: REQ_PALETTE[10] },
      { id: 'R12', label: 'R12', arrivalStep: 4, prefillSteps: 1, decodeSteps: 4, color: REQ_PALETTE[11] },
      { id: 'R13', label: 'R13', arrivalStep: 5, prefillSteps: 1, decodeSteps: 6, color: REQ_PALETTE[0] },
      { id: 'R14', label: 'R14', arrivalStep: 5, prefillSteps: 1, decodeSteps: 3, color: REQ_PALETTE[1] },
    ],
  },
];

interface ActiveSeqState {
  spec: BatchRequestSpec;
  prefillDone: number;
  decodeDone: number;
  finishedInBatch: boolean; // Used by Static Batching to hold slot as bubble until batch drains
  arrivalTimeMs: number;
  firstTokenTimeMs: number | null;
  finishTimeMs: number | null;
}

function runSingleBatchingMode(
  mode: 'static' | 'continuous',
  requests: BatchRequestSpec[],
  maxBatchSize: number,
  baseStepMs = 22
): BatchingRunResult {
  const B = Math.max(1, Math.min(8, Math.round(maxBatchSize)));
  const sorted = [...requests].sort((a, b) => a.arrivalStep - b.arrivalStep);

  const slots: (ActiveSeqState | null)[] = Array(B).fill(null);
  const waiting: ActiveSeqState[] = [];
  const completed: ActiveSeqState[] = [];
  let nextIdx = 0;

  const frames: BatchingStepFrame[] = [];
  let step = 0;
  let currentTimeMs = 0;
  let cumTokens = 0;
  let cumActiveSlotSteps = 0;
  let cumBubbleSlotSteps = 0;
  let cumTotalSlotSteps = 0;

  const MAX_SAFE_STEPS = 200;

  while (step < MAX_SAFE_STEPS) {
    // 1. Enqueue newly arrived requests
    while (nextIdx < sorted.length && sorted[nextIdx].arrivalStep <= step) {
      waiting.push({
        spec: sorted[nextIdx],
        prefillDone: 0,
        decodeDone: 0,
        finishedInBatch: false,
        arrivalTimeMs: currentTimeMs,
        firstTokenTimeMs: null,
        finishTimeMs: null,
      });
      nextIdx++;
    }

    // 2. Evict / Admit according to mode
    if (mode === 'static') {
      const anyStillRunning = slots.some((s) => s !== null && !s.finishedInBatch);
      if (!anyStillRunning) {
        // Drain entire completed batch
        for (let i = 0; i < B; i++) {
          if (slots[i] !== null) {
            slots[i] = null;
          }
        }
        // Admit new static batch
        for (let i = 0; i < B && waiting.length > 0; i++) {
          slots[i] = waiting.shift()!;
        }
      }
    } else {
      // Continuous Batching: immediately refill any empty slot
      for (let i = 0; i < B; i++) {
        if (slots[i] === null && waiting.length > 0) {
          slots[i] = waiting.shift()!;
        }
      }
    }

    const hasWork = slots.some((s) => s !== null);
    if (!hasWork) {
      if (nextIdx >= sorted.length && waiting.length === 0) {
        break;
      }
      // Idle step waiting for future arrival
      step++;
      currentTimeMs += baseStepMs;
      continue;
    }

    // 3. Execute one forward iteration
    const prefillCountThisStep = slots.filter(
      (s) => s !== null && !s.finishedInBatch && s.prefillDone < s.spec.prefillSteps
    ).length;
    const activeCount = slots.filter((s) => s !== null && !s.finishedInBatch).length;
    // Realistic step duration: base memory-bound cost + small batch scaling + prefill compute proportional to prefilling requests
    const stepDurationMs =
      baseStepMs * (1 + 0.04 * Math.max(0, activeCount - 1)) + prefillCountThisStep * 6;

    const cellSnapshot: SlotCell[] = [];
    let activeSlots = 0;
    let bubbleSlots = 0;
    let tokensThisStep = 0;

    for (let i = 0; i < B; i++) {
      const s = slots[i];
      if (!s) {
        cellSnapshot.push({
          slotIndex: i,
          kind: 'empty',
          reqId: null,
          reqLabel: null,
          color: null,
        });
      } else if (s.finishedInBatch) {
        bubbleSlots++;
        cellSnapshot.push({
          slotIndex: i,
          kind: 'bubble',
          reqId: s.spec.id,
          reqLabel: s.spec.label,
          color: s.spec.color,
          tokenProgress: 'PAD',
        });
      } else if (s.prefillDone < s.spec.prefillSteps) {
        activeSlots++;
        s.prefillDone++;
        cellSnapshot.push({
          slotIndex: i,
          kind: 'prefill',
          reqId: s.spec.id,
          reqLabel: s.spec.label,
          color: s.spec.color,
          tokenProgress: `P${s.prefillDone}/${s.spec.prefillSteps}`,
        });
        if (s.prefillDone >= s.spec.prefillSteps && s.firstTokenTimeMs === null) {
          s.firstTokenTimeMs = currentTimeMs + stepDurationMs;
        }
      } else {
        activeSlots++;
        s.decodeDone++;
        tokensThisStep++;
        cellSnapshot.push({
          slotIndex: i,
          kind: 'decode',
          reqId: s.spec.id,
          reqLabel: s.spec.label,
          color: s.spec.color,
          tokenProgress: `${s.decodeDone}/${s.spec.decodeSteps}`,
        });
        if (s.decodeDone >= s.spec.decodeSteps) {
          s.finishTimeMs = currentTimeMs + stepDurationMs;
          completed.push(s);
          if (mode === 'static') {
            s.finishedInBatch = true;
          } else {
            slots[i] = null;
          }
        }
      }
    }

    currentTimeMs += stepDurationMs;
    cumTokens += tokensThisStep;
    cumActiveSlotSteps += activeSlots;
    cumBubbleSlotSteps += bubbleSlots;
    cumTotalSlotSteps += B;

    frames.push({
      step,
      timeMs: currentTimeMs,
      stepDurationMs,
      slots: cellSnapshot,
      waitingIds: waiting.map((w) => w.spec.id),
      completedIds: completed.map((c) => c.spec.id),
      activeSlots,
      bubbleSlots,
      tokensGeneratedThisStep: tokensThisStep,
      cumulativeTokens: cumTokens,
      cumulativeActiveSlotSteps: cumActiveSlotSteps,
      cumulativeBubbleSlotSteps: cumBubbleSlotSteps,
      cumulativeTotalSlotSteps: cumTotalSlotSteps,
    });

    step++;
  }

  const totalSteps = frames.length;
  const totalTimeMs = currentTimeMs;
  const throughputTokPerSec = totalTimeMs > 0 ? cumTokens / (totalTimeMs / 1000) : 0;
  const gpuUtilizationPct =
    cumTotalSlotSteps > 0 ? (cumActiveSlotSteps / cumTotalSlotSteps) * 100 : 0;
  const bubbleWastePct =
    cumTotalSlotSteps > 0 ? (cumBubbleSlotSteps / cumTotalSlotSteps) * 100 : 0;

  const ttfts = completed
    .filter((c) => c.firstTokenTimeMs !== null)
    .map((c) => (c.firstTokenTimeMs ?? 0) - c.arrivalTimeMs);
  const latencies = completed
    .filter((c) => c.finishTimeMs !== null)
    .map((c) => (c.finishTimeMs ?? 0) - c.arrivalTimeMs);

  const avgTtftMs = ttfts.length > 0 ? ttfts.reduce((a, b) => a + b, 0) / ttfts.length : 0;
  const avgLatencyMs =
    latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;

  return {
    mode,
    frames,
    totalSteps,
    totalTimeMs,
    totalOutputTokens: cumTokens,
    throughputTokPerSec,
    gpuUtilizationPct,
    bubbleWastePct,
    avgTtftMs,
    avgLatencyMs,
  };
}

export function simulateBatchingComparison(
  requests: BatchRequestSpec[],
  maxBatchSize: number
): BatchingComparison {
  const staticRun = runSingleBatchingMode('static', requests, maxBatchSize);
  const continuousRun = runSingleBatchingMode('continuous', requests, maxBatchSize);
  const speedup =
    continuousRun.totalTimeMs > 0 ? staticRun.totalTimeMs / continuousRun.totalTimeMs : 1;
  const bubbleReductionPct = Math.max(0, staticRun.bubbleWastePct - continuousRun.bubbleWastePct);
  return {
    staticRun,
    continuousRun,
    speedup,
    bubbleReductionPct,
    maxSteps: Math.max(staticRun.totalSteps, continuousRun.totalSteps),
  };
}
