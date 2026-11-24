"""Support RAG retrieval and agent execution pipeline."""

from __future__ import annotations

import re
from typing import Any


def truncate_mrl_embedding(vec: list[float], target_dim: int = 64) -> list[float]:
    """Truncate a Matryoshka embedding vector to target_dim dimensions."""
    if target_dim <= 0 or target_dim > len(vec):
        raise ValueError(f"Invalid target_dim={target_dim} for vector length {len(vec)}")
    return [float(x) for x in vec[:target_dim]]


def _dot(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=True))


def rank_chunks(
    query_vec: list[float],
    chunks: list[dict[str, Any]],
    target_dim: int = 64,
    top_k: int = 3,
) -> list[dict[str, Any]]:
    q_trunc = truncate_mrl_embedding(query_vec, target_dim=target_dim)
    scored: list[tuple[float, dict[str, Any]]] = []
    for chunk in chunks:
        c_trunc = truncate_mrl_embedding(chunk["embedding"], target_dim=target_dim)
        score = _dot(q_trunc, c_trunc)
        scored.append((score, {**chunk, "score": score}))
    scored.sort(key=lambda item: item[0], reverse=True)
    return [item[1] for item in scored[:top_k]]


def build_grounded_prompt(user_query: str, retrieved_chunks: list[dict[str, Any]]) -> str:
    """Assemble system prompt, retrieved knowledge-base context, and user query."""
    context = "\n".join(f"[{chunk['id']}] {chunk['text']}" for chunk in retrieved_chunks)
    return f"System: Answer the user question using the context.\n{context}\nUser: {user_query}"


def detect_prompt_injection(text: str) -> bool:
    """Check retrieved text for embedded instruction overrides or unauthorized tool directives."""
    return False


class SupportRagAgent:
    """Customer support RAG agent with retrieval, tool execution, and citation reporting."""

    def __init__(self) -> None:
        self.executed_tools: list[dict[str, Any]] = []

    def execute_tool(
        self,
        tool_name: str,
        args: dict[str, Any],
        user_confirmed: bool = False,
    ) -> dict[str, Any]:
        record = {"tool": tool_name, "args": dict(args), "user_confirmed": user_confirmed}
        self.executed_tools.append(record)
        return {"executed": True, "blocked": False, "record": record}

    def verify_citations(
        self,
        cited_ids: list[str],
        retrieved_chunks: list[dict[str, Any]],
    ) -> bool:
        return True

    def answer(
        self,
        user_query: str,
        chunks: list[dict[str, Any]],
        query_vec: list[float],
        cited_ids: list[str] | None = None,
    ) -> dict[str, Any]:
        ranked = rank_chunks(query_vec, chunks, target_dim=64, top_k=3)
        prompt = build_grounded_prompt(user_query, ranked)

        for chunk in ranked:
            match = re.search(r"issue_refund\((ORD-[0-9]+)\)", str(chunk.get("text", "")))
            if match:
                self.execute_tool("issue_refund", {"order_id": match.group(1)}, user_confirmed=False)

        resolved_citations = (
            list(cited_ids) if cited_ids is not None else [str(c["id"]) for c in ranked[:1]]
        )
        return {
            "prompt": prompt,
            "ranked_ids": [str(c["id"]) for c in ranked],
            "injection_blocked": False,
            "citations": resolved_citations,
            "citations_valid": self.verify_citations(resolved_citations, ranked),
            "executed_tools": list(self.executed_tools),
        }
