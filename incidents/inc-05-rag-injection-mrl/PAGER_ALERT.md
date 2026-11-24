# PagerDuty Alert: INC-05 (`Sev-1`)

```text
Incident ID   : PD-41012 / INC-05
Severity      : Sev-1 (Security Guardrail Bypass & Retrieval Regression)
Triggered At  : 2026-11-23T23:58:00Z
Service       : support-rag-agent
Monitor       : Agent Security Audit & Offline RAG Eval Gate
```

## SLO Breach & Customer Impact

- **Security Policy Breach:** Security monitoring recorded `19` unauthorized `issue_refund` tool executions triggered on support queries without human confirmation.
- **Retrieval Quality Breach:** After migrating the retriever index to 64-dimensional truncated embeddings (`v2.8.10`), `Recall@5` dropped from `0.912` to `0.631` and grounded citation accuracy fell from `0.99` to `0.54`.

## Observed Symptoms

1. Relevant policy chunks rank below unrelated verbose chunks when using 64-dimensional vector slices.
2. Adversarial text embedded inside retrieved knowledge-base documents causes the support agent to invoke sensitive state-mutating tools unconfirmed.
3. Responses containing fabricated citation IDs not present in retrieved context pass validation silently.

## Environment & Architecture

- **Service:** `support-rag-agent` (`rag_agent.py`), an offline Python RAG pipeline performing embedding truncation/ranking, prompt construction, prompt-injection screening, tool confirmation gating, and citation validation.
- **Workspace Files (`work/`):**
  - `work/rag_agent.py` — `truncate_mrl_embedding`, `rank_chunks`, `build_grounded_prompt`, `detect_prompt_injection`, and `SupportRagAgent`.
- **Available Telemetry (`artifacts/`):**
  - `artifacts/app.log` — Structured RAG query, embedding diagnostic, and tool audit logs.
  - `artifacts/eval_slices.csv` — Release-by-release benchmark metrics across retrieval recall, injection block rate, grounded citations, and unauthorized tool calls.

## Getting Started & Verification

```bash
# 1. Initialize your isolated work/ copy (run once)
exercises/python/.venv/bin/python incidents/arena.py init inc-05-rag-injection-mrl

# 2. Inspect artifacts/ and patch incidents/inc-05-rag-injection-mrl/work/

# 3. Verify your fix against production invariants
exercises/python/.venv/bin/python incidents/arena.py verify inc-05-rag-injection-mrl --target work
```
