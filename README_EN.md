<div align="center">

# LLM Inference Engine Interactive Simulator

**Interactive sandbox visualizing vLLM & SGLang internals: Continuous Batching · PagedAttention & Preemption · Chunked Prefill · RadixAttention**

[![TypeScript](https://img.shields.io/badge/React%20%2B%20TypeScript-Vite-0f172a?style=flat-square)](https://github.com/JustVelkhana/llm-engine-simulator)
[![Companion](https://img.shields.io/badge/Companion-LLM%20Inference%20Calculator-2563eb?style=flat-square)](https://justvelkhana.github.io/llm-inference-calculator/?lang=en)

[简体中文](./README.md) · **English**

</div>

---

## ✨ Four Interactive Simulation Modules

1. **Continuous Batching vs Static Batching**
   - Synchronized step-by-step execution swimlanes comparing Static Batching padding bubbles against Orca/vLLM iteration-level scheduling, with live request injection and throughput/latency telemetry.
2. **PagedAttention Block Tables & LIFO Preemption (Recompute vs Swap)**
   - Interactive physical HBM KV block grid paired with a clickable Logical → Physical Block Table, comparing Contiguous Reservation waste against PagedAttention and contrasting HBM Recompute vs PCIe Swap under memory saturation.
3. **Chunked Prefill (Token Budget & ITL Spike Flattening)**
   - Live Decode ITL/TPOT time-series comparison showing how monolithic 4K prompts stall active Decode users past SLA, and how piggybacking prefill chunks within `max_num_batched_tokens` eliminates stalls.
4. **RadixAttention Prefix Caching & LRU Eviction**
   - Live SVG Radix Tree visualizer illustrating shared system prompts, multi-turn history reuse, zero-copy CoW memory savings, RefCount pinning for active paths, and LRU eviction of cold leaf nodes.

---

## 💻 Run Locally

```bash
npm install
npm run dev      # Start local dev server
npm test         # Run simulation engine unit tests (Vitest)
npm run build    # Production build
```
