export type PreemptionPolicy = 'recompute' | 'swap';

export interface PagedRequestSpec {
  id: string;
  label: string;
  arrivalStep: number;
  promptTokens: number;
  outputTokens: number;
  color: string;
}

export interface PhysicalBlockState {
  blockId: number;
  status: 'free' | 'allocated';
  ownerReqId: string | null;
  ownerColor: string | null;
  logicalIdx: number | null;
  tokensUsed: number;
  blockSize: number;
}

export interface RequestBlockTableRow {
  reqId: string;
  label: string;
  color: string;
  status: 'waiting' | 'running' | 'swapped' | 'completed';
  currentTokens: number;
  targetTokens: number;
  physicalBlocks: number[];
  preemptCount: number;
}

export interface PagedStepSnapshot {
  step: number;
  timeMs: number;
  blocks: PhysicalBlockState[];
  cpuSwappedBlocks: { reqId: string; color: string; logicalIdx: number; tokensUsed: number }[];
  requestTables: RequestBlockTableRow[];
  allocatedBlockCount: number;
  freeBlockCount: number;
  /** PagedAttention internal waste (only last-block unused slots) */
  pagedWastePct: number;
  /** Contiguous naive baseline waste (reserving maxSeqLen per active request) */
  contiguousWastePct: number;
  contiguousMaxConcurrent: number;
  pagedActiveCount: number;
  preemptionEvent: string | null;
  cumulativePreemptions: number;
  cumulativePreemptionOverheadMs: number;
}

export interface PagedSimulationResult {
  policy: PreemptionPolicy;
  totalBlocks: number;
  blockSize: number;
  maxSeqLenReserve: number;
  snapshots: PagedStepSnapshot[];
  totalSteps: number;
  totalTimeMs: number;
  totalPreemptions: number;
  preemptionOverheadMs: number;
  avgPagedWastePct: number;
  avgContiguousWastePct: number;
  peakConcurrentPaged: number;
  maxConcurrentContiguous: number;
}

export interface PagedDualComparison {
  recomputeRun: PagedSimulationResult;
  swapRun: PagedSimulationResult;
  recomputeAdvantageMs: number;
}

export interface PagedPreset {
  id: string;
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
  totalBlocks: number;
  blockSize: number;
  maxSeqLenReserve: number;
  requests: PagedRequestSpec[];
}

const PALETTE = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#0891b2', '#e11d48', '#4f46e5', '#ea580c'];

export const PAGED_PRESETS: PagedPreset[] = [
  {
    id: 'memory-pressure',
    labelZh: '显存打满触发 LIFO 抢占（Recompute vs Swap）',
    labelEn: 'HBM Saturation & LIFO Preemption',
    descZh: '24 个物理块并发增长直至 HBM 耗尽，真实触发 LIFO 抢占并对比重计算 vs PCIe Swap 耗时',
    descEn: '24 physical HBM blocks saturate mid-decode, triggering LIFO preemption comparing Recompute vs PCIe Swap',
    totalBlocks: 24,
    blockSize: 16,
    maxSeqLenReserve: 128,
    requests: [
      { id: 'R1', label: 'R1', arrivalStep: 0, promptTokens: 42, outputTokens: 52, color: PALETTE[0] },
      { id: 'R2', label: 'R2', arrivalStep: 0, promptTokens: 38, outputTokens: 64, color: PALETTE[1] },
      { id: 'R3', label: 'R3', arrivalStep: 1, promptTokens: 50, outputTokens: 60, color: PALETTE[2] },
      { id: 'R4', label: 'R4', arrivalStep: 2, promptTokens: 45, outputTokens: 70, color: PALETTE[3] },
      { id: 'R5', label: 'R5', arrivalStep: 3, promptTokens: 36, outputTokens: 56, color: PALETTE[4] },
      { id: 'R6', label: 'R6', arrivalStep: 6, promptTokens: 30, outputTokens: 40, color: PALETTE[5] },
    ],
  },
  {
    id: 'zero-frag',
    labelZh: '高并发碎片对比（零外部碎片）',
    labelEn: 'Zero External Fragmentation',
    descZh: '32 个物理块演示非连续动态分配：传统连续预留仅装 4 路且浪费 >60%，Paged 轻松跑 7 路',
    descEn: '32 blocks showing non-contiguous allocation: Naive contiguous fits only 4 reqs with >60% waste vs 7 in Paged',
    totalBlocks: 32,
    blockSize: 16,
    maxSeqLenReserve: 128,
    requests: [
      { id: 'R1', label: 'R1', arrivalStep: 0, promptTokens: 28, outputTokens: 36, color: PALETTE[0] },
      { id: 'R2', label: 'R2', arrivalStep: 0, promptTokens: 35, outputTokens: 22, color: PALETTE[1] },
      { id: 'R3', label: 'R3', arrivalStep: 0, promptTokens: 20, outputTokens: 48, color: PALETTE[2] },
      { id: 'R4', label: 'R4', arrivalStep: 0, promptTokens: 44, outputTokens: 18, color: PALETTE[3] },
      { id: 'R5', label: 'R5', arrivalStep: 1, promptTokens: 24, outputTokens: 32, color: PALETTE[4] },
      { id: 'R6', label: 'R6', arrivalStep: 1, promptTokens: 30, outputTokens: 26, color: PALETTE[5] },
      { id: 'R7', label: 'R7', arrivalStep: 2, promptTokens: 18, outputTokens: 38, color: PALETTE[6] },
    ],
  },
];

