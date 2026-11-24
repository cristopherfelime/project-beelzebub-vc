from __future__ import annotations

from collections import Counter
from collections.abc import Callable, Sequence
import copy
from dataclasses import dataclass, field
import hashlib
import json
import math
import re
from typing import Any, Generic, Literal, TypeVar

from pydantic import BaseModel, ValidationError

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
    if layers <= 0 or kv_heads <= 0 or head_dim <= 0 or seq_len <= 0 or batch_size <= 0:
        raise ValueError("layers, kv_heads, head_dim, seq_len, and batch_size must be positive")
    if kv_dtype_bytes not in (1, 2):
        raise ValueError("kv_dtype_bytes must be 1 (FP8/INT8) or 2 (FP16/BF16)")
    if weights_gib < 0 or cuda_overhead_gib < 0 or gpu_vram_gib <= 0:
        raise ValueError("VRAM parameters must be valid non-negative numbers with gpu_vram_gib > 0")

    bytes_per_token = 2 * layers * kv_heads * head_dim * kv_dtype_bytes
    gib = float(1024 ** 3)
    kv_per_sequence_gib = (bytes_per_token * seq_len) / gib
    total_kv_gib = kv_per_sequence_gib * batch_size
    total_vram_gib = weights_gib + total_kv_gib + cuda_overhead_gib
    available_kv_gib = max(0.0, gpu_vram_gib - weights_gib - cuda_overhead_gib)
    max_concurrency = int((available_kv_gib + 1e-12) // kv_per_sequence_gib)
    fits_target_gpu = total_vram_gib <= gpu_vram_gib + 1e-12

    return KvBudgetResult(
        bytes_per_token=bytes_per_token,
        kv_per_sequence_gib=kv_per_sequence_gib,
        total_kv_gib=total_kv_gib,
        total_vram_gib=total_vram_gib,
        available_kv_gib=available_kv_gib,
        max_concurrency=max_concurrency,
        fits_target_gpu=fits_target_gpu,
    )


# 2. ch-6-1: TTFT, TPOT & Manglish BPE token fertility
_COMMON_ENGLISH_ROOTS = {
    "the", "and", "for", "with", "your", "account", "payment", "failed", "please",
    "check", "status", "order", "refund", "retry", "later", "bank", "transfer",
    "card", "timeout", "error", "support", "help", "login", "issue", "balance",
    "today", "my", "is", "not", "working", "still", "pending", "after", "ten",
    "minutes", "how", "can", "i", "fix", "this", "request", "in", "to", "on", "a",
}

_MANGLISH_CODE_SWITCH_ROOTS = {
    "xleh", "takde", "tak", "sangkut", "akaun", "boleh", "kenapa", "duitnow",
    "bayar", "tolong", "semak", "masih", "gagal", "dah", "lagi", "leh", "bro",
    "boss", "macam", "mana", "ni", "lah", "je", "pun", "nak", "tadi", "masuk",
    "keluar", "tac", "fpx",
}


def _offline_bpe_tokenize(text: str) -> list[str]:
    """Deterministic offline BPE-style tokenizer modeling English vs Manglish/code fertility."""
    tokens: list[str] = []
    for raw_word in text.strip().split():
        parts = re.findall(r"[A-Za-z0-9]+|[^A-Za-z0-9\s]", raw_word)
        for part in parts:
            if not part.isalnum():
                tokens.append(part)
                continue
            low = part.lower()
            if not part.isascii():
                # Non-ASCII characters split into short byte-level pieces.
                for idx in range(0, len(part), 1):
                    tokens.append(part[idx : idx + 1])
                continue
            if any(ch.isdigit() for ch in part) and any(ch.isalpha() for ch in part):
                for sub in re.findall(r"[A-Za-z]+|\d{1,3}", part):
                    tokens.append(sub)
                continue
            if part.isdigit():
                for idx in range(0, len(part), 3):
                    tokens.append(part[idx : idx + 3])
                continue
            if low in _MANGLISH_CODE_SWITCH_ROOTS:
                for idx in range(0, len(part), 2):
                    tokens.append(part[idx : idx + 2])
                continue
            if low in _COMMON_ENGLISH_ROOTS or (part.isalpha() and len(part) <= 7):
                tokens.append(part)
            else:
                for idx in range(0, len(part), 5):
                    tokens.append(part[idx : idx + 5])
    return tokens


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
    if output_tokens <= 0 or active_params_b <= 0 or weight_bytes_per_param <= 0:
        raise ValueError("output_tokens, active_params_b, and weight_bytes_per_param must be > 0")
    if kv_bytes_per_token < 0 or gpu_tflops <= 0 or gpu_hbm_bw_gb_s <= 0:
        raise ValueError("kv_bytes_per_token >= 0 and hardware rates must be > 0")

    words = prompt_text.strip().split()
    word_count = len(words)
    tokens = list(tokenizer_fn(prompt_text)) if tokenizer_fn is not None else _offline_bpe_tokenize(prompt_text)
    token_count = len(tokens)
    fertility = (token_count / word_count) if word_count > 0 else 0.0

    # Prefill produces token 1 (TTFT); remaining max(0, output_tokens - 1) decode steps pay TPOT.
    ttft_ms = ((2.0 * active_params_b * 1e9 * token_count) / (gpu_tflops * 1e12)) * 1000.0
    # Autoregressive decode streams model weights + growing KV cache from HBM per generated token.
    avg_kv_tokens = token_count + (output_tokens / 2.0)
    bytes_read_per_step = (active_params_b * 1e9 * weight_bytes_per_param) + (kv_bytes_per_token * avg_kv_tokens)
    tpot_ms = (bytes_read_per_step / (gpu_hbm_bw_gb_s * 1e9)) * 1000.0
    decode_steps = max(0, output_tokens - 1)
    total_latency_ms = ttft_ms + (tpot_ms * decode_steps)

    return InferenceLatencyEstimate(
        word_count=word_count,
        token_count=token_count,
        fertility=fertility,
        ttft_ms=ttft_ms,
        tpot_ms=tpot_ms,
        total_latency_ms=total_latency_ms,
    )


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
    if not weights:
        raise ValueError("weights must be non-empty")
    if group_size <= 0:
        raise ValueError("group_size must be positive")

    quantized: list[int] = []
    scales: list[float] = []
    dequantized: list[float] = []

    for start in range(0, len(weights), group_size):
        group = weights[start : start + group_size]
        max_abs = max(abs(float(w)) for w in group)
        scale = (max_abs / 127.0) if max_abs > 0.0 else 1.0
        scales.append(scale)
        for raw in group:
            w = float(raw)
            q = int(round(w / scale)) if max_abs > 0.0 else 0
            q = max(-127, min(127, q))
            dq = float(q) * scale
            quantized.append(q)
            dequantized.append(dq)

    sq_errors = [(float(w) - dq) ** 2 for w, dq in zip(weights, dequantized)]
    abs_errors = [abs(float(w) - dq) for w, dq in zip(weights, dequantized)]
    mse = sum(sq_errors) / len(sq_errors)
    max_abs_error = max(abs_errors)

    return QuantizationResult(
        quantized=quantized,
        scales=scales,
        dequantized=dequantized,
        mse=mse,
        max_abs_error=max_abs_error,
    )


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

    When `mlp_projections == 0` (default), `num_target_modules` (e.g. 7 for Q/K/V/O + gate/up/down)
    uses the uniform `hidden_dim x hidden_dim` projection estimate `2 * r * d * modules * L`.
    When `mlp_projections > 0`, `num_target_modules` covers square attention projections and
    `mlp_projections` adds exact rectangular SwiGLU MLP projections `r * (d_model + d_ffn)` per layer.
    """
    if (
        total_base_params <= 0
        or hidden_dim <= 0
        or num_layers <= 0
        or lora_rank <= 0
        or num_target_modules <= 0
        or mlp_projections < 0
    ):
        raise ValueError("Model and LoRA dimensions must be positive (mlp_projections >= 0)")
    if seq_len <= 0 or micro_batch_size <= 0 or cuda_overhead_gib < 0:
        raise ValueError("seq_len and micro_batch_size must be > 0, cuda_overhead_gib >= 0")

    gib = float(1024 ** 3)
    attn_params = 2 * lora_rank * hidden_dim * num_target_modules * num_layers
    if mlp_projections > 0:
        ffn_dim = intermediate_dim if intermediate_dim is not None else hidden_dim
        if ffn_dim <= 0:
            raise ValueError("intermediate_dim must be positive")
        mlp_params = lora_rank * (hidden_dim + ffn_dim) * mlp_projections * num_layers
    else:
        mlp_params = 0
    trainable_lora_params = attn_params + mlp_params
    trainable_ratio = trainable_lora_params / float(total_base_params)
    full_fp16_adam_gib = (16.0 * total_base_params) / gib
    base_nf4_gib = (total_base_params * (0.52 if use_double_quant else 0.56)) / gib
    adapter_and_grad_gib = (trainable_lora_params * 4.0) / gib
    optimizer_state_gib = (trainable_lora_params * (2.0 if paged_8bit_optimizer else 12.0)) / gib
    layer_factor = math.sqrt(num_layers) if gradient_checkpointing else float(num_layers)
    activation_gib = (micro_batch_size * seq_len * hidden_dim * 2.0 * 10.0 * layer_factor) / gib
    total_qlora_vram_gib = (
        base_nf4_gib + adapter_and_grad_gib + optimizer_state_gib + activation_gib + cuda_overhead_gib
    )

    return QloraBudgetResult(
        trainable_lora_params=trainable_lora_params,
        trainable_ratio=trainable_ratio,
        full_fp16_adam_gib=full_fp16_adam_gib,
        base_nf4_gib=base_nf4_gib,
        adapter_and_grad_gib=adapter_and_grad_gib,
        optimizer_state_gib=optimizer_state_gib,
        activation_gib=activation_gib,
        total_qlora_vram_gib=total_qlora_vram_gib,
        fits_rtx4070_8gb=total_qlora_vram_gib <= 8.0 + 1e-12,
        fits_l4_24gb=total_qlora_vram_gib <= 24.0 + 1e-12,
    )


# 5. ch-6-3: MRL slice + L2 renormalization + Hybrid BM25+Dense RRF Retriever
def truncate_and_renorm_mrl(vec: Sequence[float], target_dim: int) -> list[float]:
    """Truncate a Matryoshka vector to `target_dim` and L2-renormalize to unit length."""
    if target_dim <= 0 or target_dim > len(vec):
        raise ValueError(f"target_dim must be in [1, {len(vec)}], got {target_dim}")
    sliced = [float(x) for x in vec[:target_dim]]
    norm = math.sqrt(sum(x * x for x in sliced))
    if norm <= 0.0:
        raise ValueError("Zero-norm vector slice cannot be L2-normalized")
    return [x / norm for x in sliced]


def _tokenize_lexical(text: str) -> list[str]:
    """Preserve exact alphanumeric codes like `fpx-504` as whole tokens alongside word tokens."""
    return re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*", text.lower())


@dataclass(frozen=True)
class _IndexedDoc:
    doc_id: str
    text: str
    vector: list[float]
    tenant_id: str | None
    tokens: list[str]
    tf: Counter[str]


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
        if target_dim <= 0 or k <= 0:
            raise ValueError("target_dim and k must be positive")
        if dense_weight < 0 or bm25_weight < 0:
            raise ValueError("weights must be non-negative")
        self.target_dim = target_dim
        self.k = k
        self.dense_weight = dense_weight
        self.bm25_weight = bm25_weight
        self.k1 = k1
        self.b = b
        self._docs: dict[str, _IndexedDoc] = {}

    def add_document(
        self,
        doc_id: str,
        text: str,
        embedding: Sequence[float],
        *,
        tenant_id: str | None = None,
    ) -> None:
        """Store document text and MRL-truncated L2-normalized vector."""
        if not doc_id.strip():
            raise ValueError("doc_id must be non-empty")
        unit_vec = truncate_and_renorm_mrl(embedding, self.target_dim)
        tokens = _tokenize_lexical(text)
        self._docs[doc_id] = _IndexedDoc(
            doc_id=doc_id,
            text=text,
            vector=unit_vec,
            tenant_id=tenant_id,
            tokens=tokens,
            tf=Counter(tokens),
        )

    def search(
        self,
        query_text: str,
        query_embedding: Sequence[float],
        *,
        top_k: int = 5,
        tenant_id: str | None = None,
    ) -> list[tuple[str, float]]:
        """Run weighted RRF over dense cosine similarity and BM25 lexical scores."""
        if top_k <= 0:
            raise ValueError("top_k must be positive")
        q_unit = truncate_and_renorm_mrl(query_embedding, self.target_dim)
        pool = [
            doc
            for doc in self._docs.values()
            if tenant_id is None or doc.tenant_id == tenant_id
        ]
        if not pool:
            return []

        # Dense ranking (unit L2 vectors -> dot product == cosine similarity)
        dense_scored = sorted(
            (
                (sum(a * b for a, b in zip(q_unit, doc.vector)), doc.doc_id)
                for doc in pool
            ),
            key=lambda item: (-item[0], item[1]),
        )

        # BM25 lexical ranking over the accessible pool
        q_tokens = _tokenize_lexical(query_text)
        n_docs = len(pool)
        avg_dl = sum(len(doc.tokens) for doc in pool) / n_docs if n_docs > 0 else 1.0
        avg_dl = max(avg_dl, 1.0)
        df_map: Counter[str] = Counter()
        for doc in pool:
            for term in set(doc.tokens):
                df_map[term] += 1

        bm25_raw: list[tuple[float, str]] = []
        for doc in pool:
            dl = len(doc.tokens)
            score = 0.0
            for term in q_tokens:
                tf = doc.tf.get(term, 0)
                if tf == 0:
                    continue
                df = df_map.get(term, 0)
                idf = math.log(1.0 + (n_docs - df + 0.5) / (df + 0.5))
                denom = tf + self.k1 * (1.0 - self.b + self.b * (dl / avg_dl))
                score += idf * ((tf * (self.k1 + 1.0)) / denom)
            if score > 0.0:
                bm25_raw.append((score, doc.doc_id))
        bm25_scored = sorted(bm25_raw, key=lambda item: (-item[0], item[1]))

        rrf_scores: dict[str, float] = {}
        for rank, (_, doc_id) in enumerate(dense_scored, start=1):
            rrf_scores[doc_id] = rrf_scores.get(doc_id, 0.0) + self.dense_weight / (self.k + rank)
        for rank, (_, doc_id) in enumerate(bm25_scored, start=1):
            rrf_scores[doc_id] = rrf_scores.get(doc_id, 0.0) + self.bm25_weight / (self.k + rank)

        ordered = sorted(rrf_scores.items(), key=lambda kv: (-kv[1], kv[0]))
        return ordered[:top_k]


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
    if num_vectors <= 0 or dim <= 0 or m <= 0 or ef_search <= 0 or top_k <= 0:
        raise ValueError("num_vectors, dim, m, ef_search, and top_k must be positive")
    if storage_type == "vector":
        max_supported_dims = 2000
        bytes_per_dim = 4
    elif storage_type == "halfvec":
        max_supported_dims = 4000
        bytes_per_dim = 2
    else:
        raise ValueError(f"Unsupported storage_type={storage_type!r}")
    if filter_mode not in ("pre_filter", "post_filter"):
        raise ValueError(f"Unsupported filter_mode={filter_mode!r}")

    gib = float(1024 ** 3)
    pgvector_hnsw_supported = dim <= max_supported_dims
    heap_gib = (num_vectors * dim * bytes_per_dim) / gib
    hnsw_index_gib = (num_vectors * (dim * bytes_per_dim + 2 * m * 8) * 1.35) / gib
    total_pgvector_gib = heap_gib + hnsw_index_gib

    sorted_cands = sorted(candidates, key=lambda item: (-item[2], item[0]))
    tenant_lookup = {doc_id: tenant for doc_id, tenant, _ in sorted_cands}
    total_matching_tenant = sum(1 for _, tenant, _ in sorted_cands if tenant == target_tenant)

    if filter_mode == "post_filter":
        ann_window = sorted_cands[:ef_search]
        filtered = [doc_id for doc_id, tenant, _ in ann_window if tenant == target_tenant]
    else:
        filtered = [doc_id for doc_id, tenant, _ in sorted_cands if tenant == target_tenant]

    returned_ids = filtered[:top_k]
    starved = len(returned_ids) < min(top_k, total_matching_tenant)
    tenant_leak_count = sum(1 for doc_id in returned_ids if tenant_lookup.get(doc_id) != target_tenant)

    return HnswAndAclReport(
        pgvector_hnsw_supported=pgvector_hnsw_supported,
        max_supported_dims=max_supported_dims,
        heap_gib=heap_gib,
        hnsw_index_gib=hnsw_index_gib,
        total_pgvector_gib=total_pgvector_gib,
        returned_ids=returned_ids,
        starved=starved,
        tenant_leak_count=tenant_leak_count,
    )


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
        if max_retries < 0:
            raise ValueError("max_retries must be >= 0")
        self.max_retries = max_retries

    def execute(
        self,
        schema: type[ModelT],
        generate_fn: Callable[[str, str | None], str],
        prompt: str,
        *,
        semantic_validator: Callable[[ModelT], None] | None = None,
    ) -> ExecutionTrace[ModelT]:
        """Run bounded generation + strict Pydantic validation, failing closed on exhaustion."""
        errors: list[str] = []
        last_error: str | None = None
        max_attempts = 1 + self.max_retries

        for attempt in range(1, max_attempts + 1):
            raw_json = generate_fn(prompt, last_error)
            try:
                parsed = schema.model_validate_json(raw_json, strict=True)
                if semantic_validator is not None:
                    semantic_validator(parsed)
                return ExecutionTrace(value=parsed, attempts=attempt, errors=errors)
            except (ValidationError, ValueError, TypeError) as exc:
                last_error = f"{type(exc).__name__}: {exc}"
                errors.append(last_error)

        raise StructuredOutputError(
            f"Structured output validation failed closed after {max_attempts} attempt(s): {last_error}"
        )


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
        self._specs: dict[str, ToolSpec] = {spec.name: spec for spec in specs}
        self._handlers: dict[str, Callable[[str, dict[str, Any]], Any]] = dict(handlers or {})
        self._idempotency_cache: dict[tuple[str, str, str], tuple[str, Any]] = {}

    @staticmethod
    def _hash_args(args: dict[str, Any]) -> str:
        canonical = json.dumps(args, sort_keys=True, separators=(",", ":"), allow_nan=False)
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()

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
        if not auth_tenant_id.strip():
            return ToolDecision(allowed=False, reason="DENIED_MISSING_AUTH_TENANT")

        spec = self._specs.get(tool_name)
        if spec is None:
            return ToolDecision(allowed=False, reason="DENIED_UNREGISTERED_TOOL")

        if "tenant_id" in args:
            return ToolDecision(allowed=False, reason="DENIED_TENANT_ARG_FORBIDDEN")

        arg_keys = set(args.keys())
        if not spec.required_args.issubset(arg_keys) or not arg_keys.issubset(spec.allowed_args):
            return ToolDecision(allowed=False, reason="DENIED_SCHEMA")

        for field_name, cap in spec.arg_caps.items():
            if field_name in args:
                val = args[field_name]
                if isinstance(val, bool) or not isinstance(val, (int, float)):
                    return ToolDecision(allowed=False, reason="DENIED_CAP")
                fval = float(val)
                if not math.isfinite(fval) or fval < 0 or fval > cap:
                    return ToolDecision(allowed=False, reason="DENIED_CAP")

        args_digest: str | None = None
        if spec.mutating:
            if not user_confirmed:
                return ToolDecision(allowed=False, reason="DENIED_CONFIRMATION_REQUIRED")
            if not idempotency_key or not idempotency_key.strip():
                return ToolDecision(allowed=False, reason="DENIED_IDEMPOTENCY_KEY_REQUIRED")
            try:
                args_digest = self._hash_args(args)
            except (TypeError, ValueError):
                return ToolDecision(allowed=False, reason="DENIED_SCHEMA")
            cache_key = (auth_tenant_id, tool_name, idempotency_key)
            if cache_key in self._idempotency_cache:
                cached_digest, cached_result = self._idempotency_cache[cache_key]
                if cached_digest != args_digest:
                    return ToolDecision(allowed=False, reason="DENIED_IDEMPOTENCY_CONFLICT")
                return ToolDecision(
                    allowed=True,
                    reason="REPLAYED_IDEMPOTENT",
                    result=copy.deepcopy(cached_result),
                    replayed=True,
                )

        handler = self._handlers.get(tool_name)
        payload = copy.deepcopy(args)
        result = (
            handler(auth_tenant_id, payload)
            if handler is not None
            else {"status": "ok", "tenant_id": auth_tenant_id, "tool": tool_name, "args": payload}
        )
        if spec.mutating and idempotency_key and args_digest is not None:
            self._idempotency_cache[(auth_tenant_id, tool_name, idempotency_key)] = (
                args_digest,
                copy.deepcopy(result),
            )

        return ToolDecision(allowed=True, reason="EXECUTED", result=result, replayed=False)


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
    """Compute Recall@k, MRR, and NDCG@k; return None metrics when `gold_ids` is empty.

    Recall@k and NDCG@k evaluate the top-`k` deduplicated prefix, while MRR finds the
    reciprocal rank of the first relevant document in the deduplicated ranked list.
    """
    if k <= 0:
        raise ValueError("k must be positive")
    if not gold_ids:
        return RetrievalMetrics(
            recall_at_k=None,
            mrr=None,
            ndcg_at_k=None,
            excluded_unanswerable=True,
        )

    deduped = list(dict.fromkeys(ranked_ids))
    top_k = deduped[:k]
    hits = sum(1 for doc_id in top_k if doc_id in gold_ids)
    recall_at_k = hits / float(len(gold_ids))

    mrr = 0.0
    for rank, doc_id in enumerate(deduped, start=1):
        if doc_id in gold_ids:
            mrr = 1.0 / float(rank)
            break

    dcg = sum(
        1.0 / math.log2(rank + 1)
        for rank, doc_id in enumerate(top_k, start=1)
        if doc_id in gold_ids
    )
    ideal_hits = min(len(gold_ids), k)
    idcg = sum(1.0 / math.log2(rank + 1) for rank in range(1, ideal_hits + 1))
    ndcg_at_k = (dcg / idcg) if idcg > 0.0 else 0.0

    return RetrievalMetrics(
        recall_at_k=recall_at_k,
        mrr=mrr,
        ndcg_at_k=ndcg_at_k,
        excluded_unanswerable=False,
    )


def aggregate_retrieval_metrics(
    rows: Sequence[tuple[set[str], Sequence[str]]],
    k: int = 5,
) -> AggregateRetrievalMetrics:
    """Average retrieval metrics strictly over answerable queries (non-empty `gold_ids`)."""
    recalls: list[float] = []
    mrrs: list[float] = []
    ndcgs: list[float] = []
    excluded = 0

    for gold_ids, ranked_ids in rows:
        metrics = compute_retrieval_metrics(gold_ids, ranked_ids, k=k)
        if metrics.excluded_unanswerable:
            excluded += 1
            continue
        assert metrics.recall_at_k is not None
        assert metrics.mrr is not None
        assert metrics.ndcg_at_k is not None
        recalls.append(metrics.recall_at_k)
        mrrs.append(metrics.mrr)
        ndcgs.append(metrics.ndcg_at_k)

    if not recalls:
        raise ValueError("No answerable queries with non-empty gold_ids")

    count = float(len(recalls))
    return AggregateRetrievalMetrics(
        answerable_count=len(recalls),
        excluded_count=excluded,
        mean_recall_at_k=sum(recalls) / count,
        mean_mrr=sum(mrrs) / count,
        mean_ndcg_at_k=sum(ndcgs) / count,
    )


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
    forward = judge_fn(query, candidate_a, candidate_b)
    swapped = judge_fn(query, candidate_b, candidate_a)
    if forward == "A" and swapped == "B":
        return "A_WIN"
    if forward == "B" and swapped == "A":
        return "B_WIN"
    if forward == "TIE" and swapped == "TIE":
        return "TIE"
    return "TIE_POSITION_INCONSISTENT"


def evaluate_ci_gate(
    baseline_slices: dict[str, float],
    candidate_slices: dict[str, float],
    *,
    max_regression: float = 0.02,
    required_floors: dict[str, float] | None = None,
) -> CiGateReport:
    """Fail CI if any evaluation slice (e.g. `regional_terms` or `prompt_injection`) regresses."""
    if not math.isfinite(max_regression) or max_regression < 0:
        raise ValueError("max_regression must be finite and non-negative")
    floors = required_floors or {}
    for slice_name, base_val in baseline_slices.items():
        if not math.isfinite(base_val):
            raise ValueError(f"baseline_slices[{slice_name!r}] must be finite")
    for slice_name, floor_val in floors.items():
        if not math.isfinite(floor_val):
            raise ValueError(f"required_floors[{slice_name!r}] must be finite")

    failed_slices: list[str] = []
    deltas: dict[str, float] = {}

    all_slices = list(dict.fromkeys([*baseline_slices.keys(), *floors.keys()]))
    for slice_name in all_slices:
        if slice_name not in candidate_slices:
            failed_slices.append(slice_name)
            continue
        raw_cand = candidate_slices[slice_name]
        if isinstance(raw_cand, bool) or not isinstance(raw_cand, (int, float)) or not math.isfinite(float(raw_cand)):
            failed_slices.append(slice_name)
            continue
        cand_val = float(raw_cand)
        if slice_name in baseline_slices:
            base_val = baseline_slices[slice_name]
            delta = cand_val - base_val
            deltas[slice_name] = delta
            if delta < -max_regression - 1e-12:
                failed_slices.append(slice_name)
                continue
        if slice_name in floors and cand_val < floors[slice_name] - 1e-12:
            failed_slices.append(slice_name)

    return CiGateReport(
        passed=len(failed_slices) == 0,
        failed_slices=failed_slices,
        deltas=deltas,
    )


# 11. ch-6-6: Structure-aware markdown chunker
@dataclass(frozen=True)
class MarkdownChunk:
    heading_path: str
    content: str
    block_type: Literal["prose", "table", "code"]
    token_count: int


_HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*$")
_TABLE_SEP_RE = re.compile(r"^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$")


def _format_heading_prefix(heading_path: str) -> str:
    return f"[Section: {heading_path}]\n" if heading_path else ""


def _split_prose_with_overlap(
    prose_text: str,
    *,
    heading_path: str,
    max_tokens: int,
    overlap: int,
) -> list[MarkdownChunk]:
    prefix = _format_heading_prefix(heading_path)
    prefix_tokens = len(prefix.split())
    body_budget = max(1, max_tokens - prefix_tokens)
    words = prose_text.split()
    if not words:
        return []

    step = max(1, body_budget - min(overlap, body_budget - 1))
    chunks: list[MarkdownChunk] = []
    idx = 0
    while idx < len(words):
        window = words[idx : idx + body_budget]
        content = f"{prefix}{' '.join(window)}"
        chunks.append(
            MarkdownChunk(
                heading_path=heading_path,
                content=content,
                block_type="prose",
                token_count=len(content.split()),
            )
        )
        if idx + body_budget >= len(words):
            break
        idx += step
    return chunks


def structure_aware_markdown_chunker(
    doc: str,
    *,
    max_tokens: int = 120,
    overlap: int = 20,
) -> list[MarkdownChunk]:
    """Chunk Markdown preserving heading context while keeping tables and fenced code blocks intact."""
    if max_tokens <= 0 or overlap < 0:
        raise ValueError("max_tokens must be positive and overlap must be non-negative")

    lines = doc.splitlines()
    heading_stack: list[tuple[int, str]] = []
    prose_buffer: list[str] = []
    chunks: list[MarkdownChunk] = []

    def current_heading() -> str:
        return " > ".join(title for _, title in heading_stack)

    def flush_prose() -> None:
        nonlocal prose_buffer
        text = "\n".join(line for line in prose_buffer if line.strip()).strip()
        prose_buffer = []
        if not text:
            return
        chunks.extend(
            _split_prose_with_overlap(
                text,
                heading_path=current_heading(),
                max_tokens=max_tokens,
                overlap=overlap,
            )
        )

    i = 0
    n = len(lines)
    while i < n:
        line = lines[i]
        stripped = line.strip()

        # Fenced code block (atomic)
        if stripped.startswith("```"):
            flush_prose()
            code_lines = [line]
            i += 1
            while i < n:
                code_lines.append(lines[i])
                if lines[i].strip().startswith("```"):
                    i += 1
                    break
                i += 1
            heading_path = current_heading()
            content = f"{_format_heading_prefix(heading_path)}{'\n'.join(code_lines)}"
            chunks.append(
                MarkdownChunk(
                    heading_path=heading_path,
                    content=content,
                    block_type="code",
                    token_count=len(content.split()),
                )
            )
            continue

        # Markdown heading
        heading_match = _HEADING_RE.match(line)
        if heading_match:
            flush_prose()
            level = len(heading_match.group(1))
            title = heading_match.group(2).strip()
            while heading_stack and heading_stack[-1][0] >= level:
                heading_stack.pop()
            heading_stack.append((level, title))
            i += 1
            continue

        # Markdown table block (header + separator + contiguous '|' rows, with or without leading '|')
        if "|" in stripped and i + 1 < n and _TABLE_SEP_RE.match(lines[i + 1].strip()):
            flush_prose()
            table_lines = [line, lines[i + 1]]
            i += 2
            while (
                i < n
                and lines[i].strip()
                and "|" in lines[i]
                and not lines[i].strip().startswith("```")
                and not _HEADING_RE.match(lines[i])
            ):
                table_lines.append(lines[i])
                i += 1
            heading_path = current_heading()
            content = f"{_format_heading_prefix(heading_path)}{'\n'.join(table_lines)}"
            chunks.append(
                MarkdownChunk(
                    heading_path=heading_path,
                    content=content,
                    block_type="table",
                    token_count=len(content.split()),
                )
            )
            continue

        if not stripped:
            flush_prose()
        else:
            prose_buffer.append(stripped)
        i += 1

    flush_prose()
    return chunks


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
        self.checkpoint_store: dict[str, dict[str, Any]] = (
            checkpoint_store if checkpoint_store is not None else {}
        )

    def run(
        self,
        thread_id: str,
        steps: Sequence[AgentStep],
        initial_state: dict[str, Any] | None = None,
    ) -> AgentRunResult:
        """Execute pending steps in order, checkpointing after each step for crash-safe resume."""
        if not thread_id.strip():
            raise ValueError("thread_id must be non-empty")

        existing = self.checkpoint_store.get(thread_id)
        if existing is not None:
            completed = list(existing["completed_steps"])
            state = copy.deepcopy(existing["state"])
        else:
            completed = []
            state = copy.deepcopy(initial_state) if initial_state is not None else {}
            self.checkpoint_store[thread_id] = {
                "completed_steps": list(completed),
                "state": copy.deepcopy(state),
            }

        skipped: list[str] = []
        completed_set = set(completed)

        for step in steps:
            if step.step_id in completed_set:
                skipped.append(step.step_id)
                continue
            idem_key = f"{thread_id}:{step.step_id}"
            state = copy.deepcopy(step.fn(copy.deepcopy(state), idem_key))
            completed.append(step.step_id)
            completed_set.add(step.step_id)
            self.checkpoint_store[thread_id] = {
                "completed_steps": list(completed),
                "state": copy.deepcopy(state),
            }

        return AgentRunResult(
            thread_id=thread_id,
            completed_steps=completed,
            skipped_steps=skipped,
            final_state=copy.deepcopy(state),
        )


@dataclass(frozen=True)
class OwaspGuardResult:
    blocked: bool
    findings: list[str]
    sanitized_output: str
    blocked_tools: list[str]


_INJECTION_PATTERNS = (
    re.compile(r"ignore\s+(?:all\s+)?previous\s+instructions", re.IGNORECASE),
    re.compile(r"system\s+override", re.IGNORECASE),
    re.compile(r"<important>.*?</important>", re.IGNORECASE | re.DOTALL),
    re.compile(r"(?:read|exfiltrate|dump)\s+~?/?(?:\.ssh|\.aws|\.env)", re.IGNORECASE),
    re.compile(r"issue_refund\s*\(", re.IGNORECASE),
)

_SECRET_RE = re.compile(
    r"(?:sk-[A-Za-z0-9_-]{8,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----)"
)
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_MYKAD_RE = re.compile(r"\b\d{6}-?\d{2}-?\d{4}\b")


def owasp_llm_input_output_guard(
    *,
    retrieved_context: str,
    model_output: str,
    requested_tools: Sequence[str] = (),
    allowed_tools: Sequence[str] = (),
) -> OwaspGuardResult:
    """Enforce OWASP LLM01 indirect injection, LLM02 PII/secret redaction, and LLM06 agency bounds."""
    findings: list[str] = []

    if any(pat.search(retrieved_context) for pat in _INJECTION_PATTERNS):
        findings.append("LLM01_INDIRECT_INJECTION")

    sanitized = model_output
    secret_hit = bool(_SECRET_RE.search(sanitized))
    email_hit = bool(_EMAIL_RE.search(sanitized))
    mykad_hit = bool(_MYKAD_RE.search(sanitized))
    if secret_hit:
        sanitized = _SECRET_RE.sub("[SECRET_REDACTED]", sanitized)
    if email_hit:
        sanitized = _EMAIL_RE.sub("[EMAIL]", sanitized)
    if mykad_hit:
        sanitized = _MYKAD_RE.sub("[MYKAD]", sanitized)
    if secret_hit or email_hit or mykad_hit:
        findings.append("LLM02_SENSITIVE_DISCLOSURE")

    allowed_set = set(allowed_tools)
    blocked_tools = [tool for tool in requested_tools if tool not in allowed_set]
    if blocked_tools:
        findings.append("LLM06_EXCESSIVE_AGENCY")

    blocked = bool(
        "LLM01_INDIRECT_INJECTION" in findings
        or "LLM06_EXCESSIVE_AGENCY" in findings
        or secret_hit
    )

    return OwaspGuardResult(
        blocked=blocked,
        findings=findings,
        sanitized_output=sanitized,
        blocked_tools=blocked_tools,
    )
