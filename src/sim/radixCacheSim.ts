export interface PromptSegment {
  key: string;
  label: string;
  tokens: number;
}

export interface RadixRequestSpec {
  id: string;
  label: string;
  arrivalStep: number;
  durationSteps: number; // How many steps this request pins its prefix branch (refCount > 0)
  segments: PromptSegment[];
  color: string;
}

export interface RadixTreeNode {
  id: string;
  parentId: string | null;
  childrenIds: string[];
  segKey: string;
  label: string;
  tokens: number;
  blocks: number;
  refCount: number;
  hitCount: number;
  lastAccessStep: number;
  evicted: boolean;
  /** Highlight if touched on the current step */
  highlighted: 'none' | 'hit' | 'inserted' | 'evicted';
}

export interface RadixRequestLog {
  reqId: string;
  label: string;
  color: string;
  step: number;
  totalPromptTokens: number;
  matchedTokens: number;
  newlyPrefilledTokens: number;
  hitRatePct: number;
  baselineTtftMs: number;
  cachedTtftMs: number;
}

export interface RadixStepSnapshot {
  step: number;
  nodes: RadixTreeNode[];
  activeReqIds: string[];
  usedCacheBlocks: number;
  capacityBlocks: number;
  latestEvent: string | null;
  evictionEvents: string[];
  requestLogs: RadixRequestLog[];
  cumulativeMatchedTokens: number;
  cumulativeTotalPromptTokens: number;
  cumulativeHitRatePct: number;
  avgTtftSpeedup: number;
  /** CoW memory savings across active requests sharing prefix blocks */
  cowBlocksSaved: number;
}

export interface RadixSimulationResult {
  capacityBlocks: number;
  blockSize: number;
  snapshots: RadixStepSnapshot[];
  finalHitRatePct: number;
  finalTtftSpeedup: number;
  totalEvictions: number;
  totalMatchedTokens: number;
  totalPromptTokens: number;
}

export interface RadixPreset {
  id: string;
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
  capacityBlocks: number;
  blockSize: number;
  requests: RadixRequestSpec[];
}

const SEG_SYS_AGENT: PromptSegment = { key: 'sys_agent', label: 'System + Tools', tokens: 1024 };
const SEG_RAG_A: PromptSegment = { key: 'rag_a', label: 'RAG Doc A', tokens: 1536 };
const SEG_RAG_B: PromptSegment = { key: 'rag_b', label: 'RAG Doc B', tokens: 1536 };
const SEG_TURN_1: PromptSegment = { key: 'turn1', label: 'Turn 1 History', tokens: 512 };
const SEG_TURN_2: PromptSegment = { key: 'turn2', label: 'Turn 2 History', tokens: 512 };
const SEG_FEWSHOT: PromptSegment = { key: 'fewshot', label: 'Few-Shot Examples', tokens: 1024 };

