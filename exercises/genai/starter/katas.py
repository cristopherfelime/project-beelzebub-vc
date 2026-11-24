from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from typing import Any, Generic, Literal, TypeVar

from pydantic import BaseModel

ModelT = TypeVar("ModelT", bound=BaseModel)


# 1. ch-6-1: KV-cache & GPU VRAM concurrency budgeting
MODEL_KV_PRESETS: dict[str, dict[str, int]] = {
    "llama-3-8b": {"layers": 32, "kv_heads": 8, "head_dim": 128},
    "qwen2.5-7b": {"layers": 28, "kv_heads": 4, "head_dim": 128},
}


@dataclass(frozen=True)
class KvBudgetResult:
    bytes_per_token: int
    kv_per_sequence_gib: float
    total_kv_gib: float
    total_vram_gib: float
    available_kv_gib: float
    max_concurrency: int
    fits_target_gpu: bool


def calc_kv_cache_and_vram_budget(
    *,
    layers: int,
    kv_heads: int,
    head_dim: int,
    seq_len: int,
    batch_size: int,
    kv_dtype_bytes: int = 2,
    weights_gib: float = 5.2,
    cuda_overhead_gib: float = 0.8,
    gpu_vram_gib: float = 8.0,
) -> KvBudgetResult:
    """Compute exact GQA KV-cache VRAM (`2 * L * n_kv * d_head * S * B * b_kv`) and max concurrency."""
    raise NotImplementedError("TODO: implement calc_kv_cache_and_vram_budget")


# 2. ch-6-1: TTFT, TPOT & Manglish BPE token fertility
@dataclass(frozen=True)
class InferenceLatencyEstimate:
    word_count: int
    token_count: int
    fertility: float
    ttft_ms: float
    tpot_ms: float
    total_latency_ms: float


def estimate_ttft_tpot_and_fertility(
    prompt_text: str,
    *,
    output_tokens: int,
    active_params_b: float,
    weight_bytes_per_param: float,
    kv_bytes_per_token: int,
    gpu_tflops: float,
    gpu_hbm_bw_gb_s: float,
    tokenizer_fn: Callable[[str], Sequence[str]] | None = None,
) -> InferenceLatencyEstimate:
    """Estimate subword fertility, compute-bound TTFT, and bandwidth-bound TPOT."""
    raise NotImplementedError("TODO: implement estimate_ttft_tpot_and_fertility")


# 3. ch-6-2: Group-wise symmetric INT8 quantization + dequantization
@dataclass(frozen=True)
class QuantizationResult:
    quantized: list[int]
    scales: list[float]
    dequantized: list[float]
    mse: float
    max_abs_error: float


def symmetric_int8_quantize_dequantize(
    weights: Sequence[float],
    group_size: int = 32,
) -> QuantizationResult:
    """Perform group-wise symmetric INT8 quantization (`[-127, 127]`) and dequantize with MSE."""
    raise NotImplementedError("TODO: implement symmetric_int8_quantize_dequantize")


# 4. ch-6-2: QLoRA trainable parameter & VRAM budgeting
@dataclass(frozen=True)
class QloraBudgetResult:
    trainable_lora_params: int
    trainable_ratio: float
    full_fp16_adam_gib: float
    base_nf4_gib: float
    adapter_and_grad_gib: float
    optimizer_state_gib: float
    activation_gib: float
    total_qlora_vram_gib: float
    fits_rtx4070_8gb: bool
    fits_l4_24gb: bool


def compute_qlora_memory_and_param_budget(
    *,
    total_base_params: int,
    hidden_dim: int,
    num_layers: int,
    lora_rank: int,
    num_target_modules: int = 7,
    mlp_projections: int = 0,
    intermediate_dim: int | None = None,
    seq_len: int = 2048,
    micro_batch_size: int = 1,
    use_double_quant: bool = True,
    paged_8bit_optimizer: bool = True,
    gradient_checkpointing: bool = True,
    cuda_overhead_gib: float = 0.8,
) -> QloraBudgetResult:
    """Compute LoRA parameter count and QLoRA VRAM vs full FP16 Adam.

    Supports uniform `num_target_modules` (`2 * r * d * modules * L`) or explicit
    `mlp_projections` + `intermediate_dim` (`r * (d_model + d_ffn)` per SwiGLU MLP projection).
    """
    raise NotImplementedError("TODO: implement compute_qlora_memory_and_param_budget")


# 5. ch-6-3: MRL slice + L2 renormalization + Hybrid BM25+Dense RRF Retriever
def truncate_and_renorm_mrl(vec: Sequence[float], target_dim: int) -> list[float]:
    """Truncate a Matryoshka vector to `target_dim` and L2-renormalize to unit length."""
    raise NotImplementedError("TODO: implement truncate_and_renorm_mrl")


