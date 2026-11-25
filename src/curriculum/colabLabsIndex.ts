export type ColabLabId = 'colab-01' | 'colab-02' | 'colab-03' | 'colab-04' | 'colab-05';

export type ColabMlOpsTabKey =
  | 'vram'
  | 'rag'
  | 'eval-pit'
  | 'ab-cuped'
  | 'drift-slo'
  | 'rag-eval';

export interface ColabLabSpec {
  id: ColabLabId;
  title: string;
  notebookPath: string;
  recommendedGpu: string;
  estimatedCuRange: string;
  gpuBadge: string;
  mappedChapterIds: string[];
  mappedCapstoneIds: string[];
  mlopsTabs: ColabMlOpsTabKey[];
  why: string;
  guardrail: string;
  quickLaunchSnippet: string;
}

export const COLAB_LABS: ColabLabSpec[] = [
  {
    id: 'colab-01',
    title: 'GPU GBDT Benchmark, Optuna, Calibration, TreeSHAP & ONNX Parity',
    notebookPath: 'colab-labs/colab-01-gbdt-shap-onnx/lab.ipynb',
    recommendedGpu: 'L4 (22.5 GB VRAM)',
    estimatedCuRange: '~0.5-1.0 CU',
    gpuBadge: 'Colab L4 | ~0.5-1.0 CU of 200/mo',
    mappedChapterIds: ['ch-4-2', 'ch-4-3', 'ch-4-5', 'ch-4-6'],
    mappedCapstoneIds: ['cap-04'],
    mlopsTabs: ['eval-pit', 'ab-cuped', 'drift-slo'],
    why: 'Run GPU-accelerated XGBoost, LightGBM, and CatBoost sweeps with Optuna, evaluate imbalanced calibration and cost-weighted thresholds, compute TreeSHAP explanations, log MLflow lineage, and assert ONNX zipmap=False parity.',
    guardrail:
      'Keep Optuna trial budgets small (~0.5-1.0 CU total), leave AUTO_UNASSIGN = True (runtime.unassign()) enabled, and disconnect/delete the runtime in the VS Code Google Colab extension sidebar when finished.',
    quickLaunchSnippet: [
      '# 1. Local WSL2 notebook path in this repository:',
      'colab-labs/colab-01-gbdt-shap-onnx/lab.ipynb',
      '',
      '# 2. Launch in Google Colab web UI or the VS Code Google Colab extension:',
      '#    - Open colab-labs/colab-01-gbdt-shap-onnx/lab.ipynb',
      '#    - Select GPU runtime: L4 (22.5 GB VRAM)',
      '#    - Run cells top-to-bottom to inspect GBDT, TreeSHAP, calibration & ONNX parity',
      '',
      '# 3. Protect your 200 CU/mo 90-day FIFO pool on teardown:',
      '#    - Leave AUTO_UNASSIGN = True so the final cell runs runtime.unassign()',
      '#    - Also disconnect and delete the runtime in the VS Code Google Colab extension sidebar',
    ].join('\n'),
  },
  {
    id: 'colab-02',
    title: 'PyTorch DataLoader Workers, Native BF16 Autocast & Inference Profiler',
    notebookPath: 'colab-labs/colab-02-pytorch-amp-profiler/lab.ipynb',
    recommendedGpu: 'L4 (22.5 GB VRAM)',
    estimatedCuRange: '~0.5-1.5 CU',
    gpuBadge: 'Colab L4 | ~0.5-1.5 CU of 200/mo',
    mappedChapterIds: ['ch-4-7'],
    mappedCapstoneIds: ['cap-04'],
    mlopsTabs: [],
    why: 'Profile DataLoader num_workers and pin_memory saturation, benchmark native L4 torch.amp.autocast("cuda", dtype=torch.bfloat16) without GradScaler, and verify deterministic .eval() + torch.inference_mode() throughput.',
    guardrail:
      'Keep profiler trace windows bounded (~0.5-1.5 CU), leave AUTO_UNASSIGN = True (runtime.unassign()) enabled, and disconnect/delete the runtime in the VS Code Google Colab extension sidebar right after exporting metrics.',
    quickLaunchSnippet: [
      '# 1. Local WSL2 notebook path in this repository:',
      'colab-labs/colab-02-pytorch-amp-profiler/lab.ipynb',
      '',
      '# 2. Launch in Google Colab web UI or the VS Code Google Colab extension:',
      '#    - Open colab-labs/colab-02-pytorch-amp-profiler/lab.ipynb',
      '#    - Select GPU runtime: L4 (22.5 GB VRAM)',
      '#    - Compare DataLoader worker counts, native BF16 autocast, and .eval() profiler traces',
      '',
      '# 3. Protect your 200 CU/mo 90-day FIFO pool on teardown:',
      '#    - Leave AUTO_UNASSIGN = True so the final cell runs runtime.unassign()',
      '#    - Also disconnect and delete the runtime in the VS Code Google Colab extension sidebar',
    ].join('\n'),
  },
  {
    id: 'colab-03',
    title: 'vLLM PagedAttention L4 Throughput, TTFT/TPOT & KV Occupancy',
    notebookPath: 'colab-labs/colab-03-vllm-kvcache-bench/lab.ipynb',
    recommendedGpu: 'L4 (22.5 GB VRAM)',
    estimatedCuRange: '~1.0-2.0 CUs',
    gpuBadge: 'Colab L4 | ~1.0-2.0 CUs of 200/mo',
    mappedChapterIds: ['ch-5-2', 'ch-6-1'],
    mappedCapstoneIds: ['cap-05', 'cap-07'],
    mlopsTabs: ['vram'],
    why: 'Benchmark vLLM PagedAttention serving on L4 (22.5 GB VRAM), separate prefill TTFT from decode TPOT alongside live KV-cache occupancy, and verify Little\'s Law queue latency cliffs near rho >= 0.8.',
    guardrail:
      'Cap concurrency sweep duration (~1.0-2.0 CUs), keep AUTO_UNASSIGN = True (runtime.unassign()) enabled, and disconnect/delete the runtime in the VS Code Google Colab extension sidebar immediately after benchmarking.',
    quickLaunchSnippet: [
      '# 1. Local WSL2 notebook path in this repository:',
      'colab-labs/colab-03-vllm-kvcache-bench/lab.ipynb',
      '',
      '# 2. Launch in Google Colab web UI or the VS Code Google Colab extension:',
      '#    - Open colab-labs/colab-03-vllm-kvcache-bench/lab.ipynb',
      '#    - Select GPU runtime: L4 (22.5 GB VRAM)',
      '#    - Measure vLLM PagedAttention TTFT/TPOT, KV occupancy & Little\'s Law queueing',
      '',
      '# 3. Protect your 200 CU/mo 90-day FIFO pool on teardown:',
      '#    - Leave AUTO_UNASSIGN = True so the final cell runs runtime.unassign()',
      '#    - Also disconnect and delete the runtime in the VS Code Google Colab extension sidebar',
    ].join('\n'),
  },
  {
    id: 'colab-04',
    title: 'NF4 QLoRA SFT -> Mini-DPO Alignment & Live Peak VRAM Audit',
    notebookPath: 'colab-labs/colab-04-qlora-sft-dpo-budget/lab.ipynb',
    recommendedGpu: 'L4 (22.5 GB) or A100 (40/80 GB)',
    estimatedCuRange: '~2-6 CUs',
    gpuBadge: 'Colab L4 / A100 | ~2-6 CUs of 200/mo',
    mappedChapterIds: ['ch-6-2', 'ch-6-6'],
    mappedCapstoneIds: ['cap-06'],
    mlopsTabs: ['vram'],
    why: 'Run bounded 4-bit NF4 QLoRA SFT followed by a tiny DPO alignment pass with use_reentrant=False and paged_adamw_8bit, then audit torch.cuda.max_memory_allocated() against Beelzebub\'s calculateVramBudget model.',
    guardrail:
      'Prefer L4 (22.5 GB) before escalating to A100 (40/80 GB burns ~3-5x more CU/hr), keep step limits short (~2-6 CUs), leave AUTO_UNASSIGN = True (runtime.unassign()) enabled, and disconnect/delete the runtime in the VS Code Google Colab extension sidebar.',
    quickLaunchSnippet: [
      '# 1. Local WSL2 notebook path in this repository:',
      'colab-labs/colab-04-qlora-sft-dpo-budget/lab.ipynb',
      '',
      '# 2. Launch in Google Colab web UI or the VS Code Google Colab extension:',
      '#    - Open colab-labs/colab-04-qlora-sft-dpo-budget/lab.ipynb',
      '#    - Select GPU runtime: L4 (22.5 GB) or A100 (40/80 GB)',
      '#    - Execute NF4 QLoRA SFT -> mini-DPO and compare max_memory_allocated() vs VRAM budget',
      '',
      '# 3. Protect your 200 CU/mo 90-day FIFO pool on teardown:',
      '#    - Leave AUTO_UNASSIGN = True so the final cell runs runtime.unassign()',
      '#    - Also disconnect and delete the runtime in the VS Code Google Colab extension sidebar',
    ].join('\n'),
  },
  {
    id: 'colab-05',
    title: 'Docling Layout Parsing, MRL Hybrid RAG, Reranker & Debiased Judge',
    notebookPath: 'colab-labs/colab-05-hybrid-rag-rerank-docling/lab.ipynb',
    recommendedGpu: 'L4 (22.5 GB VRAM)',
    estimatedCuRange: '~1.0-2.0 CUs',
    gpuBadge: 'Colab L4 | ~1.0-2.0 CUs of 200/mo',
    mappedChapterIds: ['ch-6-3', 'ch-6-5', 'ch-6-6'],
    mappedCapstoneIds: ['cap-06', 'cap-07'],
    mlopsTabs: ['rag', 'eval-pit', 'rag-eval'],
    why: 'Parse structured tables with docling on GPU, fuse BM25 + L2 re-normalized MRL embeddings via Reciprocal Rank Fusion and bge-reranker-v2-m3, and validate position-swap debiased pairwise judge scoring.',
    guardrail:
      'Keep evaluation batch sizes tight (~1.0-2.0 CUs), leave AUTO_UNASSIGN = True (runtime.unassign()) enabled, and disconnect/delete the runtime in the VS Code Google Colab extension sidebar when finished.',
    quickLaunchSnippet: [
      '# 1. Local WSL2 notebook path in this repository:',
      'colab-labs/colab-05-hybrid-rag-rerank-docling/lab.ipynb',
      '',
      '# 2. Launch in Google Colab web UI or the VS Code Google Colab extension:',
      '#    - Open colab-labs/colab-05-hybrid-rag-rerank-docling/lab.ipynb',
      '#    - Select GPU runtime: L4 (22.5 GB VRAM)',
      '#    - Run docling parsing, BM25 + MRL RRF + bge-reranker-v2-m3 & debiased judge checks',
      '',
      '# 3. Protect your 200 CU/mo 90-day FIFO pool on teardown:',
      '#    - Leave AUTO_UNASSIGN = True so the final cell runs runtime.unassign()',
      '#    - Also disconnect and delete the runtime in the VS Code Google Colab extension sidebar',
    ].join('\n'),
  },
];