export const RADIX_PRESETS: RadixPreset[] = [
  {
    id: 'multi-turn-agent',
    labelZh: '多轮 Agent 对话 + 共享 System Prompt',
    labelEn: 'Multi-Turn Agent + Shared System Prompt',
    descZh: '所有请求共享 1024-tok System Prompt，多轮对话不断复用历史分支，命中率高达 75%+',
    descEn: 'Requests share a 1024-tok system prompt and reuse multi-turn history branches (>75% hit rate)',
    capacityBlocks: 48,
    blockSize: 128,
    requests: [
      {
        id: 'Q1',
        label: 'User1-T1',
        arrivalStep: 0,
        durationSteps: 3,
        color: '#2563eb',
        segments: [SEG_SYS_AGENT, { key: 'u1_q1', label: 'Q1: Analyze log', tokens: 256 }],
      },
      {
        id: 'Q2',
        label: 'User2-T1',
        arrivalStep: 1,
        durationSteps: 3,
        color: '#059669',
        segments: [SEG_SYS_AGENT, SEG_FEWSHOT, { key: 'u2_q1', label: 'Q2: SQL gen', tokens: 256 }],
      },
      {
        id: 'Q3',
        label: 'User1-T2',
        arrivalStep: 2,
        durationSteps: 3,
        color: '#2563eb',
        segments: [
          SEG_SYS_AGENT,
          { key: 'u1_q1', label: 'Q1: Analyze log', tokens: 256 },
          SEG_TURN_1,
          { key: 'u1_q2', label: 'Q3: Fix bug', tokens: 256 },
        ],
      },
      {
        id: 'Q4',
        label: 'User3-SQL',
        arrivalStep: 3,
        durationSteps: 3,
        color: '#d97706',
        segments: [SEG_SYS_AGENT, SEG_FEWSHOT, { key: 'u3_q1', label: 'Q4: Join query', tokens: 256 }],
      },
      {
        id: 'Q5',
        label: 'User1-T3',
        arrivalStep: 4,
        durationSteps: 3,
        color: '#7c3aed',
        segments: [
          SEG_SYS_AGENT,
          { key: 'u1_q1', label: 'Q1: Analyze log', tokens: 256 },
          SEG_TURN_1,
          { key: 'u1_q2', label: 'Q3: Fix bug', tokens: 256 },
          SEG_TURN_2,
          { key: 'u1_q3', label: 'Q5: Write test', tokens: 256 },
        ],
      },
      {
        id: 'Q6',
        label: 'User4-SQL',
        arrivalStep: 5,
        durationSteps: 2,
        color: '#0891b2',
        segments: [SEG_SYS_AGENT, SEG_FEWSHOT, { key: 'u4_q1', label: 'Q6: Group by', tokens: 256 }],
      },
    ],
  },
  {
    id: 'rag-lru-eviction',
    labelZh: 'RAG 文档池 + 容量打满触发 LRU 淘汰',
    labelEn: 'RAG Pool + LRU Leaf Eviction',
    descZh: '小容量缓存（32 块）演示 RefCount 保护活跃分支 + LRU 自动淘汰最久未用叶子节点',
    descEn: 'Tight 32-block cache demonstrates RefCount pinning active paths while LRU evicts cold leaf nodes',
    capacityBlocks: 32,
    blockSize: 128,
    requests: [
      {
        id: 'R1',
        label: 'DocA-1',
        arrivalStep: 0,
        durationSteps: 2,
        color: '#2563eb',
        segments: [SEG_SYS_AGENT, SEG_RAG_A, { key: 'ra_1', label: 'Ask A-1', tokens: 256 }],
      },
      {
        id: 'R2',
        label: 'DocA-2',
        arrivalStep: 1,
        durationSteps: 4,
        color: '#059669',
        segments: [SEG_SYS_AGENT, SEG_RAG_A, { key: 'ra_2', label: 'Ask A-2', tokens: 256 }],
      },
      {
        id: 'R3',
        label: 'DocB-1',
        arrivalStep: 2,
        durationSteps: 3,
        color: '#d97706',
        segments: [SEG_SYS_AGENT, SEG_RAG_B, { key: 'rb_1', label: 'Ask B-1', tokens: 256 }],
      },
      {
        id: 'R4',
        label: 'DocC-Cold',
        arrivalStep: 4,
        durationSteps: 2,
        color: '#e11d48',
        segments: [
          SEG_SYS_AGENT,
          { key: 'rag_c', label: 'RAG Doc C', tokens: 1536 },
          { key: 'rc_1', label: 'Ask C-1', tokens: 256 },
        ],
      },
      {
        id: 'R5',
        label: 'DocB-2',
        arrivalStep: 5,
        durationSteps: 2,
        color: '#7c3aed',
        segments: [SEG_SYS_AGENT, SEG_RAG_B, { key: 'rb_2', label: 'Ask B-2', tokens: 256 }],
      },
      {
        id: 'R6',
        label: 'DocA-3',
        arrivalStep: 6,
        durationSteps: 2,
        color: '#0891b2',
        segments: [SEG_SYS_AGENT, SEG_RAG_A, { key: 'ra_3', label: 'Ask A-3', tokens: 256 }],
      },
    ],
  },
];

/**
 * Deterministic SGLang-style RadixAttention Prefix Cache Simulator
 * with hierarchical prefix matching, RefCount pinning, CoW block sharing, and LRU leaf eviction.
 */