class HybridRrfRetriever:
    """Offline hybrid Dense (MRL L2-normalized) + BM25 retriever fused via weighted RRF."""

    def __init__(
        self,
        target_dim: int,
        *,
        k: int = 60,
        dense_weight: float = 1.0,
        bm25_weight: float = 1.0,
        k1: float = 1.5,
        b: float = 0.75,
    ) -> None:
        raise NotImplementedError("TODO: implement HybridRrfRetriever.__init__")

    def add_document(
        self,
        doc_id: str,
        text: str,
        embedding: Sequence[float],
        *,
        tenant_id: str | None = None,
    ) -> None:
        """Store document text and MRL-truncated L2-normalized vector."""
        raise NotImplementedError("TODO: implement HybridRrfRetriever.add_document")

    def search(
        self,
        query_text: str,
        query_embedding: Sequence[float],
        *,
        top_k: int = 5,
        tenant_id: str | None = None,
    ) -> list[tuple[str, float]]:
        """Run weighted RRF over dense cosine similarity and BM25 lexical scores."""
        raise NotImplementedError("TODO: implement HybridRrfRetriever.search")


# 6. ch-6-3: pgvector HNSW memory & pre-filter vs post-filter ACL starvation
@dataclass(frozen=True)
class HnswAndAclReport:
    pgvector_hnsw_supported: bool
    max_supported_dims: int
    heap_gib: float
    hnsw_index_gib: float
    total_pgvector_gib: float
    returned_ids: list[str]
    starved: bool
    tenant_leak_count: int


def estimate_hnsw_memory_and_acl_filter(
    *,
    num_vectors: int,
    dim: int,
    storage_type: Literal["vector", "halfvec"],
    m: int = 16,
    ef_search: int = 10,
    top_k: int = 5,
    filter_mode: Literal["pre_filter", "post_filter"] = "pre_filter",
    target_tenant: str = "t1",
    candidates: Sequence[tuple[str, str, float]] = (),
) -> HnswAndAclReport:
    """Budget pgvector `vector` (<=2k) vs `halfvec` (<=4k) HNSW RAM and pre/post-filter ACL recall."""
    raise NotImplementedError("TODO: implement estimate_hnsw_memory_and_acl_filter")


# 7. ch-6-4: Bounded Pydantic v2 structured retry executor
class StructuredOutputError(RuntimeError):
    """Raised when structured output validation fails after all bounded retries."""


@dataclass(frozen=True)
class ExecutionTrace(Generic[ModelT]):
    value: ModelT
    attempts: int
    errors: list[str]


class StructuredRetryExecutor:
    """Validates LLM JSON strings against strict Pydantic v2 models with bounded error-feedback retries."""

    def __init__(self, max_retries: int = 2) -> None:
        raise NotImplementedError("TODO: implement StructuredRetryExecutor.__init__")

    def execute(
        self,
        schema: type[ModelT],
        generate_fn: Callable[[str, str | None], str],
        prompt: str,
        *,
        semantic_validator: Callable[[ModelT], None] | None = None,
    ) -> ExecutionTrace[ModelT]:
        """Run bounded generation + strict Pydantic validation, failing closed on exhaustion."""
        raise NotImplementedError("TODO: implement StructuredRetryExecutor.execute")


# 8. ch-6-4: Zero-trust MCP tool policy firewall
@dataclass(frozen=True)
class ToolSpec:
    name: str
    required_args: frozenset[str]
    allowed_args: frozenset[str]
    mutating: bool = False
    arg_caps: dict[str, float] = field(default_factory=dict)


@dataclass(frozen=True)
class ToolDecision:
    allowed: bool
    reason: str
    result: Any = None
    replayed: bool = False


class McpToolPolicyFirewall:
    """Enforces allowlists, server-side tenant scope, numeric caps, confirmation, and idempotency."""

    def __init__(
        self,
        specs: Sequence[ToolSpec],
        handlers: dict[str, Callable[[str, dict[str, Any]], Any]] | None = None,
    ) -> None:
        raise NotImplementedError("TODO: implement McpToolPolicyFirewall.__init__")

    def invoke(
        self,
        *,
        auth_tenant_id: str,
        tool_name: str,
        args: dict[str, Any],
        user_confirmed: bool = False,
        idempotency_key: str | None = None,
    ) -> ToolDecision:
        """Validate and execute or deny a tool invocation deterministically."""
        raise NotImplementedError("TODO: implement McpToolPolicyFirewall.invoke")