const MLOPS_TAB_LAB_ORDER: Record<ColabMlOpsTabKey, ColabLabId[]> = {
  vram: ['colab-04', 'colab-03'],
  rag: ['colab-05'],
  'eval-pit': ['colab-05', 'colab-01'],
  'ab-cuped': ['colab-01'],
  'drift-slo': ['colab-01'],
  'rag-eval': ['colab-05'],
};

export function getColabLabById(id: ColabLabId): ColabLabSpec | undefined {
  return COLAB_LABS.find((lab) => lab.id === id);
}

export function getColabLabsForChapter(chapterId: string): ColabLabSpec[] {
  return COLAB_LABS.filter((lab) => lab.mappedChapterIds.includes(chapterId));
}

export function getColabLabsForCapstone(capstoneId: string): ColabLabSpec[] {
  return COLAB_LABS.filter((lab) => lab.mappedCapstoneIds.includes(capstoneId));
}

export function getColabLabsForMlOpsTab(tab: ColabMlOpsTabKey): ColabLabSpec[] {
  const orderedIds = MLOPS_TAB_LAB_ORDER[tab];
  const matched: ColabLabSpec[] = [];
  for (const id of orderedIds) {
    const found = getColabLabById(id);
    if (found && found.mlopsTabs.includes(tab)) {
      matched.push(found);
    }
  }
  return matched;
}
