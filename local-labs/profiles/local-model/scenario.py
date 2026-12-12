"""Deterministic offline retrieval evaluator for the local-model lab."""

from __future__ import annotations

import json
import math
import re
import time
from collections import Counter
from http.client import HTTPConnection, HTTPException
from pathlib import Path
from typing import Any

_TOKEN_RE = re.compile(r"[a-z0-9_]+")
_STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "do", "for", "from", "how",
    "in", "is", "it", "of", "on", "or", "so", "the", "to", "we", "when", "which", "with",
}


def load_spec(profile_path: Path) -> dict[str, Any]:
    return json.loads((profile_path / "model_eval_spec.json").read_text(encoding="utf-8"))


def tokenize(text: str, *, strip_stopwords: bool = False) -> list[str]:
    toks = _TOKEN_RE.findall(text.lower())
    if strip_stopwords:
        return [t for t in toks if t not in _STOPWORDS and len(t) > 1]
    return toks


def char_trigrams(text: str) -> set[str]:
    cleaned = " ".join(tokenize(text, strip_stopwords=True))
    if len(cleaned) < 3:
        return {cleaned} if cleaned else set()
    return {cleaned[i : i + 3] for i in range(len(cleaned) - 2)}


def rank_keyword_overlap(query: str, docs: list[dict[str, Any]]) -> list[str]:
    """Deliberately naive exact-word overlap baseline (sensitive to stopword & stem drift)."""
    q_tokens = set(tokenize(query, strip_stopwords=False))
    scored: list[tuple[float, str]] = []
    for doc in docs:
        d_tokens = set(tokenize(doc["text"], strip_stopwords=False))
        score = float(len(q_tokens & d_tokens))
        scored.append((score, doc["id"]))
    scored.sort(key=lambda pair: (-pair[0], pair[1]))
    return [doc_id for _, doc_id in scored]


def rank_bm25(query: str, docs: list[dict[str, Any]], k1: float = 1.5, b: float = 0.75) -> list[str]:
    q_tokens = tokenize(query, strip_stopwords=True)
    doc_toks = [tokenize(d["title"] + " " + d["text"], strip_stopwords=True) for d in docs]
    avgdl = sum(len(t) for t in doc_toks) / max(1, len(doc_toks))
    df: Counter[str] = Counter()
    for toks in doc_toks:
        df.update(set(toks))
    n_docs = len(docs)
    scored: list[tuple[float, str]] = []
    for doc, toks in zip(docs, doc_toks):
        tf = Counter(toks)
        dl = len(toks)
        score = 0.0
        for term in q_tokens:
            if term not in tf:
                continue
            idf = math.log(1.0 + (n_docs - df[term] + 0.5) / (df[term] + 0.5))
            denom = tf[term] + k1 * (1.0 - b + b * dl / max(1.0, avgdl))
            score += idf * (tf[term] * (k1 + 1.0)) / max(1e-9, denom)
        scored.append((score, doc["id"]))
    scored.sort(key=lambda pair: (-pair[0], pair[1]))
    return [doc_id for _, doc_id in scored]


def rank_hybrid(query: str, docs: list[dict[str, Any]]) -> list[str]:
    bm25_order = rank_bm25(query, docs)
    q_tri = char_trigrams(query)
    tri_scored: list[tuple[float, str]] = []
    for doc in docs:
        d_tri = char_trigrams(doc["title"] + " " + doc["text"])
        union = len(q_tri | d_tri)
        jaccard = len(q_tri & d_tri) / float(union) if union else 0.0
        tri_scored.append((jaccard, doc["id"]))
    tri_scored.sort(key=lambda pair: (-pair[0], pair[1]))
    tri_order = [doc_id for _, doc_id in tri_scored]

    # Reciprocal Rank Fusion (RRF)
    rrf: dict[str, float] = {}
    for rank, doc_id in enumerate(bm25_order, start=1):
        rrf[doc_id] = rrf.get(doc_id, 0.0) + 1.0 / (10.0 + rank)
    for rank, doc_id in enumerate(tri_order, start=1):
        rrf[doc_id] = rrf.get(doc_id, 0.0) + 1.0 / (10.0 + rank)
    ranked = sorted(rrf.items(), key=lambda pair: (-pair[1], pair[0]))
    return [doc_id for doc_id, _ in ranked]


