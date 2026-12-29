<div align="center">

# LLM 推理引擎交互式模拟器

**vLLM / SGLang 核心调度与显存机制可视化沙盒：Continuous Batching · PagedAttention & 抢占 · Chunked Prefill · RadixAttention**

[![TypeScript](https://img.shields.io/badge/React%20%2B%20TypeScript-Vite-0f172a?style=flat-square)](https://github.com/JustVelkhana/llm-engine-simulator)
[![Companion](https://img.shields.io/badge/Companion-LLM%20Inference%20Calculator-2563eb?style=flat-square)](https://justvelkhana.github.io/llm-inference-calculator/)

**简体中文** · [English](./README_EN.md)

### [🚀 点击在线打开](https://justvelkhana.github.io/llm-engine-simulator/)

</div>

---

## ✨ 四大交互式模拟模块

1. **Continuous Batching vs Static Batching（迭代级调度）**
   - 同步时间轴泳道图对比请求级批处理与迭代级调度，直观看到长拖尾请求（Straggler / CoT）如何制造 Padding 气泡，以及 Continuous Batching 如何实现 **0% 气泡** 与 1.5×–2.5× 吞吐提升。
   - 支持调节 `B_max`、实时注入短请求 / 长拖尾请求、逐帧回放与倍速拖动。
2. **PagedAttention 显存块表 & LIFO 抢占（Recompute vs Swap）**
   - 交互式 **GPU HBM 物理 KV 块池** + **Logical → Physical Block Table**，点击任意请求即可高亮其离散分布的物理显存块，直观对比连续预留（>50% 浪费）vs PagedAttention（仅尾块浪费）。
   - 显存打满时自动触发 **LIFO 抢占**，同场定量对比 **Recompute（HBM 高速重算）** 与 **Swap（PCIe 32–64 GB/s 换出至 CPU RAM）** 的耗时差异。
3. **Chunked Prefill（分块预填充与 TPOT 削峰）**
   - 对比无分块 Prefill-First 与 Chunked Prefill 的实时 **Decode ITL（TPOT）尖峰曲线**，展示 4K RAG 长提示如何将在线用户卡顿 300ms+，以及设置 `Token Budget` 后如何将长提示切片搭便车进 Decode 步骤，彻底消除 SLA 违约。
4. **RadixAttention / Prefix Caching（前缀缓存树与 LRU 淘汰）**
   - 动态渲染真实 **Radix Tree（压缩前缀树）**，实时展示多轮对话与 RAG 场景下的 **Prefix 命中复用**、**CoW 零拷贝共享物理块**、**RefCount 活跃锁定保护** 与容量打满时的 **冷叶子节点 LRU 淘汰**。

---

## 💻 本地运行与测试

```bash
npm install
npm run dev      # 启动本地交互服务
npm test         # 运行全部仿真内核单元测试 (Vitest)
npm run build    # 构建生产包
```