interface InternalPagedReq {
  spec: PagedRequestSpec;
  status: 'pending' | 'waiting' | 'running' | 'swapped' | 'completed';
  currentTokens: number;
  targetTokens: number;
  physicalBlocks: number[];
  swappedBlockTokens: number[];
  preemptCount: number;
  admittedOrder: number;
}

/**
 * Deterministic PagedAttention simulator tracking exact physical block allocation,
 * last-block internal fragmentation, and authentic LIFO preemption (Recompute vs Swap).
 */
export function runPagedAttentionSim(
  requests: PagedRequestSpec[],
  totalBlocks: number,
  blockSize: number,
  maxSeqLenReserve: number,
  policy: PreemptionPolicy,
  pcieBandwidthGBps = 32
): PagedSimulationResult {
  const N = Math.max(8, Math.min(64, Math.round(totalBlocks)));
  const BSize = Math.max(4, Math.round(blockSize));
  const maxReserveBlocks = Math.max(2, Math.ceil(maxSeqLenReserve / BSize));
  const maxConcurrentContiguous = Math.max(1, Math.floor(N / maxReserveBlocks));

  const blocks: PhysicalBlockState[] = Array.from({ length: N }, (_, i) => ({
    blockId: i,
    status: 'free',
    ownerReqId: null,
    ownerColor: null,
    logicalIdx: null,
    tokensUsed: 0,
    blockSize: BSize,
  }));

  const reqs: InternalPagedReq[] = requests.map((spec) => ({
    spec,
    status: 'pending',
    currentTokens: 0,
    targetTokens: spec.promptTokens + spec.outputTokens,
    physicalBlocks: [],
    swappedBlockTokens: [],
    preemptCount: 0,
    admittedOrder: -1,
  }));

  let admitSeq = 0;
  let step = 0;
  let timeMs = 0;
  let totalPreemptions = 0;
  let preemptionOverheadMs = 0;
  let peakConcurrentPaged = 0;

  // Model realistic per-block KV size (~48 MB per block on a 70B BF16 GPU shard):
  // - PCIe 32 GB/s swap transfer = 48 MB / 32,768 MB/s = 1.46 ms/block + ~2.5 ms PCIe sync overhead per swap event
  // - HBM 3.35 TB/s recompute in Prefill compute-bound ~0.42 ms/block + ~0.6 ms kernel launch
  const kvMBPerBlock = 48;
  const swapMsPerBlock = (kvMBPerBlock / (Math.max(4, pcieBandwidthGBps) * 1024)) * 1000;
  const recomputeMsPerBlock = 0.42;

  const getFreeBlockIds = () =>
    blocks.filter((b) => b.status === 'free').map((b) => b.blockId);

  const allocateBlockFor = (req: InternalPagedReq, tokensInBlock: number): boolean => {
    // Pick scattered free block (deterministic pseudo-noncontiguous to highlight PagedAttention block tables!)
    const freeIds = getFreeBlockIds();
    if (freeIds.length === 0) return false;
    // Choose a deterministic non-trivial index when multiple blocks are free so fragmentation resistance is visible
    const rawIdx = req.physicalBlocks.length * 3 + Math.max(0, req.admittedOrder) * 5;
    const pickIdx = ((rawIdx % freeIds.length) + freeIds.length) % freeIds.length;
    const blockId = freeIds[pickIdx];
    const blk = blocks[blockId];
    blk.status = 'allocated';
    blk.ownerReqId = req.spec.id;
    blk.ownerColor = req.spec.color;
    blk.logicalIdx = req.physicalBlocks.length;
    blk.tokensUsed = Math.min(BSize, tokensInBlock);
    req.physicalBlocks.push(blockId);
    return true;
  };

  const freeAllBlocksOf = (req: InternalPagedReq) => {
    for (const bid of req.physicalBlocks) {
      const blk = blocks[bid];
      blk.status = 'free';
      blk.ownerReqId = null;
      blk.ownerColor = null;
      blk.logicalIdx = null;
      blk.tokensUsed = 0;
    }
    req.physicalBlocks = [];
  };

  const snapshots: PagedStepSnapshot[] = [];
  const TOKENS_PER_SIM_STEP = 8; // Advance 8 decode tokens per visual step for crisp playback length (~18-30 steps)
  const BASE_STEP_MS = 18;
  const MAX_STEPS = 120;

  while (step < MAX_STEPS) {
    let eventMsg: string | null = null;

    // 1. Arrivals
    for (const r of reqs) {
      if (r.status === 'pending' && r.spec.arrivalStep <= step) {
        r.status = 'waiting';
      }
    }

    // 2. Try to resume swapped requests first (Swap policy) or waiting requests
    const swappedQueue = reqs
      .filter((r) => r.status === 'swapped')
      .sort((a, b) => a.admittedOrder - b.admittedOrder);
    for (const r of swappedQueue) {
      const blocksNeeded = r.swappedBlockTokens.length;
      if (getFreeBlockIds().length >= blocksNeeded) {
        for (const tokCnt of r.swappedBlockTokens) {
          allocateBlockFor(r, tokCnt);
        }
        r.swappedBlockTokens = [];
        r.status = 'running';
        const swapInMs = blocksNeeded * swapMsPerBlock + 2.0;
        preemptionOverheadMs += swapInMs;
        timeMs += swapInMs;
        eventMsg = `Swap-In ${r.spec.id} (${blocksNeeded} blocks from CPU RAM, +${swapInMs.toFixed(1)} ms PCIe)`;
      }
    }

    const waitingQueue = reqs
      .filter((r) => r.status === 'waiting')
      .sort((a, b) => a.spec.arrivalStep - b.spec.arrivalStep);
    for (const r of waitingQueue) {
      const initTokens = r.currentTokens > 0 ? r.currentTokens : r.spec.promptTokens;
      const blocksNeeded = Math.ceil(initTokens / BSize);
      if (getFreeBlockIds().length >= blocksNeeded) {
        if (r.admittedOrder < 0) {
          r.admittedOrder = admitSeq++;
        }
        let rem = initTokens;
        for (let i = 0; i < blocksNeeded; i++) {
          const fill = Math.min(BSize, rem);
          allocateBlockFor(r, fill);
          rem -= fill;
        }
        r.currentTokens = initTokens;
        r.status = 'running';
        if (r.preemptCount > 0) {
          const recomputeMs = blocksNeeded * recomputeMsPerBlock + 0.8;
          preemptionOverheadMs += recomputeMs;
          timeMs += recomputeMs;
          eventMsg = `Recompute ${r.spec.id} (${initTokens} tok via HBM, +${recomputeMs.toFixed(1)} ms)`;
        }
      }
    }

    // 3. Advance running requests (decode TOKENS_PER_SIM_STEP tokens)
    const running = reqs
      .filter((r) => r.status === 'running')
      .sort((a, b) => a.admittedOrder - b.admittedOrder);

    if (running.length === 0) {
      const allDone = reqs.every((r) => r.status === 'completed');
      if (allDone) break;
      step++;
      timeMs += BASE_STEP_MS;
      continue;
    }

    peakConcurrentPaged = Math.max(peakConcurrentPaged, running.length);

    for (const r of running) {
      if (r.status !== 'running') continue; // Might have been preempted earlier in this same loop
      const nextTokens = Math.min(r.targetTokens, r.currentTokens + TOKENS_PER_SIM_STEP);
      const neededBlocks = Math.ceil(nextTokens / BSize);
      const extraNeeded = neededBlocks - r.physicalBlocks.length;

      if (extraNeeded > 0) {
        // Need new physical blocks — trigger LIFO preemption if HBM full!
        while (getFreeBlockIds().length < extraNeeded) {
          // Pick LIFO victim among OTHER running requests (most recently admitted)
          const candidates = reqs
            .filter((cand) => cand.status === 'running' && cand.spec.id !== r.spec.id)
            .sort((a, b) => b.admittedOrder - a.admittedOrder);
          const victim = candidates[0];
          if (!victim) break;

          const victimBlockCount = victim.physicalBlocks.length;
          victim.preemptCount++;
          totalPreemptions++;

          if (policy === 'recompute') {
            freeAllBlocksOf(victim);
            victim.status = 'waiting';
            eventMsg = `LIFO Preempt ${victim.spec.id} → Recompute (freed ${victimBlockCount} HBM blocks immediately)`;
          } else {
            victim.swappedBlockTokens = victim.physicalBlocks.map(
              (bid) => blocks[bid].tokensUsed
            );
            freeAllBlocksOf(victim);
            victim.status = 'swapped';
            const swapOutMs = victimBlockCount * swapMsPerBlock + 2.0;
            preemptionOverheadMs += swapOutMs;
            timeMs += swapOutMs;
            eventMsg = `LIFO Preempt ${victim.spec.id} → Swap-Out (${victimBlockCount} blocks over PCIe, +${swapOutMs.toFixed(1)} ms)`;
          }
        }

        // Allocate needed blocks if now available
        if (getFreeBlockIds().length >= extraNeeded) {
          // Fill previous last block completely first
          if (r.physicalBlocks.length > 0) {
            const lastId = r.physicalBlocks[r.physicalBlocks.length - 1];
            blocks[lastId].tokensUsed = BSize;
          }
          let rem = nextTokens - r.physicalBlocks.length * BSize;
          for (let k = 0; k < extraNeeded; k++) {
            const fill = Math.min(BSize, Math.max(1, rem));
            allocateBlockFor(r, fill);
            rem -= fill;
          }
          r.currentTokens = nextTokens;
        }
      } else {
        // Fits inside current last block
        r.currentTokens = nextTokens;
        if (r.physicalBlocks.length > 0) {
          const lastId = r.physicalBlocks[r.physicalBlocks.length - 1];
          const mod = r.currentTokens % BSize;
          blocks[lastId].tokensUsed = mod === 0 ? BSize : mod;
        }
      }
    }

    // 4. Snapshot BEFORE freeing just-completed requests so their peak blocks are visible, then free completed
    const activeAfter = reqs.filter((r) => r.status === 'running');
    const allocatedBlocks = blocks.filter((b) => b.status === 'allocated');
    const totalAllocatedSlots = allocatedBlocks.length * BSize;
    const totalUsedTokenSlots = allocatedBlocks.reduce((acc, b) => acc + b.tokensUsed, 0);
    const pagedWastePct =
      totalAllocatedSlots > 0
        ? ((totalAllocatedSlots - totalUsedTokenSlots) / totalAllocatedSlots) * 100
        : 0;

    // Contiguous reservation baseline: each admitted request (capped at maxConcurrentContiguous) reserves maxSeqLenReserve slots
    const contiguousActive = activeAfter.slice(0, maxConcurrentContiguous);
    const contiguousReservedSlots = contiguousActive.length * maxSeqLenReserve;
    const contiguousUsedSlots = contiguousActive.reduce(
      (acc, r) => acc + Math.min(maxSeqLenReserve, r.currentTokens),
      0
    );
    const contiguousWastePct =
      contiguousReservedSlots > 0
        ? ((contiguousReservedSlots - contiguousUsedSlots) / contiguousReservedSlots) * 100
        : 0;

    const cpuSwappedBlocks = reqs
      .filter((r) => r.status === 'swapped')
      .flatMap((r) =>
        r.swappedBlockTokens.map((toks, idx) => ({
          reqId: r.spec.id,
          color: r.spec.color,
          logicalIdx: idx,
          tokensUsed: toks,
        }))
      );

    timeMs += BASE_STEP_MS;

    snapshots.push({
      step,
      timeMs,
      blocks: blocks.map((b) => ({ ...b })),
      cpuSwappedBlocks,
      requestTables: reqs
        .filter((r) => r.status !== 'pending')
        .map((r) => ({
          reqId: r.spec.id,
          label: r.spec.label,
          color: r.spec.color,
          status: r.status === 'pending' ? 'waiting' : r.status,
          currentTokens: r.currentTokens,
          targetTokens: r.targetTokens,
          physicalBlocks: [...r.physicalBlocks],
          preemptCount: r.preemptCount,
        })),
      allocatedBlockCount: allocatedBlocks.length,
      freeBlockCount: N - allocatedBlocks.length,
      pagedWastePct,
      contiguousWastePct,
      contiguousMaxConcurrent: maxConcurrentContiguous,
      pagedActiveCount: activeAfter.length,
      preemptionEvent: eventMsg,
      cumulativePreemptions: totalPreemptions,
      cumulativePreemptionOverheadMs: preemptionOverheadMs,
    });

    // Free completed requests for the NEXT step
    for (const r of reqs) {
      if (r.status === 'running' && r.currentTokens >= r.targetTokens) {
        freeAllBlocksOf(r);
        r.status = 'completed';
      }
    }

    step++;
  }

  const avgPagedWastePct =
    snapshots.length > 0
      ? snapshots.reduce((s, f) => s + f.pagedWastePct, 0) / snapshots.length
      : 0;
  const avgContiguousWastePct =
    snapshots.length > 0
      ? snapshots.reduce((s, f) => s + f.contiguousWastePct, 0) / snapshots.length
      : 0;

  return {
    policy,
    totalBlocks: N,
    blockSize: BSize,
    maxSeqLenReserve,
    snapshots,
    totalSteps: snapshots.length,
    totalTimeMs: timeMs,
    totalPreemptions,
    preemptionOverheadMs,
    avgPagedWastePct,
    avgContiguousWastePct,
    peakConcurrentPaged,
    maxConcurrentContiguous,
  };
}

export function simulatePagedComparison(
  requests: PagedRequestSpec[],
  totalBlocks: number,
  blockSize: number,
  maxSeqLenReserve: number,
  pcieBandwidthGBps = 32
): PagedDualComparison {
  const recomputeRun = runPagedAttentionSim(
    requests,
    totalBlocks,
    blockSize,
    maxSeqLenReserve,
    'recompute',
    pcieBandwidthGBps
  );
  const swapRun = runPagedAttentionSim(
    requests,
    totalBlocks,
    blockSize,
    maxSeqLenReserve,
    'swap',
    pcieBandwidthGBps
  );
  return {
    recomputeRun,
    swapRun,
    recomputeAdvantageMs: swapRun.preemptionOverheadMs - recomputeRun.preemptionOverheadMs,
  };
}
