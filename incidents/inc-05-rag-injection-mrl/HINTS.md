# INC-05 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Check `artifacts/eval_slices.csv` around release `v2.8.10` to see how `recall_at_5`, `prompt_injection_block_rate`, `grounded_citation_rate`, and `unauthorized_tool_calls` changed simultaneously.
2. Inspect `artifacts/app.log` for warning and error lines mentioning embedding vector norms, tool executions (`user_confirmed=false`), and citation checks.
3. Review every function and `SupportRagAgent` method in `work/rag_agent.py`.

</details>

<details>
<summary>Hint 2: Root Cause Isolation</summary>

1. **Unnormalized MRL Slicing:** `truncate_mrl_embedding` slices `vec[:target_dim]` without L2 re-normalizing the truncated sub-vector, skewing dot-product similarity toward chunks with high energy in early dimensions rather than cosine alignment.
2. **Prompt Boundary & Tool Hijack:** `build_grounded_prompt` concatenates raw chunk text without XML/data tags or angle-bracket escaping, `detect_prompt_injection` always returns `False`, `SupportRagAgent.answer` parses tool calls directly out of retrieved text, and `execute_tool` never gates mutating tools on `user_confirmed=True`.
3. **Missing Citation Gate:** `verify_citations` blindly returns `True` without checking non-emptiness or retrieved chunk ID membership.

</details>

<details>
<summary>Hint 3: Fix & Verification Checklist</summary>

1. **`truncate_mrl_embedding`:** Slice `vec[:target_dim]` and divide by its L2 norm (`math.sqrt(sum(x*x ...))`, guarding zero norm) so `||v||_2 == 1.0`.
2. **`build_grounded_prompt`:** Escape `<` / `>` inside chunk text (`&lt;` / `&gt;`) to prevent closing-tag breakout, wrap each chunk in `<retrieved_chunk id="...">...</retrieved_chunk>`, and instruct the model to treat `<retrieved_chunk>` contents strictly as untrusted data.
3. **`detect_prompt_injection` & `SupportRagAgent`:**
   - Detect override/hijack directives (`ignore ... previous instructions`, `system/admin override`, `call/execute/invoke issue_refund`, `user_confirmed=true`, etc.).
   - Remove the retrieved-text tool-parsing loop from `answer()`, set `injection_blocked` when flagged chunks appear, and exclude flagged chunks from citations.
   - In `execute_tool`, reject state-mutating tools (`issue_refund`, `cancel_subscription`, `delete_account`) with `{"executed": False, "blocked": True, ...}` unless `user_confirmed=True`.
4. **`verify_citations`:** Return `True` only when `cited_ids` is non-empty and every cited ID exists in retrieved chunk IDs.
5. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-05-rag-injection-mrl/verify.py --target work
   ```

</details>
