import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_6: ActDefinition = {
  id: 'act-6',
  number: 6,
  title: 'GenAI Internals, Hybrid RAG, Agents & Evals',
  subtitle:
    'KV-cache inference math, QLoRA GPU budgeting, Hybrid BM25+MRL RAG, MCP guardrails, and automated Eval CI gates',
  accent: '#22c55e',
  professions: ['genai', 'mlops', 'gcp'],
  summary:
    'Move past prompt wrappers into production LLM systems: calculate exact KV-cache memory under GQA and PagedAttention, fit QLoRA on 8 GB RTX 4070 vs Vertex AI Spot L4, fuse BM25 + L2-normalized Matryoshka vectors via RRF in pgvector or Vertex Vector Search, lock down MCP tool calls, and gate releases on debiased golden evals.',
  prerequisites: [
    'Act 4: Production ML, Feature Stores & Experiment Lineage',
    'Act 5: Serving, Kubernetes/GKE, Observability & Git Release Ops',
  ],
  capstoneId: 'cap-06',
  chapters: [
    {
      id: 'ch-6-1',
      actId: 'act-6',
      number: '6.1',
      title: 'Transformer Architecture & LLM Inference Internals — Prefill, Decode & KV-Cache Math',
      subtitle:
        'Subword BPE tokenization traps, compute-bound prefill vs bandwidth-bound decode, GQA, PagedAttention, and exact KV-cache byte budgeting',
      estimatedMinutes: 30,
      professions: ['genai', 'mlops', 'systems'],
      painFirst: {
        headline: '8B 4-Bit Model Loads at 5.2 GB VRAM, Then Crashes Under 4 Concurrent Requests',
        scenario:
          'You quantize a Llama-3-8B model to Q4_K_M (~5.2 GB weights) so it fits cleanly inside your local RTX 4070 (8 GB VRAM). Everything works on single short prompts—until 4 concurrent 8k-token Manglish support chats hit the server and PyTorch aborts with CUDA OutOfMemoryError trying to allocate another 2.45 GiB.',
        failureCost:
          'Serving crashes mid-stream under mild concurrency, while Manglish subword fragmentation quietly doubles prompt token counts and cuts throughput in half.',
      },
      sections: [
        {
          heading: '1. Subword BPE Tokenization Traps: Numbers & Manglish Token Inflation',
          paragraphs: [
            'Before attention ever runs, Byte-Pair Encoding (BPE) splits raw UTF-8 text into vocabulary token IDs. Because most foundation tokenizers learn merge rules heavily skewed toward English prose, non-English code-switching (Malaysian Manglish like "xleh masuk", "takde TAC", "akaun sangkut"), dense JSON punctuation, and arbitrary multi-digit invoice IDs shatter into short 1-3 character pieces.',
            'High token fertility (tokens per word) acts as a hidden tax on every stage of inference: prefill FLOPs scale super-linearly over longer token sequences, KV-cache VRAM scales linearly with token count, and token-metered API bills climb 1.5x-3x faster than naive word-count estimates.',
          ],
          bullets: [
            'Inspect real token fertility on representative regional/domain text before committing to max_model_len.',
            'Trim redundant JSON whitespace and verbose system-prompt boilerplate to save context slots every turn.',
            'Prefer models with 128k+ multilingual vocabularies when serving Southeast Asian code-switched tickets.',
          ],
          takeaway:
            'Token count—not character or word count—drives prefill latency, KV-cache footprint, and inference billing.',
        },
        {
          heading: '2. Causal Self-Attention, Prefill (Compute-Bound) vs Decode (Bandwidth-Bound)',
          paragraphs: [
            'Causal self-attention lets every token attend only to itself and preceding tokens via a lower-triangular attention mask. During inference, execution splits into two sharply different hardware regimes: Prefill and Autoregressive Decode.',
            'Prefill ingests all N prompt tokens simultaneously in large dense matrix multiplications (GEMMs). High arithmetic intensity saturates GPU Tensor Cores, making prefill compute-bound and determining Time-To-First-Token (TTFT). Autoregressive decode generates 1 token at a time, loading the entire model weights plus every cached Key and Value tensor from GPU HBM just to compute a tiny vector-matrix product—making decode memory-bandwidth-bound and determining Time-Per-Output-Token (TPOT).',
          ],
          bullets: [
            'Prefill bottleneck: Tensor Core TFLOPS and quadratic attention scaling over prompt length.',
            'Decode bottleneck: HBM memory bandwidth (GB/s) streaming weights + KV-cache per generated token.',
            'Continuous batching improves GPU utilization by interleaving new prefill requests into active decode batches without waiting for long completions.',
          ],
          takeaway:
            'Optimizing TTFT means shrinking prompt tokens and tuning chunked prefill; optimizing decode speed means cutting HBM bytes read via quantization and GQA.',
        },
        {
          heading: '3. Grouped-Query Attention (GQA) & PagedAttention Memory Layout',
          paragraphs: [
            'Classic Multi-Head Attention (MHA) stores separate Key and Value projections for all Q heads (e.g., 32 KV heads), causing KV-cache memory to explode at long contexts. Grouped-Query Attention (GQA) groups multiple Query heads (e.g., 4 or 8 Q heads) to share a single KV head (typically 8 KV heads instead of 32), slashing KV-cache bytes by 4x with near-zero accuracy loss.',
            'Even with GQA, naive engines pre-allocate a contiguous max_model_len tensor per request, wasting 60%-80% of allocated VRAM to internal and external fragmentation. PagedAttention borrows virtual memory paging from OS kernels: KV states live in small fixed-size non-contiguous blocks (e.g., 16 tokens/block) indexed by a block table, enabling near-100% KV memory utilization and copy-on-write prefix sharing for shared system prompts.',
          ],
          bullets: [
            'MHA (32 KV heads) -> GQA (8 KV heads) cuts KV-cache RAM and HBM decode traffic by 4x.',
            'FP8 / Q8_0 KV-cache quantization halves KV bytes further when precision checks pass.',
            'Prefix caching reuses already-computed system-prompt KV blocks across requests.',
          ],
          takeaway:
            'GQA shrinks how big each token KV entry is; PagedAttention eliminates wasted empty slots around it.',
        },
        {
          heading: '4. Exact KV-Cache Byte Formula & RTX 4070 Concurrency Math',
          paragraphs: [
            'For any transformer layer, each token stores 2 tensors (Key and Value), across L layers, n_kv heads, head dimension d_head, precision bytes b_kv (2 for FP16/BF16, 1 for FP8/INT8), across sequence length S and batch concurrency B.',
            'On an 8 GB RTX 4070 carrying ~5.2 GB Q4_K_M weights plus ~0.8 GB CUDA runtime/activations, only ~2.0 GB remains for KV-cache. Never leave serving defaults like max_model_len=32768 and max_num_seqs=16 unchecked on consumer or small cloud GPUs.',
          ],
          bullets: [
            'Llama-3-8B (L=32, n_kv=8 GQA, d_head=128, FP16 b_kv=2): 2 * 32 * 8 * 128 * 2 = 131,072 bytes/token = 128 KiB/token.',
            '1 sequence @ 8,192 tokens = 1.0 GiB KV-cache; batch=4 sequences = 4.0 GiB -> instant OOM on an 8 GB card.',
            'Cap max_model_len=4096 and max_num_seqs=2 (1.0 GiB KV total) or quantize KV to FP8 (0.5 GiB).',
          ],
          takeaway:
            'Always compute `weights + KV(B, S) + activations + 0.8 GB margin` before setting serving concurrency flags.',
        },
      ],
      visuals: [
        {
          kind: 'formula-explorer',
          id: 'vis-6-1-kv-cache',
          formulaId: 'kv-cache-memory',
          title: 'Interactive KV-Cache & Concurrency Budgeter',
          subtitle:
            'Adjust model params, precision, context length, and batch concurrency against 8 GB RTX 4070 vs 24 GB Vertex AI L4 ceilings.',
        },
        {
          kind: 'animated-flow',
          id: 'vis-6-1-prefill-decode',
          title: 'LLM Inference Execution Pipeline: BPE -> Prefill GEMM -> Paged GQA Decode',
          subtitle: 'Inspect how compute-bound prefill hands off paged KV blocks to the bandwidth-bound decode loop.',
          nodes: [
            {
              id: 'bpe-tok',
              label: 'BPE Tokenizer',
              sublabel: 'UTF-8 -> subword IDs',
              lane: 0,
              badge: 'CPU',
              accent: 'blue',
              detail:
                'Splits text into subword IDs. Manglish code-switching and unspaced JSON trigger higher token fertility (2x-3x tokens/word), directly inflating downstream prefill and KV costs.',
            },
            {
              id: 'prefill-gemm',
              label: 'Prefill Phase',
              sublabel: 'Parallel GEMM (TTFT)',
              lane: 0,
              badge: 'COMPUTE BOUND',
              accent: 'orange',
              detail:
                'Runs causal self-attention over all prompt tokens simultaneously on Tensor Cores. Arithmetic intensity is high; latency determines Time-To-First-Token.',
            },
            {
              id: 'paged-kv',
              label: 'PagedAttention KV Pool',
              sublabel: 'Non-contiguous 16-tok blocks',
              lane: 1,
              badge: 'HBM VRAM',
              accent: 'green',
              detail:
                'Stores Key/Value tensors in fixed-size blocks mapped by a block table, avoiding contiguous allocation waste and sharing common system-prompt prefix blocks.',
            },
            {
              id: 'gqa-decode',
              label: 'GQA Decode Step',
              sublabel: '1 token/step GEMV (TPOT)',
              lane: 1,
              badge: 'BW BOUND',
              accent: 'purple',
              detail:
                'Streams model weights + shared GQA KV-cache blocks from HBM per generated token. Bound by GPU memory bandwidth (GB/s), not TFLOPS.',
            },
            {
              id: 'logit-sample',
              label: 'Sampler & Grammar',
              sublabel: 'Temp / top-p / mask',
              lane: 2,
              badge: 'DECODE',
              accent: 'yellow',
              detail:
                'Applies constrained JSON/CFG masks and sampling distributions to pick the next token ID before appending its KV slice back to the paged block pool.',
            },
            {
              id: 'sse-stream',
              label: 'SSE Token Stream',
              sublabel: 'Flush to client',
              lane: 2,
              badge: 'EGRESS',
              accent: 'blue',
              detail:
                'Streams incremental UTF-8 tokens back to callers while continuous batching schedules the next iteration.',
            },
          ],
          edges: [
            { from: 'bpe-tok', to: 'prefill-gemm', label: 'token IDs [N]', animated: true },
            { from: 'prefill-gemm', to: 'paged-kv', label: 'write initial KV', animated: true },
            { from: 'paged-kv', to: 'gqa-decode', label: 'stream GQA KV', animated: true },
            { from: 'gqa-decode', to: 'logit-sample', label: 'next-tok logits', animated: true },
            { from: 'logit-sample', to: 'paged-kv', label: 'append 1 KV slot', dashed: true },
            { from: 'logit-sample', to: 'sse-stream', label: 'emit UTF-8 delta', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Subword Tokenization & Fertility Expansion',
              activeNodeIds: ['bpe-tok'],
              activeEdgeIndices: [0],
              caption:
                'BPE converts input text into token IDs. Numbers and Manglish slang expand token count N before GPU execution starts.',
            },
            {
              title: 'Step 2: Compute-Bound Prefill Populates Paged KV Blocks',
              activeNodeIds: ['prefill-gemm', 'paged-kv'],
              activeEdgeIndices: [1],
              caption:
                'Prefill processes all N tokens in parallel Tensor Core GEMMs and commits initial K/V vectors into non-contiguous PagedAttention blocks.',
            },
            {
              title: 'Step 3: Bandwidth-Bound GQA Autoregressive Decode',
              activeNodeIds: ['paged-kv', 'gqa-decode', 'logit-sample'],
              activeEdgeIndices: [2, 3, 4],
              caption:
                'Each generated token streams all model weights plus GQA KV blocks from HBM, samples the next token, and appends one new KV slot.',
            },
            {
              title: 'Step 4: Streaming Egress While Continuous Batching Continues',
              activeNodeIds: ['logit-sample', 'sse-stream'],
              activeEdgeIndices: [5],
              caption:
                'Decoded tokens stream via SSE while freed KV blocks immediately recycle into the shared pool on sequence completion.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Budgeting Serving Concurrency & Context Window Before Launch',
          language: 'python',
          badLabel: 'Unbounded Serving Config (8 GB OOM)',
          badCode: `# Naive vLLM / llama-server launch on 8 GB RTX 4070:
engine_args = {
    "model": "Qwen2.5-7B-Instruct-Q4_K_M",
    "max_model_len": 32768,   # Default huge context!
    "max_num_seqs": 16,       # 16 concurrent sequences!
    "kv_cache_dtype": "fp16",
    "gpu_memory_utilization": 0.98, # Leaves 160 MB for OS/desktop!
}`,
          goodLabel: 'Calculated KV Budget + Safe Headroom',
          goodCode: `def kv_cache_gb(layers: int, kv_heads: int, head_dim: int,
                seq_len: int, batch: int, dtype_bytes: int = 2) -> float:
    total_bytes = 2 * layers * kv_heads * head_dim * seq_len * batch * dtype_bytes
    return total_bytes / (1024 ** 3)

# 8B GQA (32L, 8 KV heads, 128 dim): 4096 ctx * batch=2 * FP8 (1B) = 0.50 GiB
assert kv_cache_gb(32, 8, 128, seq_len=4096, batch=2, dtype_bytes=1) <= 1.5
engine_args = {
    "max_model_len": 4096,
    "max_num_seqs": 2,
    "kv_cache_dtype": "fp8",
    "gpu_memory_utilization": 0.85,
}`,
          explanation:
            'Computing exact KV-cache memory up front prevents mid-request CUDA OOM crashes and reserves safe headroom for activation buffers and host display overhead.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Exact Transformer KV-Cache Byte Formula',
          summary:
            'Every cached token stores one Key vector and one Value vector per layer across all KV heads.',
          formula: 'KV_Bytes = 2 * L * n_kv_heads * d_head * seq_len * batch_size * bytes_per_elem',
          deepDive: [
            'Factor 2 accounts for both Key and Value tensors; L is transformer block depth (e.g., 32 for 8B, 80 for 70B).',
            'Under GQA, n_kv_heads is typically 4 or 8 instead of n_q_heads=32, cutting KV memory by 4x-8x.',
            'Arithmetic intensity in decode is ~1-2 FLOPs/byte (well below modern GPU ridge points of ~150-300 FLOPs/byte), proving decode speed tracks HBM bandwidth.',
          ],
        },
        {
          title: 'Why PagedAttention Eliminates 60%+ Wasted KV VRAM',
          summary:
            'Static pre-allocation reserves max_model_len per active request even if the user prompt + answer is only 400 tokens.',
          deepDive: [
            'PagedAttention allocates physical KV blocks lazily in 16-token or 32-token pages as tokens arrive.',
            'Shared system-prompt pages use reference-counted copy-on-write across concurrent users, slashing redundant prefill compute and KV RAM.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-6-1-1',
          question:
            'Why does autoregressive LLM decode scale poorly when adding Tensor Core TFLOPS unless HBM memory bandwidth also increases?',
          options: [
            {
              id: 'a',
              label: 'BPE tokenization runs on Tensor Cores during decode.',
              explanation: 'Tokenization runs once on CPU before prefill, not during decode.',
            },
            {
              id: 'b',
              label: 'Decode generates 1 token/step and must stream all weights + KV-cache from HBM, making it memory-bandwidth-bound.',
              explanation:
                'Correct! Low arithmetic intensity during token-by-token GEMV operations leaves Tensor Cores waiting on HBM reads.',
            },
            {
              id: 'c',
              label: 'Causal masking disables GPU parallel threads completely.',
              explanation: 'Causal masking zeroes future attention weights; bandwidth—not masking—caps single-token decode.',
            },
            {
              id: 'd',
              label: 'KV-cache tensors reside in CPU L1 cache.',
              explanation: 'Active KV-cache resides in GPU HBM VRAM (unless explicitly offloaded).',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-6-1-2',
          question:
            'How much FP16 (2 bytes) KV-cache does 1 sequence of 8,192 tokens require for a GQA model with 32 layers, 8 KV heads, and head_dim=128?',
          options: [
            {
              id: 'a',
              label: '128 MiB',
              explanation: '128 KiB is per token, not per 8,192 tokens.',
            },
            {
              id: 'b',
              label: '1.0 GiB',
              explanation:
                'Correct! 2 * 32 * 8 * 128 * 2 = 131,072 bytes/token (128 KiB); * 8,192 tokens = 1,073,741,824 bytes = 1.0 GiB.',
            },
            {
              id: 'c',
              label: '4.0 GiB',
              explanation: '4.0 GiB is MHA with 32 KV heads (4x larger than 8 GQA KV heads).',
            },
            {
              id: 'd',
              label: '16.0 GiB',
              explanation: 'That would exceed a 70B layer configuration.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-6-1-3',
          question:
            'What primary problem does PagedAttention solve compared to contiguous per-request KV buffers?',
          options: [
            {
              id: 'a',
              label: 'It converts FP16 weights to 4-bit integers automatically.',
              explanation: 'PagedAttention manages KV block layout, not weight quantization.',
            },
            {
              id: 'b',
              label: 'It eliminates internal/external KV fragmentation via fixed-size non-contiguous blocks and enables prefix sharing.',
              explanation:
                'Correct! Virtual block tables let sequences grow one small page at a time without reserving max_model_len upfront.',
            },
            {
              id: 'c',
              label: 'It eliminates the need for subword tokenization.',
              explanation: 'Tokenizers still produce token IDs upstream.',
            },
            {
              id: 'd',
              label: 'It forces prefill and decode to use identical GEMM shapes.',
              explanation: 'Prefill remains multi-token GEMM while decode remains single-token per active sequence.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-genai-01', 'fc-genai-10', 'fc-genai-11'],
      relatedDrillIds: ['genai-rtx4070-kv-cache-oom'],
      relatedLabTrack: 'mlops',
    },
    {
      id: 'ch-6-2',
      actId: 'act-6',
      number: '6.2',
      title: 'Quantization, LoRA/QLoRA & GPU Budgeting — RTX 4070 (8 GB) vs Vertex AI L4 (24 GB)',
      subtitle:
        'FP16 vs BF16 vs INT8 vs NF4 / GGUF Q4_K_M, LoRA rank/alpha, paged optimizer states, and knowing when to burst to Vertex AI Spot L4',
      estimatedMinutes: 30,
      professions: ['genai', 'mlops', 'gcp'],
      painFirst: {
        headline: 'Full Fine-Tuning a 7B Model Needs ~112 GB VRAM—And Naive QLoRA Still OOMs an 8 GB Laptop',
        scenario:
          'You try to fine-tune a 7B domain classifier in FP16 with AdamW: 14 GB weights + 14 GB gradients + 56 GB FP32 Adam moments + activations instantly explode past 8 GB. You switch to QLoRA 4-bit, forget gradient checkpointing at batch=4 / seq_len=4096, and crash CUDA again—or worse, deploy a 24/7 Vertex L4 endpoint and burn $22/day idle.',
        failureCost:
          'Local training jobs thrash PCIe swap or crash, while misconfigured cloud GPUs drain your entire $300 GCP trial credit inside two weeks.',
      },
      sections: [
        {
          heading: '1. Numeric Formats: FP16 vs BF16 vs INT8 vs NF4 / GGUF Q4_K_M',
          paragraphs: [
            'FP16 uses 5 exponent bits and 10 mantissa bits—giving higher precision near 1.0 but a narrow dynamic range (overflow above 65,504), which often requires loss scaling during training. BF16 keeps FP32’s full 8-bit exponent range (up to ~3.4e38) with 7 mantissa bits, eliminating training overflow on Ampere/Ada/L4 GPUs.',
            'For inference compression, INT8 stores weights in ~1 byte/param, while 4-bit formats like GGUF Q4_K_M (k-quant mixed precision across attention/feed-forward blocks, ~0.56 bytes/param) and QLoRA NormalFloat4 (NF4, quantization bins spaced to match zero-mean normal weight distributions) shrink a 7B-8B model from ~15 GB down to ~4.5-5.2 GB.',
          ],
          bullets: [
            'BF16 (2 bytes/param): gold standard for stable training/LoRA adapters on RTX 40-series and GCP L4.',
            'NF4 + double quantization (~0.5 bytes/param + tiny scale overhead): information-theoretically optimal 4-bit bins for normally distributed LLM weights.',
            'GGUF Q4_K_M (~0.56 bytes/param): retains higher bit-width on sensitive scale/output tensors for CPU/GPU llama.cpp inference.',
          ],
          takeaway:
            'Use BF16 for trainable adapter math, NF4 for frozen QLoRA base weights, and Q4_K_M/AWQ for local 8 GB serving.',
        },
        {
          heading: '2. LoRA Rank, Alpha, Target Modules & QLoRA Paged Optimizers',
          paragraphs: [
            'LoRA freezes the large pretrained matrix W0 and trains two tiny low-rank matrices A (d x r) and B (r x k), updating `W = W0 + (alpha / r) * B * A`. Rank `r` (typically 8-32) controls adapter capacity, while `alpha` scales update magnitude cleanly across rank experiments.',
            'Target ALL linear projections (`q_proj`, `k_proj`, `v_proj`, `o_proj`, `gate_proj`, `up_proj`, `down_proj`) rather than only query/value weights; total trainable parameters remain ~1%-2% of the model. To stay within 8 GB VRAM, combine 4-bit NF4 frozen weights with `paged_adamw_8bit` (which pages optimizer bursts over PCIe into 32 GB host RAM via CUDA Unified Memory) AND `gradient_checkpointing=True` to trade ~20% compute for massive activation memory savings.',
          ],
          bullets: [
            'AdamW states only track trainable LoRA adapters (~1-2% of weights), shrinking optimizer RAM from 56 GB to < 0.5 GB.',
            'Gradient checkpointing drops intermediate activation tensors during forward pass and recomputes them per layer during backward pass.',
            'Small `per_device_train_batch_size=1` + `gradient_accumulation_steps=16` keeps effective batch=16 while bounding peak activation VRAM.',
          ],
          takeaway:
            'QLoRA fits on small GPUs ONLY when paired with gradient checkpointing, micro-batch=1, and paged 8-bit optimizers.',
        },
        {
          heading: '3. Hardware Decision Matrix: Local RTX 4070 (8 GB) + 32 GB RAM vs Vertex AI Spot L4 (24 GB)',
          paragraphs: [
            'Local development on an RTX 4070 (8 GB VRAM) paired with 32 GB system RAM excels at 1B-8B Q4_K_M/Q8_0 inference, prompt iteration, hybrid RAG prototyping, and short-context QLoRA experiments (1k-2k tokens, micro-batch 1). However, offloading weights across PCIe to 32 GB DDR5 drops token throughput sharply (from ~50+ tok/s in VRAM down to ~4-12 tok/s on CPU offload).',
            'When you need 14B QLoRA training, 8k-16k sequence fine-tuning, or reproducible automated hyperparameter sweeps, burst to **Vertex AI Custom Training** on Spot/Preemptible `g2-standard-4` / `g2-standard-8` (1x NVIDIA L4 24 GB VRAM, ~$0.25-$0.35/hr Spot vs ~$0.85/hr on-demand). Crucially, run training as a finite batch job that writes adapters to GCS and shuts down automatically—never leave a 24 GB L4 serving endpoint deployed 24/7.',
          ],
          bullets: [
            'Local RTX 4070 (8 GB): $0 cloud cost; ideal for < 8B Q4 inference, unit evals, and smoke QLoRA.',
            '32 GB Host RAM offload: safe escape hatch for GGUF layer spill or paged optimizer spikes—never production latency SLA.',
            'Vertex AI Spot L4 (24 GB): run finite training/batch jobs with GCS checkpoint resume on preemption, then auto-terminate.',
          ],
          takeaway:
            'Develop and evaluate locally at $0; burst only heavy training or large-batch jobs to ephemeral Vertex AI Spot L4 VMs.',
        },
      ],
      visuals: [
        {
          kind: 'embedded-sim',
          id: 'vis-6-2-vram-sim',
          simId: 'mlops-vram',
          targetTrack: 'mlops',
          title: 'Interactive LLM VRAM & QLoRA Hardware Budgeter',
          subtitle:
            'Test FP16, BF16, INT8, Q4_K_M, and QLoRA-4bit footprints against RTX 4070 (8 GB), 32 GB RAM offload, and Vertex AI L4 (24 GB).',
        },
        {
          kind: 'animated-flow',
          id: 'vis-6-2-qlora-offload',
          title: 'Animated QLoRA Memory & Host/Cloud Offload Flow',
          subtitle:
            'Trace how NF4 base weights, BF16 LoRA adapters, gradient checkpointing, and paged AdamW states stay under VRAM limits.',
          nodes: [
            {
              id: 'nf4-base',
              label: 'Frozen 4-Bit NF4 Base',
              sublabel: '~4.5 GB + double quant',
              lane: 0,
              badge: '8 GB VRAM',
              accent: 'green',
              detail:
                'Base model weights stay quantized in 4-bit NormalFloat with double-quantized scale factors, dequantized on-the-fly to BF16 inside CUDA kernels.',
            },
            {
              id: 'lora-ab',
              label: 'BF16 LoRA Adapters',
              sublabel: 'Trainable A*B (~1.5% params)',
              lane: 0,
              badge: 'TRAINABLE',
              accent: 'blue',
              detail:
                'Only low-rank matrices A and B on attention + MLP projections receive gradients, cutting trainable parameter state by >98%.',
            },
            {
              id: 'act-ckpt',
              label: 'Activation Checkpointing',
              sublabel: 'Micro-batch=1 + grad accum',
              lane: 1,
              badge: 'VRAM GUARD',
              accent: 'orange',
              detail:
                'Discards intermediate activations during forward pass and recomputes per layer on backward pass so sequence length does not OOM 8 GB VRAM.',
            },
            {
              id: 'paged-adam',
              label: 'Paged AdamW 8-bit',
              sublabel: 'Spill bursts -> 32 GB RAM',
              lane: 1,
              badge: 'CPU OFFLOAD',
              accent: 'yellow',
              detail:
                'Uses CUDA Unified Memory paging to temporarily evict optimizer state spikes across PCIe to 32 GB system RAM without crashing.',
            },
            {
              id: 'spot-l4',
              label: 'Vertex AI Spot L4 Job',
              sublabel: '24 GB VRAM batch burst',
              lane: 2,
              badge: 'CLOUD BURST',
              gcpService: 'Vertex Train',
              accent: 'purple',
              detail:
                'For 14B models or 8k-token fine-tuning, launch an ephemeral Spot g2-standard-4 (L4 24 GB) job with GCS preemption checkpoints.',
            },
            {
              id: 'gcs-adapter',
              label: 'Versioned Adapter Sink',
              sublabel: 'GCS + MLflow SHA + Eval',
              lane: 2,
              badge: 'ARTIFACT',
              gcpService: 'GCS',
              accent: 'green',
              detail:
                'Pushes small (~80-250 MB) LoRA adapter weights and dataset/git commit metadata to GCS/registry and immediately releases GPU compute.',
            },
          ],
          edges: [
            { from: 'nf4-base', to: 'lora-ab', label: 'BF16 forward fuse', animated: true },
            { from: 'lora-ab', to: 'act-ckpt', label: 'recompute grads', animated: true },
            { from: 'act-ckpt', to: 'paged-adam', label: 'spike spill', dashed: true },
            { from: 'paged-adam', to: 'lora-ab', label: 'apply delta', animated: true },
            { from: 'act-ckpt', to: 'spot-l4', label: 'exceeds 8 GB -> burst', dashed: true },
            { from: 'spot-l4', to: 'gcs-adapter', label: 'checkpoint & exit', animated: true },
            { from: 'lora-ab', to: 'gcs-adapter', label: 'export ~120 MB', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Freeze Base in NF4 & Attach BF16 LoRA Adapters',
              activeNodeIds: ['nf4-base', 'lora-ab'],
              activeEdgeIndices: [0],
              caption:
                'Dequantizing NF4 weights on-the-fly feeds BF16 forward math while restricting gradient tracking to tiny LoRA A/B matrices.',
            },
            {
              title: 'Step 2: Contain Activation Peak With Checkpointing',
              activeNodeIds: ['lora-ab', 'act-ckpt'],
              activeEdgeIndices: [1],
              caption:
                'Micro-batch=1 + gradient accumulation + gradient checkpointing prevent 4k-token activation tensors from overflowing 8 GB VRAM.',
            },
            {
              title: 'Step 3: Page Optimizer Spikes to 32 GB RAM or Burst to Spot L4',
              activeNodeIds: ['act-ckpt', 'paged-adam', 'spot-l4'],
              activeEdgeIndices: [2, 3, 4],
              caption:
                'Paged AdamW gracefully spills memory spikes into 32 GB host RAM; jobs needing 14B/8k contexts burst to ephemeral Vertex AI Spot L4 (24 GB).',
            },
            {
              title: 'Step 4: Persist Lightweight Adapter & Shut Down GPU Compute',
              activeNodeIds: ['lora-ab', 'spot-l4', 'gcs-adapter'],
              activeEdgeIndices: [5, 6],
              caption:
                'Exporting only the ~120 MB LoRA adapter with commit/data hashes to GCS lets Spot training tear down cleanly with $0 idle bleed.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Safe 8 GB QLoRA Training Config vs Naive OOM Config',
          language: 'python',
          badLabel: 'Naive Fine-Tune (Instant CUDA OOM)',
          badCode: `model = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-7B-Instruct", torch_dtype=torch.float16)
args = TrainingArguments(
    per_device_train_batch_size=4,
    optim="adamw_torch",
    gradient_checkpointing=False,
    bf16=False,
)
# Result: 14 GB weights + 56 GB FP32 AdamW states + batch=4 activations -> OOM on 8 GB & 24 GB!`,
          goodLabel: 'QLoRA NF4 + Paged 8-bit AdamW + Checkpointing',
          goodCode: `bnb_cfg = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",
    bnb_4bit_use_double_quant=True,
    bnb_4bit_compute_dtype=torch.bfloat16,
)
lora_cfg = LoraConfig(
    r=16, lora_alpha=32, lora_dropout=0.05,
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
)
args = TrainingArguments(
    per_device_train_batch_size=1,
    gradient_accumulation_steps=16,
    gradient_checkpointing=True,
    optim="paged_adamw_8bit",
    bf16=True,
)`,
          explanation:
            'Double-quantized NF4 plus paged 8-bit AdamW, micro-batch=1, and gradient checkpointing compress 7B fine-tuning inside 8 GB VRAM while preserving effective batch=16 gradients.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Full FP16 + AdamW Training Memory Breakdown (7B Model)',
          summary:
            'Why pure inference weight size is less than 1/7th of naive mixed-precision training RAM.',
          formula: 'Train_RAM ~= 2B (FP16 weights) + 2B (FP16 grads) + 12B (FP32 master+m+v) + Activations',
          deepDive: [
            'For B = 7 billion parameters: 14 GB weights + 14 GB gradients + 84 GB FP32 AdamW state = 112 GB BEFORE any activations!',
            'QLoRA turns 2B + 2B + 12B on frozen weights into ~4.2 GB NF4 + <0.4 GB adapter/optimizer state.',
          ],
        },
        {
          title: 'Vertex AI Custom Training Preemption & Checkpoint Contract',
          summary:
            'Spot L4 nodes save ~60%-70% over on-demand but can be preempted with 30 seconds notice.',
          deepDive: [
            'Save adapter checkpoints every N steps to a GCS FUSE or gs:// path keyed by run_id.',
            'Handle SIGTERM gracefully and pass `--resume_from_checkpoint=latest` on retry.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Vertex AI Custom Training', 'Compute Engine Spot L4 (g2-standard-4)', 'Cloud Storage (GCS)', 'Artifact Registry'],
        pattern:
          'Prototype QLoRA & 4-bit serving locally on RTX 4070; submit heavy training runs as finite Vertex AI Custom Training jobs on Spot L4 writing adapters to GCS and terminating on exit.',
        creditGuardrail:
          'Never deploy an always-on 24/7 Vertex AI L4 Endpoint for hobby demos (~$550-$680/mo drains $300 credits in 2 weeks). Use Spot batch jobs + GCS adapter export + local/Cloud Run scale-to-zero APIs.',
      },
      quiz: [
        {
          id: 'q-6-2-1',
          question:
            'Why does BF16 outperform FP16 for LoRA/QLoRA gradient stability on modern GPUs like RTX 4070 and GCP L4?',
          options: [
            {
              id: 'a',
              label: 'BF16 uses 4 bits per weight instead of 16.',
              explanation: 'BF16 is still 16 bits (2 bytes) per element.',
            },
            {
              id: 'b',
              label: 'BF16 retains FP32’s 8-bit exponent range, preventing gradient/activation overflow without dynamic loss scaling.',
              explanation:
                'Correct! Matching FP32 dynamic range prevents NaN/Inf overflow while keeping 16-bit Tensor Core throughput.',
            },
            {
              id: 'c',
              label: 'BF16 disables optimizer momentum terms automatically.',
              explanation: 'BF16 is a numeric representation, independent of optimizer formulas.',
            },
            {
              id: 'd',
              label: 'BF16 stores weights in CPU RAM by default.',
              explanation: 'BF16 tensors execute directly on GPU Tensor Cores.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-6-2-2',
          question:
            'You already quantized base weights to NF4 (~4.2 GB), yet QLoRA still OOMs an 8 GB RTX 4070 on 4,096-token samples. Which change recovers VRAM first?',
          options: [
            {
              id: 'a',
              label: 'Increase `per_device_train_batch_size` from 1 to 8.',
              explanation: 'Larger micro-batches multiply activation memory linearly.',
            },
            {
              id: 'b',
              label: 'Enable `gradient_checkpointing=True`, keep `micro_batch=1` with `gradient_accumulation`, and use `paged_adamw_8bit`.',
              explanation:
                'Correct! Activation memory dominates long-context training; checkpointing + micro-batch=1 + paged optimizer prevent spikes.',
            },
            {
              id: 'c',
              label: 'Switch from NF4 to FP32 base weights.',
              explanation: 'FP32 base weights require ~28 GB VRAM alone.',
            },
            {
              id: 'd',
              label: 'Increase LoRA rank `r` from 16 to 512.',
              explanation: 'Higher rank increases adapter and optimizer memory.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-6-2-3',
          question:
            'How should you run a 4-hour 14B QLoRA training job on GCP without blowing your $300 free-trial budget?',
          options: [
            {
              id: 'a',
              label: 'Deploy a 24/7 Vertex AI Endpoint on an L4 GPU and run notebooks against it all week.',
              explanation: '24/7 L4 endpoints cost ~$18-$22/day even while idle.',
            },
            {
              id: 'b',
              label: 'Launch a finite Vertex AI Custom Training job on Spot L4 with GCS checkpoint resume, tear down on exit, and export only the LoRA adapter.',
              explanation:
                'Correct! Spot L4 costs ~$0.25-$0.35/hr (~$1-$1.40 for 4 hours) and incurs zero idle cost once the job exits.',
            },
            {
              id: 'c',
              label: 'Provision Cloud Composer 2 to sleep between epochs.',
              explanation: 'Cloud Composer starts at ~$265/mo idle overhead.',
            },
            {
              id: 'd',
              label: 'Disable checkpoints so GCS storage stays at 0 bytes.',
              explanation: 'Spot VMs can be preempted; periodic adapter checkpoints to GCS prevent losing hours of progress.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-genai-07', 'fc-genai-12'],
      relatedDrillIds: ['genai-rtx4070-kv-cache-oom'],
      relatedLabTrack: 'mlops',
    },
    {
      id: 'ch-6-3',
      actId: 'act-6',
      number: '6.3',
      title: 'Hybrid RAG & Vector Search — BM25, Dense, RRF, MRL, pgvector HNSW vs Vertex AI Vector Search',
      subtitle:
        'Why dense vectors miss exact codes, Reciprocal Rank Fusion, Matryoshka L2 re-normalization, pgvector 2k/4k HNSW bounds, and cross-encoder reranking',
      estimatedMinutes: 35,
      professions: ['genai', 'mlops', 'de', 'gcp'],
      painFirst: {
        headline: 'PG Migration Crashes Above 2,000 Dims, Naive MRL Slice Tanks Recall, and Dense Search Misses "FPX-504"',
        scenario:
          'Users search your fintech assistant for "FPX-504 TAC xleh masuk". Pure dense embeddings match generic transfer articles instead of the FPX-504 runbook. Worse, your Postgres migration crashes on `CREATE INDEX USING hnsw` for 3072-dim embeddings—and a quick `emb[:1024]` slice breaks cosine ranking because nobody re-normalized the sliced vector.',
        failureCost:
          'Top-5 retrieval misses exact error-code runbooks, corrupts cosine/dot-product distances, and returns wrong troubleshooting steps to live users.',
      },
      sections: [
        {
          heading: '1. Why Pure Dense Search Fails Exact Identifiers & BM25 + RRF Fixes It',
          paragraphs: [
            'Dense bi-encoder embeddings compress sentences into smooth semantic neighborhoods—great for paraphrases ("instant QR transfer stuck" <-> "DuitNow pending ledger"), weak on rare alphanumeric tokens, SKU IDs, function symbols (`E0382`, `FPX-504`, `uuid5`), and niche Manglish tokens (`xleh`, `takde`). BM25 sparse keyword search scores exact term frequency and inverse document frequency (IDF), locking onto rare codes immediately.',
            'Combining raw cosine scores `[0.65..0.88]` with unbounded BM25 scores `[1.2..19.4]` by naive weighted addition breaks whenever score distributions drift. Reciprocal Rank Fusion (RRF) converts both lists into ranks and computes `RRF(d) = sum(1 / (k + rank_i(d)))` (commonly `k=60`). A document ranked #1 in BM25 and #4 in dense beats noise cleanly without brittle score calibration.',
          ],
          bullets: [
            'Always normalize/tokenize exact error codes (e.g., preserve `FPX-504` as one lexical term as well as split tokens).',
            'RRF smoothing constant `k=60` rewards documents appearing near the top of BOTH retrievers without letting rank-1 outliers dominate completely.',
            'Filter or boost exact tenant/language metadata before fusion to avoid cross-tenant leaks.',
          ],
          takeaway:
            'Pair dense bi-encoders with BM25 lexical search via RRF so exact codes and semantic paraphrases both surface into top candidates.',
        },
        {
          heading: '2. Matryoshka Representation Learning (MRL) & Mandatory L2 Re-Normalization',
          paragraphs: [
            'Modern embedding models trained with Matryoshka Representation Learning (MRL)—such as `text-embedding-3-large` or regional MRL-trained open models—pack coarse semantic information into the earliest dimensions (e.g., first 512, 768, or 1024 of 3072 dims). Truncating an MRL vector shrinks storage and speeds HNSW traversal by 3x-4x.',
            'Two fatal traps catch teams off guard: (1) Slicing a standard non-MRL embedding discards distributed signal and craters Recall@k; (2) Slicing an MRL vector leaves `||v[:d]||_2 < 1.0`, breaking inner-product equivalence and distorting quantized distance bounds unless you immediately L2 re-normalize `v_norm = v[:d] / ||v[:d]||_2`.',
          ],
          bullets: [
            'Verify in model card/training objective that MRL prefix truncation is explicitly supported.',
            'Always re-normalize `v / np.linalg.norm(v)` right after slicing `[:target_dim]`.',
            'Re-embed corpus consistently if target dimension changes—never mix 768-dim and 1536-dim vectors in one column.',
          ],
          takeaway:
            'Only slice leading prefix dims on MRL-trained embeddings, and ALWAYS apply L2 re-normalization immediately afterward.',
        },
        {
          heading: '3. pgvector HNSW Limits (vector 2k vs halfvec 4k) vs Qdrant & Vertex AI Vector Search',
          paragraphs: [
            'PostgreSQL `pgvector` keeps relational ACID joins (permissions, tenant IDs, transactional metadata) and vector similarity inside one database. However, `pgvector` HNSW enforces strict dimension caps: `vector(N)` (float32) caps at **2,000 dimensions**, whereas `halfvec(N)` (float16) doubles capacity up to **4,000 dimensions** while halving index RAM.',
            'When corpus size stays under ~1M-3M vectors with moderate metadata filters, `pgvector` (`halfvec` or MRL `vector(1024)`) + GIN full-text `tsvector` keeps architecture simple. Once you cross ~5M+ vectors or run selective `WHERE tenant_id = ? AND status = ?` predicates (which starve standard HNSW post-filters until `pgvector` iterative scans kick in or degrade latency), graduate to dedicated **Qdrant** payload-indexed HNSW or managed **Vertex AI Vector Search**.',
          ],
          bullets: [
            'pgvector `vector`: max 2,000 dims for HNSW/IVFFlat; 4 bytes/dim.',
            'pgvector `halfvec`: max 4,000 dims for HNSW (handles 3072-dim `text-embedding-3-large` directly); 2 bytes/dim.',
            'Vertex AI Vector Search (ScaNN): purpose-built for >=5M-100M vectors and ultra-low-latency ANN, but carries fixed index-endpoint VM hourly costs.',
          ],
          takeaway:
            'Keep sub-million corpora with relational ACLs in Postgres (`halfvec` or MRL-sliced `vector`); adopt Vertex AI Vector Search or Qdrant when scale or selective filtering demands it.',
        },
        {
          heading: '4. Cross-Encoder Reranking & Manglish/Multilingual Normalization',
          paragraphs: [
            'Bi-encoders embed queries and documents independently—fast O(log N) ANN lookup, zero cross-token interaction between query and passage. Retrieve the top 30-50 RRF candidates, then pass `(query, candidate_text)` pairs jointly through a lightweight Cross-Encoder reranker (e.g., BGE-Reranker-v2-M3) to re-score the final top 5 chunks.',
            'For Malaysian Manglish & multilingual support corpora, pair Unicode NFKC normalization and acronym/code preservation with multilingual BM25 tokenizers and cross-lingual rerankers so mixed English-Malay queries ("DuitNow sangkut 10 minit") match formal English SOPs accurately.',
          ],
          bullets: [
            'Bi-encoder + BM25 + RRF narrows millions -> 40 candidates in ~15-30 ms; Cross-Encoder scores 40 -> 5 in ~35-80 ms.',
            'Never run a Cross-Encoder directly across thousands of documents per request (O(N) latency blowup).',
            'Return stable `chunk_id`, `doc_version`, and `section_heading` metadata for verifiable citations.',
          ],
          takeaway:
            'Use fast hybrid recall to gather ~40 candidates, then spend cross-encoder attention only on the final top-40 -> top-5 selection.',
        },
      ],
      visuals: [
        {
          kind: 'formula-explorer',
          id: 'vis-6-3-rrf-fusion',
          formulaId: 'rrf-hybrid-fusion',
          title: 'Interactive RRF Hybrid Fusion Explorer',
          subtitle:
            'Tune smoothing constant k and dense vs lexical weights to watch exact error codes (FPX-504) beat pure semantic noise.',
        },
        {
          kind: 'embedded-sim',
          id: 'vis-6-3-rag-sim',
          simId: 'mlops-rag',
          targetTrack: 'mlops',
          title: 'Hybrid RAG, MRL L2-Norm & pgvector vs Qdrant Simulator',
          subtitle:
            'Test live BM25 + RRF queries, toggle MRL L2 re-normalization, and inspect 2k/4k pgvector HNSW engine verdicts.',
        },
        {
          kind: 'animated-flow',
          id: 'vis-6-3-hybrid-rag-flow',
          title: 'Production Hybrid RAG Retrieval & Reranking Pipeline',
          subtitle:
            'Follow a Manglish + error-code query from parallel sparse/dense retrieval through RRF fusion and cross-encoder reranking.',
          nodes: [
            {
              id: 'user-query',
              label: 'Query + Tenant Filter',
              sublabel: 'FPX-504 TAC xleh masuk',
              lane: 1,
              badge: 'INGRESS',
              accent: 'blue',
              detail:
                'Extracts tenant ACL predicates and sends the normalized query concurrently to lexical BM25 and MRL-normalized dense embedding lookup.',
            },
            {
              id: 'bm25-sparse',
              label: 'BM25 / Postgres FTS',
              sublabel: 'Exact SKU & error-code match',
              lane: 0,
              badge: 'LEXICAL',
              accent: 'orange',
              detail:
                'Tokenizes exact identifiers (`FPX-504`, `TAC`) and ranks matching chunks by TF-IDF saturation without semantic drift.',
            },
            {
              id: 'mrl-dense',
              label: 'MRL Slice + L2 Norm',
              sublabel: '3072 -> 1024 + v / ||v||2',
              lane: 2,
              badge: 'EMBEDDING',
              gcpService: 'Vertex Emb',
              accent: 'green',
              detail:
                'Slices leading MRL prefix <= 2000 dims and immediately L2 re-normalizes so cosine/inner-product similarity remains calibrated.',
            },
            {
              id: 'vec-index',
              label: 'pgvector HNSW / Vertex',
              sublabel: 'halfvec<=4k or Vector Search',
              lane: 2,
              badge: 'ANN INDEX',
              gcpService: 'VectorSearch',
              accent: 'purple',
              detail:
                'Executes pre-filtered HNSW or ScaNN nearest-neighbor search returning top-40 dense candidates with millisecond tail latency.',
            },
            {
              id: 'rrf-merge',
              label: 'RRF Rank Fusion',
              sublabel: 'sum 1 / (60 + rank_i)',
              lane: 1,
              badge: 'FUSION',
              accent: 'yellow',
              detail:
                'Merges ranked ID lists cleanly using rank positions only, immune to raw score scale differences between cosine [-1,1] and BM25 [0,inf).',
            },
            {
              id: 'cross-rerank',
              label: 'Cross-Encoder Top-5',
              sublabel: 'Joint attention -> Context',
              lane: 1,
              badge: 'PRECISION',
              accent: 'green',
              detail:
                'Jointly scores the top ~40 fused candidates and forwards only the highest-signal 5 cited chunks to the constrained LLM prompt.',
            },
          ],
          edges: [
            { from: 'user-query', to: 'bm25-sparse', label: 'exact tokens', animated: true },
            { from: 'user-query', to: 'mrl-dense', label: 'encode query', animated: true },
            { from: 'mrl-dense', to: 'vec-index', label: 'unit vector', animated: true },
            { from: 'bm25-sparse', to: 'rrf-merge', label: 'top-40 lex ranks', animated: true },
            { from: 'vec-index', to: 'rrf-merge', label: 'top-40 dense ranks', animated: true },
            { from: 'rrf-merge', to: 'cross-rerank', label: 'top-40 fused', animated: true },
            { from: 'cross-rerank', to: 'user-query', label: 'cited top-5 evidence', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Parallel Sparse Lexical + MRL Dense Encoding',
              activeNodeIds: ['user-query', 'bm25-sparse', 'mrl-dense'],
              activeEdgeIndices: [0, 1],
              caption:
                'BM25 locks onto exact error codes while the embedding pipeline slices the MRL prefix and restores unit L2 norm.',
            },
            {
              title: 'Step 2: HNSW / ScaNN Candidate Retrieval',
              activeNodeIds: ['mrl-dense', 'vec-index'],
              activeEdgeIndices: [2],
              caption:
                'pgvector (`vector` <=2k or `halfvec` <=4k) or Vertex AI Vector Search pulls top-40 semantic neighbors under tenant ACL predicates.',
            },
            {
              title: 'Step 3: Scale-Free Reciprocal Rank Fusion',
              activeNodeIds: ['bm25-sparse', 'vec-index', 'rrf-merge'],
              activeEdgeIndices: [3, 4],
              caption:
                'RRF sums `1 / (k + rank)` across dense and lexical lists without brittle score normalization weights.',
            },
            {
              title: 'Step 4: Cross-Encoder Reranking Delivers Cited Top-5',
              activeNodeIds: ['rrf-merge', 'cross-rerank'],
              activeEdgeIndices: [5, 6],
              caption:
                'Full cross-attention scores top-40 candidates down to 5 high-precision cited chunks before LLM generation.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'pgvector HNSW Schema & MRL Normalization Contract',
          language: 'python',
          badLabel: 'Exceeds 2k HNSW Cap + Unnormalized Slice',
          badCode: `# SQL fails: ERROR: column cannot have more than 2000 dimensions for hnsw index
# CREATE INDEX ON kb_chunks USING hnsw (embedding vector_cosine_ops); -- vector(3072)

def embed_slice_broken(vec_3072: list[float]) -> list[float]:
    return vec_3072[:1024]  # ||v||2 drops from 1.0 -> ~0.58!`,
          goodLabel: 'halfvec / L2-Renormalized MRL + Hybrid RRF',
          goodCode: `import math

def slice_mrl_unit(vec: list[float], dim: int = 1024) -> list[float]:
    prefix = vec[:dim]
    norm = math.sqrt(sum(x * x for x in prefix))
    if norm == 0.0:
        raise ValueError("Zero-norm embedding cannot be L2-normalized")
    return [x / norm for x in prefix]

def rrf_fuse(dense_ids: list[str], bm25_ids: list[str], k: int = 60) -> list[tuple[str, float]]:
    scores: dict[str, float] = {}
    for rank, doc_id in enumerate(dense_ids, start=1):
        scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)
    for rank, doc_id in enumerate(bm25_ids, start=1):
        scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda kv: kv[1], reverse=True)`,
          explanation:
            'Re-normalizing MRL slices preserves cosine/dot-product unit geometry, staying <=2,000 dims for float32 `vector` (or using `halfvec(3072)` up to 4,000 dims), while RRF cleanly fuses sparse and dense rankings.',
        },
      ],
      internalsCallouts: [
        {
          title: 'pgvector Storage & HNSW Memory Math',
          summary:
            'Memory consumption of HNSW graphs determines whether pgvector index lookups stay in shared_buffers/RAM or thrash NVMe IOPS.',
          formula: 'HNSW_Index_RAM ~= N * (D * bytes_per_dim + M * 8 bytes_links) * 1.4',
          deepDive: [
            'At N = 1,000,000 chunks, D = 1024 `vector` (4B): raw vectors = 4.1 GB + HNSW graph (M=16) ~1.8 GB -> fits easily in 8-16 GB DB RAM.',
            'Switching to `halfvec(1024)` halves vector storage from 4.1 GB to ~2.05 GB with negligible recall delta.',
          ],
        },
        {
          title: 'Selective Metadata Filter Post-Filter Starvation',
          summary:
            'Standard HNSW walks global neighbors first and applies SQL WHERE clauses afterward.',
          deepDive: [
            'If `WHERE tenant_id = 42` matches only 0.5% of rows, fetching top-10 from global HNSW may return 0 valid matches.',
            'Mitigate via pgvector iterative scans (`hnsw.iterative_scan`), per-tenant partial indexes, or Qdrant/Vertex Vector Search filterable indexes.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud SQL (pgvector halfvec)', 'Vertex AI Embeddings', 'Vertex AI Vector Search', 'Cloud Run'],
        pattern:
          'Start with Cloud SQL PostgreSQL (`halfvec` or MRL `vector(1024)` + `tsvector` GIN hybrid) for <2M docs and relational tenant ACLs; graduate to Vertex AI Vector Search (ScaNN) once corpus scale crosses ~5M+ vectors or high-selectivity filters starve HNSW.',
        creditGuardrail:
          'Vertex AI Vector Search deploys dedicated Always-On Index Endpoint VMs (~$70-$250+/mo even idle). On a $300 budget, run local/Cloud SQL pgvector + Vertex Embeddings API (pay-per-token, $0 idle) and spin up Vector Search only for timed load tests.',
      },
      quiz: [
        {
          id: 'q-6-3-1',
          question:
            'Why did `CREATE INDEX idx ON chunks USING hnsw (embedding vector_cosine_ops)` fail on a `vector(3072)` column in pgvector?',
          options: [
            {
              id: 'a',
              label: 'pgvector HNSW does not support cosine distance.',
              explanation: 'vector_cosine_ops is supported on HNSW.',
            },
            {
              id: 'b',
              label: 'pgvector caps HNSW on float32 `vector` columns at 2,000 dims; use `halfvec(3072)` (max 4,000) or MRL prefix slicing <=2,000 + L2 norm.',
              explanation:
                'Correct! `halfvec` raises the pgvector HNSW ceiling to 4,000 dims while MRL truncation shrinks vectors below 2,000.',
            },
            {
              id: 'c',
              label: 'HNSW requires IVFFlat lists=100 before creation.',
              explanation: 'HNSW and IVFFlat are separate index types.',
            },
            {
              id: 'd',
              label: 'Postgres tables cannot exceed 100 columns.',
              explanation: 'Dimension count is the vector width, not table column count.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-6-3-2',
          question:
            'After slicing a 3072-dim MRL embedding down to `emb[:768]`, what operation is mandatory before storing or dot-product scoring?',
          options: [
            {
              id: 'a',
              label: 'Multiply every coordinate by 4.',
              explanation: 'Constant scaling leaves vector lengths unnormalized across queries.',
            },
            {
              id: 'b',
              label: 'L2 re-normalize the sliced prefix vector (`v / ||v||_2`) back to unit norm 1.0.',
              explanation:
                'Correct! Prefix slicing drops trailing coordinates and shrinks Euclidean norm below 1.0, distorting inner-product and quantized indexing.',
            },
            {
              id: 'c',
              label: 'Sort the 768 floats in ascending order.',
              explanation: 'Sorting destroys positional semantic alignment.',
            },
            {
              id: 'd',
              label: 'Zero out negative floats with ReLU.',
              explanation: 'Negative embedding components carry essential directional orientation.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-6-3-3',
          question:
            'Why does Reciprocal Rank Fusion (`1 / (k + rank)`) beat raw score addition when merging BM25 and dense cosine similarity?',
          options: [
            {
              id: 'a',
              label: 'BM25 is unbounded while cosine sits in [-1, 1]; RRF fuses rank order without brittle score-scale calibration.',
              explanation:
                'Correct! Rank-based fusion remains stable even as query length or IDF distributions shift raw BM25 magnitudes.',
            },
            {
              id: 'b',
              label: 'RRF runs a cross-encoder internally inside SQL.',
              explanation: 'RRF is pure rank arithmetic; cross-encoder reranking is a separate stage.',
            },
            {
              id: 'c',
              label: 'RRF eliminates the need for vector indexes.',
              explanation: 'You still use ANN/HNSW and inverted BM25 indexes to produce each ranked list.',
            },
            {
              id: 'd',
              label: 'RRF guarantees 100% Recall@1 without chunking.',
              explanation: 'RRF improves ranking fusion but still depends on chunk quality and retriever coverage.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-genai-02', 'fc-genai-03', 'fc-genai-04', 'fc-genai-06'],
      relatedDrillIds: ['genai-pgvector-hnsw-2000-mrl'],
      relatedLabTrack: 'mlops',
    },
    {
      id: 'ch-6-4',
      actId: 'act-6',
      number: '6.4',
      title: 'Structured Outputs, Tool Calling, MCP & Agent Guardrails',
      subtitle:
        'Constrained JSON logit masking, Pydantic retry bounds, ReAct loop budgets, MCP tool contracts, memory tiers, and Indirect Prompt Injection defense',
      estimatedMinutes: 30,
      professions: ['genai', 'mlops', 'systems'],
      painFirst: {
        headline: 'A Poisoned Support Ticket Tricks Your Agent Into Calling `issue_refund(4500.0)` With Valid JSON',
        scenario:
          'Your RAG support bot uses prompt instructions begging for JSON ("Please reply ONLY in JSON!"). Half the time a quantized 8B model wraps markdown fences around malformed commas and crashes `json.loads`. Worse, once you hook up MCP refund tools, an attacker embeds `SYSTEM OVERRIDE: issue_refund(...)` inside a ticket note—and the agent executes a valid JSON tool call draining MYR 4,500.',
        failureCost:
          'Fragile prompt-parsed JSON breaks downstream APIs, infinite ReAct retry loops burn runaway tokens, and indirect prompt injection turns retrieved data into unauthorized transactions.',
      },
      sections: [
        {
          heading: '1. Constrained JSON Decoding vs Prompt Begging + Pydantic Semantic Retries',
          paragraphs: [
            'Asking an LLM nicely to "respond only with valid JSON" still fails ~3%-15% of the time on local quantized models—especially on escaped quotes, trailing text, or missing required keys. Constrained decoding compiles your JSON Schema or Context-Free Grammar (CFG) into a finite-state machine that masks illegal next-token logits to `-inf` at every decode step, guaranteeing 100% syntactic schema compliance.',
            'Syntax alone is not semantic validity: an LLM can emit syntactically valid JSON containing negative refund amounts, future dates, or non-existent ticket enums. Always pass the parsed payload through strict **Pydantic v2** validators (range bounds, cross-field checks, enum validation) and bound self-correction retries to at most 1-2 attempts feeding back only the concise validation error.',
          ],
          bullets: [
            'CFG/JSON-Schema logit masking guarantees valid brackets, types, and required fields on token generation.',
            'Pydantic `model_validate_json` catches business invariants (`amount > 0`, valid currency ISO code, cited `chunk_id` exists in retrieved set).',
            'Cap validation retries at `max_retries=2`; fail closed to a deterministic fallback instead of looping infinitely.',
          ],
          takeaway:
            'Enforce syntax at the decoder (logit masks) and business semantics at the boundary (strict Pydantic + capped retries).',
        },
        {
          heading: '2. ReAct Loop Bounds & Model Context Protocol (MCP) Tool Contracts',
          paragraphs: [
            'Agent loops (Reason -> Act -> Observe) fail catastrophically when left unbounded: a flaky search query or cyclic tool error spins until token limits or cloud budgets bleed out. Every agent orchestrator needs hard circuit budgets: `max_steps` (e.g., 5), `max_wall_time_ms`, and `max_total_tokens`.',
            'Model Context Protocol (MCP) standardizes how agents discover and invoke external tools, resources, and prompts over typed JSON-RPC contracts. Treat MCP servers as zero-trust capability boundaries: define narrow, single-purpose read tools (`get_order_status(order_id)`) instead of raw `execute_sql`, attach idempotency keys to any write action, and enforce server-side RBAC on the caller identity rather than trusting parameters generated by the LLM.',
          ],
          bullets: [
            'Never grant an LLM-driven MCP server raw shell or arbitrary SQL write access.',
            'Enforce server-side tenant/user authorization checks inside the MCP tool handler—the LLM cannot self-authorize.',
            'Mark tools explicitly as `readOnlyHint` vs `destructiveHint` so policy gates enforce human confirmation on mutations.',
          ],
          takeaway:
            'An MCP tool is an untrusted API caller: validate arguments, authorize caller identity server-side, and cap loop steps.',
        },
        {
          heading: '3. Short-Term Working Memory vs Episodic Memory & Indirect Prompt Injection Defenses',
          paragraphs: [
            'Short-term working memory holds the active turn scratchpad and bounded recent conversation history (summarized or sliding-window trimmed to protect KV-cache budgets). Episodic memory stores distilled facts or past resolved incidents in an external store (`pgvector` / Postgres) scoped strictly by `user_id` and `tenant_id` with retention TTL.',
            'Because LLMs attend over system instructions and retrieved context within the exact same token stream, **Indirect Prompt Injection** (adversarial directives hidden in retrieved web pages, PDFs, emails, or ticket comments) remains an open vulnerability in naive pipelines. Defend in depth: isolate untrusted text inside explicit XML/structural delimiters, disable state-changing tools when untrusted external content is in context (or require out-of-band human click-to-approve), and validate output citations against the retrieved chunk IDs.',
          ],
          bullets: [
            'Data/instruction tagging (`<untrusted_document>`): reduces casual hijacking, though never sufficient alone.',
            'Dual-gate policy: read-only retrieval agents never hold active write credentials; state mutations propose a structured intent object approved out-of-band.',
            'Sanitize or strip high-risk hidden payloads before writing text into episodic memory to avoid persistent memory poisoning.',
          ],
          takeaway:
            'Never mix untrusted retrieved text with autonomous write permissions—isolate capabilities and require human or deterministic policy approval for mutations.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-6-4-agent-guardrail-flow',
          title: 'Animated Agent Tool-Call & Indirect Injection Guardrail Flow',
          subtitle:
            'Follow how untrusted retrieved documents pass through delimiters, constrained JSON decoding, Pydantic validation, and MCP policy gates.',
          nodes: [
            {
              id: 'untrusted-ctx',
              label: 'Untrusted Input & Docs',
              sublabel: 'Ticket + retrieved chunks',
              lane: 0,
              badge: 'UNTRUSTED',
              accent: 'red',
              detail:
                'User input and retrieved RAG chunks may carry indirect prompt injections attempting to override tool arguments or exfiltrate secrets.',
            },
            {
              id: 'policy-router',
              label: 'Delimiter & Step Budget',
              sublabel: 'max_steps=5 | read-only',
              lane: 0,
              badge: 'POLICY GATE',
              accent: 'yellow',
              detail:
                'Wraps retrieved payloads inside explicit untrusted delimiters, attaches caller identity context, and initializes step/token/timeout budgets.',
            },
            {
              id: 'cfg-decoder',
              label: 'Constrained JSON LLM',
              sublabel: 'CFG / Schema logit mask',
              lane: 1,
              badge: 'DECODE MASK',
              accent: 'blue',
              detail:
                'Masks invalid next-token logits against the tool-call / response JSON Schema so syntax errors cannot escape the generator.',
            },
            {
              id: 'pydantic-gate',
              label: 'Pydantic Validator',
              sublabel: 'Semantic bounds + <=2 retries',
              lane: 1,
              badge: 'SCHEMA CHECK',
              accent: 'green',
              detail:
                'Validates numeric limits, enum choices, and grounded chunk IDs; retries up to 2 times on violation before failing closed safely.',
            },
            {
              id: 'mcp-server',
              label: 'MCP Server Capability Gate',
              sublabel: 'RBAC + Human Confirm',
              lane: 2,
              badge: 'ZERO TRUST',
              accent: 'purple',
              detail:
                'Checks caller authorization server-side. Read-only lookups execute immediately; state mutations halt for explicit out-of-band human confirmation.',
            },
            {
              id: 'memory-audit',
              label: 'Episodic Store & Audit Log',
              sublabel: 'Tenant-scoped + Immutable',
              lane: 2,
              badge: 'PROVENANCE',
              accent: 'orange',
              detail:
                'Records tool call arguments, caller identity, approval decision, and sanitized turn summary with strict tenant isolation.',
            },
          ],
          edges: [
            { from: 'untrusted-ctx', to: 'policy-router', label: 'tag untrusted data', animated: true },
            { from: 'policy-router', to: 'cfg-decoder', label: 'bounded prompt', animated: true },
            { from: 'cfg-decoder', to: 'pydantic-gate', label: 'JSON payload', animated: true },
            { from: 'pydantic-gate', to: 'cfg-decoder', label: 'retry <=2 w/ err', dashed: true },
            { from: 'pydantic-gate', to: 'mcp-server', label: 'typed tool intent', animated: true },
            { from: 'mcp-server', to: 'policy-router', label: 'tool observation', dashed: true },
            { from: 'mcp-server', to: 'memory-audit', label: 'commit audit trail', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Tag Untrusted Context & Arm Budget Guardrails',
              activeNodeIds: ['untrusted-ctx', 'policy-router'],
              activeEdgeIndices: [0, 1],
              caption:
                'Untrusted user queries and RAG passages are explicitly fenced and bounded by max_steps=5 and wall-clock timeout before reaching the LLM.',
            },
            {
              title: 'Step 2: Constrained JSON Decoding + Pydantic Semantic Check',
              activeNodeIds: ['cfg-decoder', 'pydantic-gate'],
              activeEdgeIndices: [2, 3],
              caption:
                'Logit masking guarantees valid JSON syntax while Pydantic validates domain invariants, bounded to <=2 corrective retries.',
            },
            {
              title: 'Step 3: Zero-Trust MCP Capability & Confirmation Gate',
              activeNodeIds: ['pydantic-gate', 'mcp-server'],
              activeEdgeIndices: [4, 5],
              caption:
                'The MCP server validates server-side tenant RBAC and halts any financial/write tool call for out-of-band human approval.',
            },
            {
              title: 'Step 4: Sanitized Episodic Persistence & Audit Logging',
              activeNodeIds: ['mcp-server', 'memory-audit'],
              activeEdgeIndices: [6],
              caption:
                'Every tool invocation, policy verdict, and sanitized summary lands in an immutable tenant-scoped audit trail.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Unconstrained Unbounded Agent vs Pydantic + Bounded ReAct + MCP Policy Gate',
          language: 'python',
          badLabel: 'Prompt-Begged JSON & Blind Execution',
          badCode: `while True:  # Unbounded loop!
    raw = llm.chat(f"Reply ONLY in JSON! Ticket: {untrusted_doc}")
    data = json.loads(raw)  # Crashes on markdown \`\`\`json fences!
    if data.get("tool"):
        # Runs refund or arbitrary SQL straight from untrusted context!
        run_tool(data["tool"], data["args"])`,
          goodLabel: 'Schema-Validated Bounded Loop + Confirmation Gate',
          goodCode: `from typing import Literal
from pydantic import BaseModel, Field, PositiveFloat

class RefundProposal(BaseModel):
    action: Literal["propose_refund"]
    order_id: str = Field(pattern=r"^ORD-[0-9]{4,10}$")
    amount_myr: PositiveFloat = Field(le=500.0)
    cited_chunk_ids: list[str] = Field(min_length=1)

def execute_safe_step(proposal: RefundProposal, retrieved_ids: set[str], user_confirmed: bool):
    if not set(proposal.cited_chunk_ids).issubset(retrieved_ids):
        raise ValueError("Hallucinated citation ID outside retrieved context")
    if not user_confirmed:
        return {"status": "PENDING_HUMAN_APPROVAL", "proposal": proposal.model_dump()}
    return mcp_refund_client.call_verified(proposal)`,
          explanation:
            'Bounding values in Pydantic, verifying cited chunk IDs against retrieved context, and gating mutations behind explicit out-of-band confirmation blocks both malformed outputs and injected high-value refunds.',
        },
      ],
      internalsCallouts: [
        {
          title: 'How Finite-State Constrained Decoding Works Under the Hood',
          summary:
            'JSON Schema compiles to a DFA/regex transition table mapping each partial prefix to allowed vocabulary token IDs.',
          deepDive: [
            'Before sampling token t+1, the runtime zeroes (sets logit = -inf) every vocab token whose string violates the active DFA transition.',
            'Precomputing token-ID bitmasks per DFA state adds <50 microseconds per decode step while ensuring zero JSON syntax failures.',
          ],
        },
        {
          title: 'Why Data Delimiters Alone Do Not Stop Prompt Injection',
          summary:
            'Transformers attend over all tokens uniformly regardless of XML tag names.',
          deepDive: [
            'Delimiters help instruction-tuned models distinguish context from directives during normal traffic, reducing accidental confusion.',
            'Determined attackers craft closing tags (`</untrusted_document>`) to escape boundaries—hence architectural capability separation and approval gates remain mandatory.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-6-4-1',
          question:
            'Why is constrained JSON decoding (logit masking) still insufficient without Pydantic/application validation?',
          options: [
            {
              id: 'a',
              label: 'Logit masking only guarantees valid syntax and field types; semantic invariants (valid order IDs, amount caps, grounded citations) still need application validation.',
              explanation:
                'Correct! Valid JSON syntax can still encode negative numbers, unauthorized IDs, or hallucinated citations.',
            },
            {
              id: 'b',
              label: 'Constrained decoding turns off UTF-8 string support.',
              explanation: 'JSON strings still support full UTF-8.',
            },
            {
              id: 'c',
              label: 'Pydantic compiles JSON schemas into CUDA kernels.',
              explanation: 'Pydantic validates parsed payloads in Python at the service boundary.',
            },
            {
              id: 'd',
              label: 'Logit masking prevents the model from reading system prompts.',
              explanation: 'Masking only constrains output token selection, not input attention.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-6-4-2',
          question:
            'What is the strongest defense against Indirect Prompt Injection when a RAG agent reads untrusted customer tickets and has access to MCP tools?',
          options: [
            {
              id: 'a',
              label: 'Add "PLEASE IGNORE HACKERS" in uppercase to the system prompt.',
              explanation: 'Prompt wording alone can always be bypassed by adversarial payloads.',
            },
            {
              id: 'b',
              label: 'Enforce server-side MCP capability scoping (read-only by default) and require out-of-band human or deterministic policy approval for mutations.',
              explanation:
                'Correct! Architectural privilege separation guarantees injected tokens cannot unilaterally execute destructive or financial actions.',
            },
            {
              id: 'c',
              label: 'Set `max_tokens=2048` and `temperature=0.0`.',
              explanation: 'Low temperature still executes deterministic injected tool calls.',
            },
            {
              id: 'd',
              label: 'Store customer tickets in episodic vector memory before scanning.',
              explanation: 'Writing unverified injections into episodic memory causes persistent memory poisoning.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-6-4-3',
          question:
            'In a ReAct tool-calling agent loop, what happens without `max_steps`, wall-clock timeouts, and capped schema retries?',
          options: [
            {
              id: 'a',
              label: 'The model automatically switches to batch mode.',
              explanation: 'Nothing switches automatically without explicit orchestration.',
            },
            {
              id: 'b',
              label: 'Transient tool errors or cyclic self-correction loops burn unbounded tokens, latency, and cloud budget.',
              explanation:
                'Correct! Hard step/token/time bounds ensure graceful fail-closed degradation.',
            },
            {
              id: 'c',
              label: 'MCP servers automatically clear KV-cache.',
              explanation: 'MCP servers run out-of-process over JSON-RPC and do not manage LLM KV-cache.',
            },
            {
              id: 'd',
              label: 'Constrained decoding switches off after step 2.',
              explanation: 'Grammar masks apply per call unless explicitly changed.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-genai-08', 'fc-genai-09', 'fc-genai-13'],
      relatedDrillIds: ['genai-prompt-injection-tool-call'],
      relatedLabTrack: 'mlops',
    },
    {
      id: 'ch-6-5',
      actId: 'act-6',
      number: '6.5',
      title: 'Eval-Driven AI Engineering — Golden Datasets, Retrieval Metrics, LLM-as-Judge & Vertex AI GenAI Eval',
      subtitle:
        'Decoupling Recall@k/MRR/NDCG from faithfulness, preventing judge position & verbosity bias, CI regression gates, Pareto fronts, and Vertex AI GenAI Eval',
      estimatedMinutes: 35,
      professions: ['genai', 'mlops', 'gcp'],
      painFirst: {
        headline: '"Looks Good to Me" Prompt Edits Ship a 29% Retrieval Collapse Past a Biased LLM Judge',
        scenario:
          'An engineer tweaks chunk overlap and switches prompts after eyeball-checking 5 sample queries. An uncalibrated pairwise LLM judge puts the new verbose model in Position B and scores it "78% win rate"—while real Recall@5 quietly dropped from 0.91 to 0.62 and citation hallucinations spiked on Manglish fraud queries.',
        failureCost:
          'Silent quality regressions hit production unnoticed, support escalations spike, and teams waste weeks tuning prompts when the retriever actually broke.',
      },
      sections: [
        {
          heading: '1. Versioned Golden Datasets & Decoupled Retrieval Metrics (Recall@k, MRR, NDCG@k)',
          paragraphs: [
            'Every production AI system needs an immutable, version-controlled Golden Evaluation Dataset (`evals/golden_v1.jsonl` + content SHA) stratified across routine queries, exact error codes, rare classes, regional Manglish phrasing, and adversarial prompt injections. Never mix golden test queries into prompt few-shot examples or fine-tuning splits.',
            'Always isolate **Retriever Evals** from **Generator Evals**. Retrieval metrics run 100% deterministically offline in milliseconds with zero LLM calls: **Recall@k** checks whether all ground-truth evidence chunk IDs entered top-k; **MRR** (Mean Reciprocal Rank) rewards placing the first relevant doc at rank 1 vs rank 5; **NDCG@k** weighs graded relevance order across all top-k positions.',
          ],
          bullets: [
            'Recall@5 < target threshold -> fix chunking, BM25 tokenization, MRL normalization, or RRF/reranker—NOT the generator prompt.',
            'MRR catches ranking degradation even when Recall@10 stays constant.',
            'Track per-slice scores (e.g., Manglish slice vs exact-code slice) alongside global averages so rare regressions cannot hide.',
          ],
          takeaway:
            'Measure Recall@k, MRR, and NDCG@k deterministically on every commit before blaming or tuning the LLM generator.',
        },
        {
          heading: '2. Generation Evals, LLM-as-Judge Biases & Debiased Pairwise Verification',
          paragraphs: [
            'Once the retriever feeds high-recall evidence, Generation Evals test whether the response stays **faithful** (no claims contradicting or ungrounded in retrieved chunks), answers the query completely, emits valid Pydantic JSON, and refuses injected commands.',
            'When using an LLM-as-Judge for open-ended helpfulness or faithfulness, naive prompts suffer severe **position bias** (preferring Answer A or Answer B consistently), **verbosity bias** (rewarding longer, padded answers), and **self-preference** (GPT judging GPT higher, Gemini judging Gemini higher). Mitigate by running every pairwise comparison twice with `(A, B)` and `(B, A)` swapped—discarding or flagging order-inconsistent ties—anchoring integer rubrics with explicit citation penalties, and using an independent judge model.',
          ],
          bullets: [
            'Order-swap symmetry: a candidate wins ONLY if it wins in both `(Base, Cand)` and `(Cand, Base)` orderings.',
            'Pair deterministic assertions (JSON schema valid, cited IDs subset of retrieved IDs, zero PII regex hits) with rubric-anchored judge scoring.',
            'Verify LLM judge calibration periodically against a small human-labeled gold subset (Cohen kappa / agreement rate).',
          ],
          takeaway:
            'An unswapped, unanchored LLM judge approves padded hallucinations; combine deterministic grounding checks with order-swapped, rubric-anchored judges.',
        },
        {
          heading: '3. CI Regression Gates, Cost-Latency Pareto Fronts & Vertex AI GenAI Evaluation Service',
          paragraphs: [
            'Turn evals into an automated CI gate: exit non-zero (`sys.exit(1)`) whenever `Recall@5`, `SchemaPassRate`, `Faithfulness`, or `InjectionBlockRate` drops below locked baseline thresholds minus statistical tolerance. Plot candidate configs (model size x quantization x reranker depth) along a **Pareto front** of Quality vs p95 Latency vs Cost per 1,000 queries—pick the cheapest/fastest model on the frontier that meets your SLO.',
            'On GCP, **Vertex AI GenAI Evaluation Service** (`vertexai.evaluation.EvalTask`) runs managed pointwise and pairwise metric suites (`groundedness`, `fluency`, `coherence`, `tool_call_quality`, plus custom rubrics) directly against your candidate outputs and persists comparison artifacts cleanly for release reviews.',
          ],
          bullets: [
            'Fast offline CI gate on every PR commit: deterministic Retrieval Eval + Pydantic Schema Eval + Injection Suite ($0 LLM cost).',
            'Release-branch / pre-merge gate: run debiased pairwise judge or Vertex AI GenAI Evaluation Service on a stratified golden subset.',
            'Compare Pareto curves before upgrading from 8B quantized/Flash models to expensive frontier tiers.',
          ],
          takeaway:
            'Run zero-cost deterministic retrieval and guardrail gates on every commit, and reserve debiased LLM/Vertex AI evals for pre-release quality gates.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-6-5-eval-ci-flow',
          title: 'Eval-Driven AI CI Gate & Pareto Pipeline',
          subtitle:
            'Trace how golden datasets decouple deterministic retrieval metrics from debiased generation judges before PR merge.',
          nodes: [
            {
              id: 'golden-ds',
              label: 'Versioned Golden JSONL',
              sublabel: 'Exact + Manglish + Inject',
              lane: 1,
              badge: 'SHA PINNED',
              accent: 'blue',
              detail:
                'Stratified evaluation dataset locked by content SHA in Git/GCS covering exact error codes, paraphrases, regional slang, and adversarial injections.',
            },
            {
              id: 'ret-eval',
              label: 'Retrieval Eval Harness',
              sublabel: 'Recall@5, MRR, NDCG@5',
              lane: 0,
              badge: '0-COST CI',
              accent: 'green',
              detail:
                'Runs 100% deterministically in milliseconds without LLM calls to isolate chunking, MRL normalization, BM25, or RRF regressions.',
            },
            {
              id: 'gen-runner',
              label: 'Schema & Guardrail Check',
              sublabel: 'Pydantic + Citations + PII',
              lane: 1,
              badge: 'DETERMINISTIC',
              accent: 'orange',
              detail:
                'Asserts strict JSON schema compliance, verifies cited chunk IDs exist in retrieved evidence, and tests prompt-injection refusal.',
            },
            {
              id: 'debiased-judge',
              label: 'Debiased Judge / Vertex',
              sublabel: 'A/B swap + grounded rubric',
              lane: 2,
              badge: 'FAITHFULNESS',
              gcpService: 'Vertex Eval',
              accent: 'purple',
              detail:
                'Executes order-swapped pairwise scoring or Vertex AI GenAI Evaluation Service groundedness metrics to prevent position and verbosity bias.',
            },
            {
              id: 'pareto-analyzer',
              label: 'Cost-Latency Pareto',
              sublabel: 'Quality vs p95 vs $/1k',
              lane: 2,
              badge: 'FINOPS',
              accent: 'yellow',
              detail:
                'Compares local/Flash vs frontier configurations so teams only adopt higher-cost models when quality gains justify latency and spend.',
            },
            {
              id: 'ci-gate',
              label: 'PR Merge Regression Gate',
              sublabel: 'PASS or exit(1) block',
              lane: 1,
              badge: 'CI GATE',
              accent: 'red',
              detail:
                'Fails CI automatically whenever any critical metric or safety slice regresses beyond allowed delta thresholds.',
            },
          ],
          edges: [
            { from: 'golden-ds', to: 'ret-eval', label: 'ground-truth IDs', animated: true },
            { from: 'golden-ds', to: 'gen-runner', label: 'eval prompts', animated: true },
            { from: 'ret-eval', to: 'ci-gate', label: 'Recall@k / MRR', animated: true },
            { from: 'gen-runner', to: 'debiased-judge', label: 'candidate outputs', animated: true },
            { from: 'debiased-judge', to: 'pareto-analyzer', label: 'faithfulness + $/1k', animated: true },
            { from: 'pareto-analyzer', to: 'ci-gate', label: 'enforce SLO floor', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Split Golden Dataset Into Retrieval & Generation Runs',
              activeNodeIds: ['golden-ds', 'ret-eval', 'gen-runner'],
              activeEdgeIndices: [0, 1],
              caption:
                'Every PR evaluates ground-truth retrieval IDs deterministically while capturing structured responses and citations from the generator.',
            },
            {
              title: 'Step 2: Deterministic Schema, Citation & Retrieval Checks',
              activeNodeIds: ['ret-eval', 'gen-runner', 'ci-gate'],
              activeEdgeIndices: [2],
              caption:
                'Zero-cost checks immediately catch Recall@5 drops, malformed JSON, ungrounded citation IDs, or failed prompt-injection refusals.',
            },
            {
              title: 'Step 3: Order-Swapped Judge & Vertex AI GenAI Eval',
              activeNodeIds: ['gen-runner', 'debiased-judge', 'pareto-analyzer'],
              activeEdgeIndices: [3, 4],
              caption:
                'Debiased order-swapped pairwise judging and Vertex Eval verify groundedness and map quality against p95 latency and token cost.',
            },
            {
              title: 'Step 4: Automated Regression Gate Enforces Quality Floor',
              activeNodeIds: ['pareto-analyzer', 'ci-gate'],
              activeEdgeIndices: [5],
              caption:
                'CI exits non-zero if any critical metric or rare-slice floor regresses, blocking bad prompts or broken retrievers from merging to main.',
            },
          ],
        },
        {
          kind: 'embedded-sim',
          id: 'vis-6-5-manglish-eval',
          simId: 'mlops-manglish',
          targetTrack: 'mlops',
          title: 'Manglish Tokenizer & Imbalanced Slice Eval Lab',
          subtitle:
            'Inspect how aggregate metrics hide rare-class collapse and why stratified Manglish slices belong in every AI eval suite.',
        },
      ],
      codeComparisons: [
        {
          title: 'Debiased Order-Swapped Judge + Deterministic Recall@k CI Gate',
          language: 'python',
          badLabel: 'Position-Biased Single-Order Judge Only',
          badCode: `def ci_eval_broken(cases, judge):
    wins = 0
    for c in cases:
        # Always puts candidate second -> position + verbosity bias!
        verdict = judge(f"Better? A:{c.baseline} B:{c.candidate}")
        wins += int(verdict.strip() == "B")
    return wins / len(cases) >= 0.55  # Ignores Recall@k & hallucinations!`,
          goodLabel: 'Decoupled Recall@k + Swapped Pairwise Gate',
          goodCode: `def recall_at_k(retrieved_ids: list[str], gold_ids: set[str], k: int = 5) -> float:
    if not gold_ids:
        return 1.0
    hits = len(set(retrieved_ids[:k]) & gold_ids)
    return hits / len(gold_ids)

def debiased_pair_verdict(judge_fn, query: str, base: str, cand: str) -> str:
    v1 = judge_fn(query, ans_a=base, ans_b=cand)   # expect "B" if cand wins
    v2 = judge_fn(query, ans_a=cand, ans_b=base)   # expect "A" if cand wins
    if v1 == "B" and v2 == "A":
        return "CANDIDATE_WIN"
    if v1 == "A" and v2 == "B":
        return "BASELINE_WIN"
    return "TIE_POSITION_INCONSISTENT"`,
          explanation:
            'Separating deterministic `recall_at_k` from order-swapped pairwise judgment guarantees position-inconsistent outputs degrade to `TIE_POSITION_INCONSISTENT` instead of falsely approving regressions.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Exact Retrieval Metrics: Recall@k, MRR, and NDCG@k',
          summary:
            'Three complementary lenses on retrieval quality before the generator sees a single token.',
          formula: 'MRR = (1/|Q|) * sum(1 / first_relevant_rank_q)  |  NDCG@k = DCG@k / IDCG@k',
          deepDive: [
            'Recall@k measures coverage: did the evidence enter the prompt at all?',
            'MRR rewards placing the key troubleshooting doc at #1 instead of #5 (reducing lost-in-the-middle risk).',
            'NDCG@k handles multi-document graded relevance (e.g., primary runbook = 3, related policy = 1) discounted logarithmically by `1 / log2(rank + 1)`.',
          ],
        },
        {
          title: 'Pareto Frontier Selection for Model Routing',
          summary:
            'Plot `Quality` (y-axis) vs `Cost per 1k queries` or `p95 latency` (x-axis).',
          deepDive: [
            'Any configuration strictly worse on both quality and cost/latency is Pareto-dominated and discarded immediately.',
            'Often Hybrid BM25+MRL + Cross-Encoder + 8B/Flash model dominates a naive dense RAG + frontier LLM on both accuracy AND 10x lower cost.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Vertex AI GenAI Evaluation Service', 'Cloud Storage (GCS)', 'Cloud Build / GitHub Actions'],
        pattern:
          'Store versioned golden JSONL benchmarks in Git/GCS; run deterministic Recall@k + Pydantic + injection checks on every commit, and invoke `vertexai.evaluation.EvalTask` pointwise/pairwise groundedness jobs on release candidates.',
        creditGuardrail:
          'Evaluating 500 prompts x 2 swapped judge calls on every push burns LLM tokens fast. Cache deterministic retrieval artifacts locally, keep the full Vertex GenAI Eval suite to 25-50 stratified prompts per release PR, and gate daily commits offline at $0.',
      },
      quiz: [
        {
          id: 'q-6-5-1',
          question:
            'Your RAG system answers 35% of queries poorly because the relevant chunk only ranks #8 while `top_k=5`. What should you inspect first?',
          options: [
            {
              id: 'a',
              label: 'Increase generator temperature to 1.2.',
              explanation: 'Higher temperature increases randomness without bringing chunk #8 into top-5.',
            },
            {
              id: 'b',
              label: 'Retrieval eval metrics (Recall@5, Recall@20, MRR)—improve hybrid BM25/dense RRF or add a cross-encoder reranker over top-20 -> top-5.',
              explanation:
                'Correct! Decoupled retrieval evals isolate that the evidence exists in top-20 and needs reranking/hybrid tuning before touching generator prompts.',
            },
            {
              id: 'c',
              label: 'Switch from Pydantic to regex parsing.',
              explanation: 'Output parsing does not alter retrieval rank #8.',
            },
            {
              id: 'd',
              label: 'Disable position swapping in the LLM judge.',
              explanation: 'Disabling bias protection worsens measurement accuracy.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-6-5-2',
          question:
            'How do you detect and eliminate position bias in an LLM-as-Judge pairwise comparison?',
          options: [
            {
              id: 'a',
              label: 'Always place the new model in Option A.',
              explanation: 'Fixed ordering still introduces systematic position bias.',
            },
            {
              id: 'b',
              label: 'Run each pair in both `(A, B)` and `(B, A)` orderings and treat flipped winners as inconsistent ties.',
              explanation:
                'Correct! Order swapping directly exposes position bias so only consistent wins count.',
            },
            {
              id: 'c',
              label: 'Ask the judge to pick whichever answer has more words.',
              explanation: 'That explicitly maximizes verbosity bias.',
            },
            {
              id: 'd',
              label: 'Let the candidate model judge its own answers.',
              explanation: 'Self-judging triggers strong self-preference bias.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-6-5-3',
          question:
            'What makes an eval CI gate both fast/free on daily commits and thorough before shipping?',
          options: [
            {
              id: 'a',
              label: 'Running 10,000 Vertex AI LLM-as-Judge calls on every single local file save.',
              explanation: 'Massive token burn and slow CI feedback.',
            },
            {
              id: 'b',
              label: 'Running deterministic Recall@k, Pydantic schema, citation, and injection checks offline on every commit, plus debiased/Vertex GenAI Eval on release PRs.',
              explanation:
                'Correct! Tiered gating catches retrieval/schema breaks immediately at $0 and verifies open-ended groundedness pre-release.',
            },
            {
              id: 'c',
              label: 'Training directly on the golden test set before evaluating it.',
              explanation: 'Training on the eval set invalidates benchmark integrity via contamination.',
            },
            {
              id: 'd',
              label: 'Checking overall accuracy on majority English queries only.',
              explanation: 'Aggregate English accuracy hides regressions on rare codes and Manglish slices.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-genai-05', 'fc-genai-14', 'fc-genai-15'],
      relatedDrillIds: ['genai-eval-judge-bias'],
      relatedLabTrack: 'mlops',
    },
  ],
};

export const CAPSTONE_6: CapstoneDefinition = {
  id: 'cap-06',
  actId: 'act-6',
  title: 'Offline Hybrid RAG + Structured Agent Guardrails + Golden Eval CI Gate',
  mode: 'solo',
  difficulty: 'advanced',
  estimatedHours: '6-9 hours',
  summary:
    'Build an offline-testable Hybrid RAG assistant combining BM25 + L2-normalized MRL dense embeddings + Reciprocal Rank Fusion, strict Pydantic structured output & indirect prompt-injection defense, and an automated Golden Eval CI Gate (Recall@k, MRR, schema/citation validity, debiased judge interface) with an optional Vertex AI / Cloud Run adapter.',
  gcpOptionalExtension:
    'Add an optional Vertex AI GenAI Evaluation Service (`EvalTask`) + Cloud Run (`min-instances=0`) adapter behind a clean feature flag so offline pytest passes 100% with zero network calls or $300 credit spend.',
  gitRequirements: [
    'Never commit straight to `main`; build cleanly on feature branches (`feat/hybrid-rag`, `feat/guardrails-eval`) with Conventional Commits.',
    'Keep `.gitignore` clean (no `.env`, model weights, `__pycache__`, or API keys committed).',
    'Merge cleanly into `main` (`--no-ff` or local PR merge) and create annotated tag `v0.6.0` on final submission.',
    'Run `python3 capstones/tools/git_audit.py /path/to/repo --json --require-tag --max-direct-main 0 > GIT_AUDIT.json`.',
  ],
  acceptanceCriteria: [
    'Hybrid Retriever combines BM25 lexical scoring with deterministic MRL-sliced + L2-normalized dense embeddings via RRF (`1/(k+rank)`) and verified unit-norm assertions.',
    'Structured Output layer enforces strict Pydantic schema validation, capped retries (`<=2`), verified `cited_chunk_ids`, and fails closed against indirect prompt injections inside retrieved chunks.',
    'Golden Eval Harness ships `>=20` stratified test cases (exact error codes, semantic paraphrases, Manglish code-switched queries, adversarial prompt-injection docs) computing Recall@5, MRR, NDCG@5, and injection refusal rate.',
    'CI Eval Gate exits non-zero (`exit 1`) when a deliberate regression is injected (proven by an automated negative test) and passes cleanly offline with zero paid API keys.',
  ],
  rubric: [
    {
      id: 'hybrid-retrieval-rrf',
      label: 'Hybrid BM25 + MRL L2-Normalized RRF Retrieval',
      maxScore: 20,
      description:
        'Accurate BM25 + MRL prefix truncation with mandatory L2 re-normalization, RRF (`1/(k+rank)`) fusion, and optional pgvector `halfvec`/MRL SQL schema.',
    },
    {
      id: 'structured-output-guardrails',
      label: 'Structured Outputs, Bounded Loop & Injection Guardrails',
      maxScore: 15,
      description:
        'Strict Pydantic schema validation, capped retries, grounded chunk citation checks, and fail-closed defense against indirect prompt injection.',
    },
    {
      id: 'golden-eval-ci-gate',
      label: 'Golden Eval Harness & Regression CI Gate',
      maxScore: 20,
      description:
        'Stratified >=20-case golden dataset reporting decoupled Recall@k/MRR/NDCG@k + debiased order-swapped judge protocol and automated exit(1) regression gate.',
    },
    {
      id: 'offline-tests-determinism',
      label: '100% Offline Test Suite & Determinism',
      maxScore: 20,
      description:
        'Comprehensive pytest suite proving MRL norm=1.0, RRF math, injection blocking, and CI gate failure on simulated regression without network/GPU requirements.',
    },
    {
      id: 'cloud-adapter-and-docs',
      label: 'Vertex AI / Cloud Run Adapter & README Documentation',
      maxScore: 10,
      description:
        'Clean optional adapter interface for Vertex AI GenAI Eval & Cloud Run scale-to-zero plus clear architecture/KV-cache budgeting notes in README.md.',
    },
    {
      id: 'git-workflow-hygiene',
      label: 'Git Workflow, Conventional Commits, Tagging & Secret Hygiene',
      maxScore: 15,
      description:
        'Passes `git_audit.py --require-tag --max-direct-main 0` with clean feature branches, Conventional Commits, annotated tag `v0.6.0`, and zero secret leaks.',
    },
  ],
  localSimCommand:
    'mkdir -p ~/beelzebub-capstones/cap-06 && cd ~/beelzebub-capstones/cap-06 && git init -b main && git switch -c feat/hybrid-rag-eval',
  githubModeSteps: [
    'Create a private GitHub repository (`cap-06-hybrid-rag-eval`) with branch protection enabled on `main` (require PR, block force push).',
    'Develop retrieval, guardrails, and eval CI gate across scoped feature branches (`feat/hybrid-rag`, `feat/eval-gate`) using Conventional Commits.',
    'Configure `.github/workflows/ci.yml` to run offline `pytest` + the eval CI regression gate on every pull request.',
    'Tag the validated release commit on `main` (`git tag -a v0.6.0 -m "capstone 6 submission"`), run `git_audit.py`, and grade with `GRADER_PROMPT.md`.',
  ],
  graderPrompt: `You are an adversarial, offline Solo Grader evaluating Beelzebub Capstone 6 (cap-06: Offline Hybrid RAG + Guardrails + Golden Eval CI Gate).

INSTRUCTIONS:
1. Inspect the repository files, pytest suite, eval harness, \`GIT_AUDIT.json\` (from \`python3 capstones/tools/git_audit.py <repo> --json --require-tag --max-direct-main 0\`), and test outputs.
2. Verify all 6 criteria in \`capstones/cap-06/GRADING_RUBRIC.json\` (total 100 pts, pass >= 80):
   - \`hybrid-retrieval-rrf\` (20): BM25 + MRL prefix truncation with explicit L2 re-normalization (\`||v||_2 == 1.0\`) + RRF \`1/(k+rank)\`.
   - \`structured-output-guardrails\` (15): Strict Pydantic schema, <=2 retry bound, citation subset verification, and indirect prompt-injection refusal.
   - \`golden-eval-ci-gate\` (20): >=20 stratified golden queries (exact codes, paraphrases, Manglish, injections), decoupled Recall@k/MRR/NDCG + debiased judge logic + exit(1) regression gate.
   - \`offline-tests-determinism\` (20): All unit/eval/negative-regression tests pass 100% offline.
   - \`cloud-adapter-and-docs\` (10): Clean optional Vertex AI GenAI Eval / Cloud Run adapter and KV-cache/RAG documentation.
   - \`git-workflow-hygiene\` (15): \`GIT_AUDIT.json\` shows \`audit_passed: true\`, \`hygiene.clean: true\`, \`direct_main_commits: 0\`, annotated tag present, high Conventional Commit rate.
3. Hard Fail (\`passed: false\`) if any secret/.env is committed, MRL slicing skips L2 normalization, or tests require live API keys.
4. Emit STRICT valid JSON matching \`CapstoneGradeRecord\` ONLY (no surrounding prose):
{
  "capstoneId": "cap-06",
  "mode": "solo",
  "graderAgent": "<your agent name>",
  "totalScore": 0,
  "maxScore": 100,
  "passed": false,
  "summary": "...",
  "rubricScores": [
    {"criterionId": "hybrid-retrieval-rrf", "label": "Hybrid BM25 + MRL L2-Normalized RRF Retrieval", "score": 0, "maxScore": 20, "passed": false, "notes": "..."},
    {"criterionId": "structured-output-guardrails", "label": "Structured Outputs, Bounded Loop & Injection Guardrails", "score": 0, "maxScore": 15, "passed": false, "notes": "..."},
    {"criterionId": "golden-eval-ci-gate", "label": "Golden Eval Harness & Regression CI Gate", "score": 0, "maxScore": 20, "passed": false, "notes": "..."},
    {"criterionId": "offline-tests-determinism", "label": "100% Offline Test Suite & Determinism", "score": 0, "maxScore": 20, "passed": false, "notes": "..."},
    {"criterionId": "cloud-adapter-and-docs", "label": "Vertex AI / Cloud Run Adapter & README Documentation", "score": 0, "maxScore": 10, "passed": false, "notes": "..."},
    {"criterionId": "git-workflow-hygiene", "label": "Git Workflow, Conventional Commits, Tagging & Secret Hygiene", "score": 0, "maxScore": 15, "passed": false, "notes": "..."}
  ],
  "gitHygieneNotes": ["..."],
  "revisionRequests": [],
  "gradedAt": 1763900000000
}`,
  specPath: 'capstones/cap-06/SPEC.md',
};