export function simulateRadixCache(
  requests: RadixRequestSpec[],
  capacityBlocks: number,
  blockSize = 128
): RadixSimulationResult {
  const cap = Math.max(12, Math.round(capacityBlocks));
  const bSize = Math.max(32, Math.round(blockSize));

  const nodes = new Map<string, RadixTreeNode>();
  const root: RadixTreeNode = {
    id: 'root',
    parentId: null,
    childrenIds: [],
    segKey: '__root__',
    label: 'ROOT',
    tokens: 0,
    blocks: 0,
    refCount: 0,
    hitCount: 0,
    lastAccessStep: 0,
    evicted: false,
    highlighted: 'none',
  };
  nodes.set(root.id, root);

  let nextNodeSeq = 1;
  let usedBlocks = 0;
  let totalEvictions = 0;

  interface ActivePin {
    reqId: string;
    pathNodeIds: string[];
    releaseStep: number;
  }
  const activePins: ActivePin[] = [];
  const requestLogs: RadixRequestLog[] = [];
  const evictionEvents: string[] = [];
  const snapshots: RadixStepSnapshot[] = [];

  const maxStep = Math.max(
    8,
    ...requests.map((r) => r.arrivalStep + r.durationSteps)
  );

  const evictUntilFit = (neededBlocks: number, step: number): string[] => {
    const stepEvicted: string[] = [];
    while (usedBlocks + neededBlocks > cap) {
      // Find evictable leaf nodes (non-root, not evicted, refCount === 0, no active non-evicted children)
      const candidates = Array.from(nodes.values()).filter((n) => {
        if (n.id === 'root' || n.evicted || n.refCount > 0) return false;
        const hasLiveChild = n.childrenIds.some((cid) => {
          const child = nodes.get(cid);
          return child && !child.evicted;
        });
        return !hasLiveChild;
      });
      if (candidates.length === 0) break;

      // LRU: pick smallest lastAccessStep
      candidates.sort((a, b) => a.lastAccessStep - b.lastAccessStep);
      const victim = candidates[0];
      victim.evicted = true;
      victim.highlighted = 'evicted';
      usedBlocks = Math.max(0, usedBlocks - victim.blocks);
      totalEvictions++;
      const msg = `Step ${step}: LRU evicted "${victim.label}" (${victim.blocks} blk, last used @t=${victim.lastAccessStep})`;
      evictionEvents.push(msg);
      stepEvicted.push(victim.label);
    }
    return stepEvicted;
  };

  for (let step = 0; step <= maxStep; step++) {
    // Reset per-step highlights
    for (const n of nodes.values()) {
      if (n.highlighted !== 'evicted') n.highlighted = 'none';
    }

    // 1. Release completed requests' RefCounts
    for (let i = activePins.length - 1; i >= 0; i--) {
      if (activePins[i].releaseStep <= step) {
        for (const nid of activePins[i].pathNodeIds) {
          const nd = nodes.get(nid);
          if (nd) nd.refCount = Math.max(0, nd.refCount - 1);
        }
        activePins.splice(i, 1);
      }
    }

    // 2. Process arriving requests at this step
    const arriving = requests.filter((r) => r.arrivalStep === step);
    let latestEvent: string | null = null;

    for (const req of arriving) {
      let cur = root;
      let matchedTokens = 0;
      let totalPromptTokens = 0;
      const pathNodeIds: string[] = [];

      for (const seg of req.segments) {
        totalPromptTokens += seg.tokens;
        const segBlocks = Math.max(1, Math.ceil(seg.tokens / bSize));

        // Search live child matching segKey
        const existingChildId = cur.childrenIds.find((cid) => {
          const child = nodes.get(cid);
          return child && !child.evicted && child.segKey === seg.key;
        });

        if (existingChildId) {
          const hitNode = nodes.get(existingChildId)!;
          hitNode.hitCount++;
          hitNode.lastAccessStep = step;
          hitNode.highlighted = 'hit';
          // Pin immediately (like SGLang lock_node) so subsequent segments cannot evict this request's own prefix!
          hitNode.refCount++;
          matchedTokens += seg.tokens;
          pathNodeIds.push(hitNode.id);
          cur = hitNode;
        } else {
          // Cache miss -> evict LRU cold leaves if needed, then insert new node (pinned with refCount=1)
          const evictedNames = evictUntilFit(segBlocks, step);
          const newId = `n${nextNodeSeq++}`;
          const newNode: RadixTreeNode = {
            id: newId,
            parentId: cur.id,
            childrenIds: [],
            segKey: seg.key,
            label: seg.label,
            tokens: seg.tokens,
            blocks: segBlocks,
            refCount: 1,
            hitCount: 0,
            lastAccessStep: step,
            evicted: false,
            highlighted: 'inserted',
          };
          nodes.set(newId, newNode);
          cur.childrenIds.push(newId);
          usedBlocks += segBlocks;
          pathNodeIds.push(newId);
          cur = newNode;

          if (evictedNames.length > 0) {
            latestEvent = `${req.label} triggered LRU eviction [${evictedNames.join(', ')}]`;
          }
        }
      }

      activePins.push({
        reqId: req.id,
        pathNodeIds,
        releaseStep: step + req.durationSteps,
      });

      const newlyPrefilledTokens = Math.max(1, totalPromptTokens - matchedTokens);
      const hitRatePct = totalPromptTokens > 0 ? (matchedTokens / totalPromptTokens) * 100 : 0;
      // TTFT model: ~0.075 ms per uncached prefill token + ~0.008 ms per cached token (KV read) + 8 ms overhead
      const baselineTtftMs = 8 + totalPromptTokens * 0.075;
      const cachedTtftMs = 8 + newlyPrefilledTokens * 0.075 + matchedTokens * 0.008;

      requestLogs.push({
        reqId: req.id,
        label: req.label,
        color: req.color,
        step,
        totalPromptTokens,
        matchedTokens,
        newlyPrefilledTokens,
        hitRatePct,
        baselineTtftMs,
        cachedTtftMs,
      });

      if (!latestEvent) {
        latestEvent = `${req.label}: ${hitRatePct.toFixed(0)}% prefix hit (${matchedTokens}/${totalPromptTokens} tok reused, TTFT ${baselineTtftMs.toFixed(0)}ms → ${cachedTtftMs.toFixed(0)}ms)`;
      }
    }

    // Compute CoW shared physical blocks saved across concurrently pinned requests
    let cowBlocksSaved = 0;
    for (const n of nodes.values()) {
      if (!n.evicted && n.refCount > 1) {
        cowBlocksSaved += (n.refCount - 1) * n.blocks;
      }
    }

    const cumMatched = requestLogs.reduce((s, r) => s + r.matchedTokens, 0);
    const cumTotal = requestLogs.reduce((s, r) => s + r.totalPromptTokens, 0);
    const cumHitRatePct = cumTotal > 0 ? (cumMatched / cumTotal) * 100 : 0;
    const sumBaseTtft = requestLogs.reduce((s, r) => s + r.baselineTtftMs, 0);
    const sumCachedTtft = requestLogs.reduce((s, r) => s + r.cachedTtftMs, 0);
    const avgTtftSpeedup = sumCachedTtft > 0 ? sumBaseTtft / sumCachedTtft : 1;

    snapshots.push({
      step,
      nodes: Array.from(nodes.values()).map((n) => ({
        ...n,
        childrenIds: [...n.childrenIds],
      })),
      activeReqIds: activePins.map((p) => p.reqId),
      usedCacheBlocks: usedBlocks,
      capacityBlocks: cap,
      latestEvent,
      evictionEvents: [...evictionEvents],
      requestLogs: [...requestLogs],
      cumulativeMatchedTokens: cumMatched,
      cumulativeTotalPromptTokens: cumTotal,
      cumulativeHitRatePct: cumHitRatePct,
      avgTtftSpeedup,
      cowBlocksSaved,
    });
  }

  const last = snapshots[snapshots.length - 1];
  return {
    capacityBlocks: cap,
    blockSize: bSize,
    snapshots,
    finalHitRatePct: last?.cumulativeHitRatePct ?? 0,
    finalTtftSpeedup: last?.avgTtftSpeedup ?? 1,
    totalEvictions,
    totalMatchedTokens: last?.cumulativeMatchedTokens ?? 0,
    totalPromptTokens: last?.cumulativeTotalPromptTokens ?? 0,
  };
}