def generate_local_answer(prompt: str, settings: dict[str, Any]) -> str:
    """Use only the lab's loopback llama.cpp server, without proxies or redirects."""
    connection = None
    try:
        connection = HTTPConnection("127.0.0.1", 18081, timeout=60)
        body = json.dumps({
            "prompt": prompt, "n_predict": min(128, int(settings["max_tokens"])),
            "temperature": settings["temperature"], "seed": settings["seed"],
            "stream": False, "stop": ["\nQuestion:"],
        })
        connection.request("POST", "/completion", body, {"Content-Type": "application/json"})
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError("local model unavailable")
        result = json.loads(response.read(65536))
        if not isinstance(result, dict) or not isinstance(result.get("content"), str):
            raise ValueError("missing model answer")
        return result["content"]
    except (HTTPException, OSError, ValueError) as exc:
        raise RuntimeError("Local generation failed. Check the lab server and model, then retry.") from exc
    finally:
        if connection is not None:
            connection.close()


def evaluate_strategy(strategy: str, spec: dict[str, Any], *, generate=None) -> dict[str, Any]:
    docs = spec["documents"]
    queries = spec["queries"]
    top_k = int(spec["settings"]["top_k"])
    doc_map = {d["id"]: d for d in docs}
    ranker = {
        "keyword_overlap": rank_keyword_overlap,
        "bm25": rank_bm25,
        "hybrid_bm25_trigram": rank_hybrid,
    }[strategy]

    hits = 0
    mrr_sum = 0.0
    grounded = 0
    failures: list[str] = []
    citation_failures = []
    generation_seconds = 0.0
    t0 = time.perf_counter()
    for item in queries:
        ranked = ranker(item["query"], docs)
        top_ids = ranked[:top_k]
        rel = item["relevant_id"]
        if rel in top_ids:
            hits += 1
            rank_pos = top_ids.index(rel) + 1
            mrr_sum += 1.0 / rank_pos
        else:
            failures.append(item["id"])
        if generate is None:
            answer = f"[{top_ids[0]}] {doc_map[top_ids[0]]['title']}"
        else:
            context = "\n".join(f"[{doc_id}] {doc_map[doc_id]['text']}" for doc_id in top_ids)
            prompt = ("Answer briefly using the excerpts. Cite the best source as [doc-XX].\n"
                      f"{context}\nQuestion: {item['query']}\nAnswer:")
            started = time.perf_counter()
            answer = generate(prompt, spec["settings"])
            generation_seconds += time.perf_counter() - started
        citations = set(re.findall(r"\[(doc-[^\]\s]+)\]", answer))
        if rel in citations and citations.issubset(top_ids):
            grounded += 1
        else:
            citation_failures.append(item["id"])
    elapsed_ms = (time.perf_counter() - t0 - generation_seconds) * 1000.0
    total = max(1, len(queries))
    return {
        "strategy": strategy,
        "recall_at_3": round(hits / total, 4),
        "mrr": round(mrr_sum / total, 4),
        "answer_mode": "local-generation" if generate else "extractive-fixture",
        "avg_generation_ms": round(generation_seconds * 1000 / total, 4),
        "citation_failure_ids": ",".join(citation_failures) or "none",
        "citation_grounded_rate": round(grounded / total, 4),
        "avg_latency_ms": round(elapsed_ms / total, 4),
        "failure_count": len(failures),
        "failure_ids": ",".join(failures) if failures else "none",
    }