# 9. ch-6-5: Retrieval evaluation metrics (Recall@k, MRR, NDCG@k)
@dataclass(frozen=True)
class RetrievalMetrics:
    recall_at_k: float | None
    mrr: float | None
    ndcg_at_k: float | None
    excluded_unanswerable: bool


@dataclass(frozen=True)
class AggregateRetrievalMetrics:
    answerable_count: int
    excluded_count: int
    mean_recall_at_k: float
    mean_mrr: float
    mean_ndcg_at_k: float


def compute_retrieval_metrics(
    gold_ids: set[str] | frozenset[str],
    ranked_ids: Sequence[str],
    k: int = 5,
) -> RetrievalMetrics:
    """Compute Recall@k, MRR, and NDCG@k; return None metrics when `gold_ids` is empty."""
    raise NotImplementedError("TODO: implement compute_retrieval_metrics")


def aggregate_retrieval_metrics(
    rows: Sequence[tuple[set[str], Sequence[str]]],
    k: int = 5,
) -> AggregateRetrievalMetrics:
    """Average retrieval metrics strictly over answerable queries (non-empty `gold_ids`)."""
    raise NotImplementedError("TODO: implement aggregate_retrieval_metrics")


# 10. ch-6-5: Debiased order-swapped pairwise judge & per-slice CI regression gate
@dataclass(frozen=True)
class CiGateReport:
    passed: bool
    failed_slices: list[str]
    deltas: dict[str, float]


def debiased_pairwise_judge(
    judge_fn: Callable[[str, str, str], Literal["A", "B", "TIE"]],
    query: str,
    candidate_a: str,
    candidate_b: str,
) -> Literal["A_WIN", "B_WIN", "TIE", "TIE_POSITION_INCONSISTENT"]:
    """Invoke pairwise judge in both (A, B) and (B, A) orderings to cancel position bias."""
    raise NotImplementedError("TODO: implement debiased_pairwise_judge")


def evaluate_ci_gate(
    baseline_slices: dict[str, float],
    candidate_slices: dict[str, float],
    *,
    max_regression: float = 0.02,
    required_floors: dict[str, float] | None = None,
) -> CiGateReport:
    """Fail CI if any evaluation slice (e.g. `regional_terms` or `prompt_injection`) regresses."""
    raise NotImplementedError("TODO: implement evaluate_ci_gate")


# 11. ch-6-6: Structure-aware markdown chunker
@dataclass(frozen=True)
class MarkdownChunk:
    heading_path: str
    content: str
    block_type: Literal["prose", "table", "code"]
    token_count: int


def structure_aware_markdown_chunker(
    doc: str,
    *,
    max_tokens: int = 120,
    overlap: int = 20,
) -> list[MarkdownChunk]:
    """Chunk Markdown preserving heading context while keeping tables and fenced code blocks intact."""
    raise NotImplementedError("TODO: implement structure_aware_markdown_chunker")


# 12. ch-6-6: Checkpointable durable agent runner & OWASP LLM guards
@dataclass(frozen=True)
class AgentStep:
    step_id: str
    fn: Callable[[dict[str, Any], str], dict[str, Any]]


@dataclass(frozen=True)
class AgentRunResult:
    thread_id: str
    completed_steps: list[str]
    skipped_steps: list[str]
    final_state: dict[str, Any]


class CheckpointableAgentRunner:
    """Durable step runner resuming cleanly from persistent checkpoints with step idempotency keys."""

    def __init__(self, checkpoint_store: dict[str, dict[str, Any]] | None = None) -> None:
        raise NotImplementedError("TODO: implement CheckpointableAgentRunner.__init__")

    def run(
        self,
        thread_id: str,
        steps: Sequence[AgentStep],
        initial_state: dict[str, Any] | None = None,
    ) -> AgentRunResult:
        """Execute pending steps in order, checkpointing after each step for crash-safe resume."""
        raise NotImplementedError("TODO: implement CheckpointableAgentRunner.run")


@dataclass(frozen=True)
class OwaspGuardResult:
    blocked: bool
    findings: list[str]
    sanitized_output: str
    blocked_tools: list[str]


def owasp_llm_input_output_guard(
    *,
    retrieved_context: str,
    model_output: str,
    requested_tools: Sequence[str] = (),
    allowed_tools: Sequence[str] = (),
) -> OwaspGuardResult:
    """Enforce OWASP LLM01 indirect injection, LLM02 PII/secret redaction, and LLM06 agency bounds."""
    raise NotImplementedError("TODO: implement owasp_llm_input_output_guard")
