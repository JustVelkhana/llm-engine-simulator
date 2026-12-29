import { useEffect, useState } from 'react';
import {
  Activity,
  Calculator,
  GitBranch,
  Github,
  Languages,
  Layers,
  LayoutGrid,
} from 'lucide-react';
import { BatchingView } from './components/BatchingView';
import { ChunkedPrefillView } from './components/ChunkedPrefillView';
import { PagedAttentionView } from './components/PagedAttentionView';
import { Lang } from './components/PlaybackControls';
import { RadixCacheView } from './components/RadixCacheView';

type SimTab = 'batching' | 'paged' | 'chunked' | 'radix';

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const p = new URLSearchParams(window.location.search).get('lang');
      return p === 'en' ? 'en' : 'zh';
    } catch {
      return 'zh';
    }
  });
  const [activeTab, setActiveTab] = useState<SimTab>('batching');

  useEffect(() => {
    document.title =
      lang === 'zh'
        ? 'LLM 推理引擎交互式模拟器 · vLLM / SGLang Core Visualizer'
        : 'LLM Inference Engine Interactive Simulator · vLLM / SGLang';
  }, [lang]);

  const tabs: {
    id: SimTab;
    labelZh: string;
    labelEn: string;
    subZh: string;
    subEn: string;
    icon: typeof Layers;
  }[] = [
    {
      id: 'batching',
      labelZh: '1. Continuous Batching',
      labelEn: '1. Continuous Batching',
      subZh: '静态批处理气泡 vs 迭代级调度',
      subEn: 'Static Bubbles vs Iteration-Level',
      icon: Layers,
    },
    {
      id: 'paged',
      labelZh: '2. PagedAttention & 抢占',
      labelEn: '2. PagedAttention & Preempt',
      subZh: '物理块表 · Recompute vs Swap',
      subEn: 'Block Table · Recompute vs Swap',
      icon: LayoutGrid,
    },
    {
      id: 'chunked',
      labelZh: '3. Chunked Prefill',
      labelEn: '3. Chunked Prefill',
      subZh: '长提示切片 · 压平 TPOT 尖峰',
      subEn: 'Token Budget · Flatten ITL Spikes',
      icon: Activity,
    },
    {
      id: 'radix',
      labelZh: '4. RadixAttention 缓存树',
      labelEn: '4. RadixAttention Tree',
      subZh: '前缀复用 · CoW 与 LRU 淘汰',
      subEn: 'Prefix Reuse · CoW & LRU Eviction',
      icon: GitBranch,
    },
  ];

  const introByTab: Record<SimTab, { zh: string; en: string }> = {
    batching: {
      zh: '核心原理：传统 Static Batching 必须等待同批最慢的序列（Straggler）全部生成结束才释放槽位，产生大量 Padding 气泡；vLLM / Orca 的迭代级调度在每个 Decode Step 结束即释放已完成槽位并插入等待请求。',
      en: 'Core Mechanism: Static Batching holds completed slots as padding bubbles until the longest straggler finishes. Iteration-level Continuous Batching immediately evicts finished sequences and admits queued requests every step.',
    },
    paged: {
      zh: '核心原理：PagedAttention 将 KV Cache 按固定块大小（如 16 tokens）分页映射到非连续物理 HBM 块，消除外部碎片并将浪费压到仅尾块；当 HBM 满载触发 LIFO 抢占时，因 HBM (3.35 TB/s) 远快于 PCIe (32 GB/s)，Recompute 通常远快于 Swap。',
      en: 'Core Mechanism: PagedAttention maps logical KV blocks to non-contiguous physical HBM blocks, slashing waste to last-block-only fragmentation. Under HBM pressure, LIFO preemption via HBM Recompute usually beats slow PCIe Swap.',
    },
    chunked: {
      zh: '核心原理：Decode 阶段受显存带宽限制、Tensor Core 严重闲置；直接插队跑 4K Prefill 会把在线 Decode 的 TPOT 拉爆到 300ms+。Chunked Prefill 按 Token Budget 将长 Prompt 切片并与 Decode 混批，吃满闲置算力同时稳控 SLA。',
      en: 'Core Mechanism: Decode is memory-bound with idle Tensor Cores, whereas a monolithic 4K prefill stalls active Decode users past SLA. Chunked Prefill slices prompts within a Token Budget and piggybacks them onto Decode steps.',
    },
    radix: {
      zh: '核心原理：SGLang RadixAttention 用压缩前缀树管理历史 KV 块——共享 System Prompt / RAG 文档 / 多轮历史直接零拷贝复用（CoW），活跃分支通过 RefCount 锁定免淘汰，缓存打满时按 LRU 淘汰最久未用的冷叶子节点。',
      en: 'Core Mechanism: SGLang RadixAttention manages cached KV blocks in a compressed prefix tree. Shared system prompts and multi-turn histories reuse blocks zero-copy (CoW); RefCount protects active branches while LRU evicts cold leaves.',
    },
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Crisp Minimal White Header matching llm-inference-calculator */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900">
                {lang === 'zh'
                  ? 'LLM 推理引擎交互式模拟器'
                  : 'LLM Inference Engine Interactive Simulator'}
              </h1>
              <p className="hidden text-[11px] text-slate-400 sm:block">
                {lang === 'zh'
                  ? 'vLLM / SGLang 核心调度、PagedAttention 显存块表、Chunked Prefill 与 RadixAttention 可视化沙盒'
                  : 'Visualizing vLLM & SGLang Scheduling, PagedAttention, Chunked Prefill, and RadixAttention'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="https://justvelkhana.github.io/llm-inference-calculator/"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs font-medium text-blue-700 transition hover:bg-blue-100"
            >
              <Calculator className="h-3.5 w-3.5" />
              {lang === 'zh' ? '显存/Roofline 计算器' : 'Roofline Calc'}
            </a>
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <Languages className="h-3.5 w-3.5" />
              {lang === 'zh' ? 'EN' : '中文'}
            </button>
            <a
              href="https://github.com/JustVelkhana/llm-engine-simulator"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              title="GitHub"
            >
              <Github className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-5 py-5">
        {/* 4 Module Cards Nav */}
        <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                  isActive
                    ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                    isActive ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-xs font-semibold ${
                      isActive ? 'text-blue-900' : 'text-slate-900'
                    }`}
                  >
                    {lang === 'zh' ? tab.labelZh : tab.labelEn}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-500">
                    {lang === 'zh' ? tab.subZh : tab.subEn}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Concise Principle Banner */}
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs leading-relaxed text-slate-600">
          {introByTab[activeTab][lang]}
        </div>

        {/* Active Module Workspace */}
        {activeTab === 'batching' && <BatchingView lang={lang} />}
        {activeTab === 'paged' && <PagedAttentionView lang={lang} />}
        {activeTab === 'chunked' && <ChunkedPrefillView lang={lang} />}
        {activeTab === 'radix' && <RadixCacheView lang={lang} />}
      </main>
    </div>
  );
}
