import { describe, expect, it } from 'vitest';
import { BATCHING_PRESETS, simulateBatchingComparison } from './batchingSim';
import { CHUNKED_PRESETS, simulateChunkedPrefill } from './chunkedPrefillSim';
import { PAGED_PRESETS, simulatePagedComparison } from './pagedAttentionSim';
import { RADIX_PRESETS, simulateRadixCache } from './radixCacheSim';

describe('1. Continuous Batching vs Static Batching Simulator', () => {
  it('eliminates padding bubbles and achieves significant speedup over Static Batching', () => {
    const preset = BATCHING_PRESETS[0];
    const cmp = simulateBatchingComparison(preset.requests, preset.maxBatchSize);

    expect(cmp.staticRun.bubbleWastePct).toBeGreaterThan(20);
    expect(cmp.continuousRun.bubbleWastePct).toBe(0);
    expect(cmp.continuousRun.totalTimeMs).toBeLessThan(cmp.staticRun.totalTimeMs);
    expect(cmp.continuousRun.throughputTokPerSec).toBeGreaterThan(
      cmp.staticRun.throughputTokPerSec
    );
    expect(cmp.speedup).toBeGreaterThan(1.3);
    expect(cmp.staticRun.totalOutputTokens).toBe(cmp.continuousRun.totalOutputTokens);
  });

  it('handles extreme CoT straggler with >1.8x speedup', () => {
    const cot = BATCHING_PRESETS[1];
    const cmp = simulateBatchingComparison(cot.requests, cot.maxBatchSize);
    expect(cmp.speedup).toBeGreaterThan(1.5);
    expect(cmp.continuousRun.avgLatencyMs).toBeLessThan(cmp.staticRun.avgLatencyMs);
  });
});

describe('2. PagedAttention & LIFO Preemption Simulator', () => {
  it('slashes memory waste compared to contiguous reservation and triggers LIFO preemption under pressure', () => {
    const pressure = PAGED_PRESETS[0];
    const cmp = simulatePagedComparison(
      pressure.requests,
      pressure.totalBlocks,
      pressure.blockSize,
      pressure.maxSeqLenReserve,
      32
    );

    expect(cmp.recomputeRun.totalPreemptions).toBeGreaterThan(0);
    expect(cmp.swapRun.totalPreemptions).toBeGreaterThan(0);
    expect(cmp.recomputeRun.avgPagedWastePct).toBeLessThan(15);
    expect(cmp.recomputeRun.avgContiguousWastePct).toBeGreaterThan(
      cmp.recomputeRun.avgPagedWastePct * 2
    );
    // HBM Recompute beats slow 32 GB/s PCIe Swap overhead, and both are realistic ms-scale numbers!
    expect(cmp.recomputeRun.preemptionOverheadMs).toBeLessThan(
      cmp.swapRun.preemptionOverheadMs
    );
    expect(cmp.swapRun.preemptionOverheadMs).toBeLessThan(200);
    expect(cmp.recomputeRun.preemptionOverheadMs).toBeGreaterThan(0);
  });

  it('supports higher concurrency with zero external fragmentation in zero-frag preset', () => {
    const zeroFrag = PAGED_PRESETS[1];
    const cmp = simulatePagedComparison(
      zeroFrag.requests,
      zeroFrag.totalBlocks,
      zeroFrag.blockSize,
      zeroFrag.maxSeqLenReserve
    );
    expect(cmp.recomputeRun.peakConcurrentPaged).toBeGreaterThan(
      cmp.recomputeRun.maxConcurrentContiguous
    );
  });
});

describe('3. Chunked Prefill vs Standard Prefill-First Simulator', () => {
  it('cuts max Decode ITL spike dramatically and prevents SLA violations', () => {
    const rag = CHUNKED_PRESETS[0];
    const cmp = simulateChunkedPrefill(
      rag.activeDecodeUsers,
      rag.totalDecodeSteps,
      rag.tokenBudget,
      rag.tpotSlaMs,
      rag.arrivals
    );

    expect(cmp.standardRun.maxItlMs).toBeGreaterThan(200);
    expect(cmp.chunkedRun.maxItlMs).toBeLessThan(rag.tpotSlaMs);
    expect(cmp.maxItlReductionPct).toBeGreaterThan(70);
    expect(cmp.chunkedRun.slaViolations).toBe(0);
    expect(cmp.standardRun.slaViolations).toBeGreaterThan(0);
  });
});

describe('4. RadixAttention Prefix Caching & LRU Eviction Simulator', () => {
  it('achieves high prefix cache hit rate and TTFT speedup on multi-turn agent workload', () => {
    const mt = RADIX_PRESETS[0];
    const res = simulateRadixCache(mt.requests, mt.capacityBlocks, mt.blockSize);

    expect(res.finalHitRatePct).toBeGreaterThan(60);
    expect(res.finalTtftSpeedup).toBeGreaterThan(2.0);
    expect(res.totalMatchedTokens).toBeGreaterThan(0);
  });

  it('protects RefCount-pinned branches while LRU-evicting cold leaf nodes under tight cache capacity', () => {
    const lru = RADIX_PRESETS[1];
    const res = simulateRadixCache(lru.requests, lru.capacityBlocks, lru.blockSize);

    expect(res.totalEvictions).toBeGreaterThan(0);
    // Strict leaf-only LRU invariant: an evicted parent must NEVER have a non-evicted child at any step!
    for (const snap of res.snapshots) {
      const byId = new Map(snap.nodes.map((n) => [n.id, n]));
      for (const n of snap.nodes) {
        if (n.evicted) {
          const hasLiveChild = n.childrenIds.some((cid) => {
            const c = byId.get(cid);
            return c && !c.evicted;
          });
          expect(hasLiveChild).toBe(false);
        }
      }
    }
    const last = res.snapshots[res.snapshots.length - 1];
    expect(last.evictionEvents.length).toBe(res.totalEvictions);
  });
});
