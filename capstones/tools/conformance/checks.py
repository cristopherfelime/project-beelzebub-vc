"""Instructor-owned behavioral checkers for every capstone conformance fixture.

Each checker receives the fixture case and the list of learner ``result``
objects (one per repeat) and returns human-readable diagnostics. An empty list
means the case passed. Where practical the checker recomputes the expected
value independently from the fixture payload (money, digests, PSI, sigmoid
scores, capacity units) instead of trusting any stored answer.
"""

from __future__ import annotations

import json
import math
from typing import Any, Callable

Diags = list[str]
FLOAT_TOL = 1e-9
MAX_DIFFS = 12


def _fmt(value: Any) -> str:
    try:
        text = json.dumps(value, sort_keys=True)
    except (TypeError, ValueError):
        text = repr(value)
    return text if len(text) <= 160 else text[:157] + "..."


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_num(value: Any) -> bool:
    return (isinstance(value, (int, float)) and not isinstance(value, bool)) and math.isfinite(value)


def _diff(label: str, expected: Any, actual: Any, diags: Diags, tol: float = FLOAT_TOL) -> None:
    """Recursive structural comparison. Extra keys in ``actual`` dicts are allowed."""
    if len(diags) >= MAX_DIFFS:
        return
    if isinstance(expected, dict):
        if not isinstance(actual, dict):
            diags.append(f"{label} expected an object, got {_fmt(actual)}")
            return
        for key in expected:
            if key not in actual:
                diags.append(f"{label}.{key} is missing (expected {_fmt(expected[key])})")
                continue
            _diff(f"{label}.{key}", expected[key], actual[key], diags, tol)
        return
    if isinstance(expected, list):
        if not isinstance(actual, list):
            diags.append(f"{label} expected a list, got {_fmt(actual)}")
            return
        if len(expected) != len(actual):
            diags.append(f"{label} length expected {len(expected)}, got {len(actual)}")
        for idx, (exp_item, act_item) in enumerate(zip(expected, actual)):
            _diff(f"{label}[{idx}]", exp_item, act_item, diags, tol)
        return
    if isinstance(expected, bool) or expected is None or isinstance(expected, str):
        if expected != actual or type(expected) is not type(actual):
            diags.append(f"{label} expected {_fmt(expected)}, got {_fmt(actual)}")
        return
    if _is_int(expected):
        if not _is_int(actual):
            diags.append(f"{label} expected integer {expected}, got {_fmt(actual)}")
        elif expected != actual:
            diags.append(f"{label} expected {expected}, got {actual}")
        return
    if isinstance(expected, float):
        if not _is_num(actual):
            diags.append(f"{label} expected number {expected}, got {_fmt(actual)}")
        elif abs(float(actual) - expected) > tol:
            diags.append(f"{label} expected {expected} (+/-{tol:g}), got {actual}")
        return
    if expected != actual:
        diags.append(f"{label} expected {_fmt(expected)}, got {_fmt(actual)}")


def _require_identical_repeats(results: list[dict[str, Any]], key: str, diags: Diags) -> None:
    first = json.dumps(results[0].get(key), sort_keys=True)
    for idx, other in enumerate(results[1:], start=2):
        if json.dumps(other.get(key), sort_keys=True) != first:
            diags.append(f"{key} differs between run 1 and run {idx} (output must be deterministic)")


# --------------------------------------------------------------------------- cap-00


def check_cap00(case: dict[str, Any], results: list[dict[str, Any]]) -> Diags:
    diags: Diags = []
    res = results[0]
    exp_batches = case["expected"]["batches"]
    got_batches = res.get("batches")
    if not isinstance(got_batches, list):
        return [f"result.batches expected a list, got {_fmt(got_batches)}"]
    if len(got_batches) != len(exp_batches):
        return [f"result.batches length expected {len(exp_batches)}, got {len(got_batches)}"]

    ids_by_order: dict[str, set[str]] = {}
    for bi, (exp_b, got_b) in enumerate(zip(exp_batches, got_batches)):
        label = f"batches[{bi}]"
        if not isinstance(got_b, dict):
            diags.append(f"{label} expected an object")
            continue
        _diff(f"{label}.accepted", exp_b["accepted"], got_b.get("accepted"), diags)
        rejected = got_b.get("rejected")
        if not isinstance(rejected, list):
            diags.append(f"{label}.rejected expected a list, got {_fmt(rejected)}")
        else:
            got_idx = sorted(r.get("index") for r in rejected if isinstance(r, dict) and _is_int(r.get("index")))
            if got_idx != sorted(exp_b["rejected_indices"]):
                diags.append(
                    f"{label}.rejected indices expected {exp_b['rejected_indices']}, got {got_idx}"
                )
            for r in rejected:
                if not isinstance(r, dict) or not isinstance(r.get("reason"), str) or not r["reason"].strip():
                    diags.append(f"{label}.rejected entries need a non-empty 'reason' string")
                    break
        _diff(f"{label}.totals_minor", exp_b["totals_minor"], got_b.get("totals_minor"), diags)
        accepted = got_b.get("accepted") if isinstance(got_b.get("accepted"), list) else []
        seen_in_batch: dict[str, str] = {}
        for ai, acc in enumerate(accepted):
            rid = acc.get("record_id") if isinstance(acc, dict) else None
            if not isinstance(rid, str) or not rid.strip() or len(rid) > 128:
                diags.append(f"{label}.accepted[{ai}].record_id must be a non-empty string <= 128 chars")
                continue
            order_id = str(acc.get("order_id"))
            if rid in seen_in_batch and seen_in_batch[rid] != order_id:
                diags.append(f"{label}: record_id {rid!r} reused for distinct orders")
            seen_in_batch[rid] = order_id
            ids_by_order.setdefault(order_id, set()).add(rid)

    if case["expected"].get("stable_ids_on_replay"):
        for order_id, rids in sorted(ids_by_order.items()):
            if len(rids) != 1:
                diags.append(f"record_id for order {order_id!r} is not stable on replay: {sorted(rids)}")
    return diags


# --------------------------------------------------------------------------- cap-01


def check_cap01(case: dict[str, Any], results: list[dict[str, Any]]) -> Diags:
    diags: Diags = []
    res = results[0]
    _diff("result", case["expected"], res, diags)
    dimension = res.get("dimension")
    if isinstance(dimension, list):
        by_merchant: dict[str, list[dict[str, Any]]] = {}
        for row in dimension:
            if isinstance(row, dict):
                by_merchant.setdefault(str(row.get("merchant_id")), []).append(row)
        for mid, rows in sorted(by_merchant.items()):
            rows_sorted = sorted(rows, key=lambda r: str(r.get("valid_from")))
            current = [r for r in rows_sorted if r.get("is_current") is True]
            if len(current) != 1:
                diags.append(f"merchant {mid!r} must have exactly one is_current=true version, got {len(current)}")
            for prev, nxt in zip(rows_sorted, rows_sorted[1:]):
                if prev.get("valid_to") != nxt.get("valid_from"):
                    diags.append(
                        f"merchant {mid!r} validity intervals overlap or leave a gap: "
                        f"{prev.get('valid_from')}..{prev.get('valid_to')} then {nxt.get('valid_from')}"
                    )
            if rows_sorted and rows_sorted[-1].get("valid_to") is not None:
                diags.append(f"merchant {mid!r} latest version must have valid_to=null")
    return diags


# --------------------------------------------------------------------------- cap-02


def check_cap02(case: dict[str, Any], results: list[dict[str, Any]]) -> Diags:
    diags: Diags = []
    res = results[0]
    exp = case["expected"]
    for key in ("state", "duplicates", "stale", "late"):
        _diff(key, exp[key], res.get(key), diags)
    dlq = res.get("dlq")
    if not isinstance(dlq, list):
        diags.append(f"dlq expected a list, got {_fmt(dlq)}")
    else:
        offsets = [d.get("offset") for d in dlq if isinstance(d, dict)]
        if offsets != exp["dlq_offsets"]:
            diags.append(
                f"dlq offsets expected {exp['dlq_offsets']} (each poison record routed exactly once), got {offsets}"
            )
        for d in dlq:
            if not isinstance(d, dict) or not isinstance(d.get("error"), str) or not d["error"].strip():
                diags.append("dlq entries must preserve a non-empty 'error' context string")
                break
    return diags


# --------------------------------------------------------------------------- cap-03


def cap03_digest(value: int) -> int:
    return (value * 2654435761) % 4294967296


def check_cap03(case: dict[str, Any], results: list[dict[str, Any]]) -> Diags:
    diags: Diags = []
    payload = case["payload"]
    items = payload["items"]
    workers = int(payload["workers"])
    capacity = int(payload["queue_capacity"])
    cancel_at = payload.get("cancel_at_index")
    fail_at = payload.get("fail_at_index")
    expected_all = [{"id": it["id"], "digest": cap03_digest(int(it["value"]))} for it in items]

    for run_idx, res in enumerate(results, start=1):
        tag = f"run {run_idx}: " if len(results) > 1 else ""
        got = res.get("results")
        if not isinstance(got, list):
            diags.append(f"{tag}results expected a list, got {_fmt(got)}")
            continue
        if fail_at is None:
            expected = expected_all[:cancel_at] if cancel_at is not None else expected_all
            _diff(f"{tag}results", expected, got, diags)
            if res.get("error") is not None:
                diags.append(f"{tag}error expected null, got {_fmt(res.get('error'))}")
        else:
            err = res.get("error")
            if not isinstance(err, dict) or err.get("item_index") != fail_at:
                diags.append(f"{tag}error.item_index expected {fail_at}, got {_fmt(err)}")
            allowed = {e["id"]: e for idx, e in enumerate(expected_all) if idx != fail_at}
            order = {e["id"]: idx for idx, e in enumerate(expected_all)}
            prev = -1
            for entry in got:
                eid = entry.get("id") if isinstance(entry, dict) else None
                if eid not in allowed:
                    diags.append(f"{tag}results contains unexpected item {_fmt(entry)}")
                    break
                if entry.get("digest") != allowed[eid]["digest"]:
                    diags.append(f"{tag}results digest for {eid} expected {allowed[eid]['digest']}, got {entry.get('digest')}")
                if order[eid] <= prev:
                    diags.append(f"{tag}results must preserve input order")
                    break
                prev = order[eid]
        exp_cancelled = cancel_at is not None
        if res.get("cancelled") is not exp_cancelled:
            diags.append(f"{tag}cancelled expected {str(exp_cancelled).lower()}, got {_fmt(res.get('cancelled'))}")
        handles = res.get("open_handles")
        if handles != 0 or not _is_int(handles):
            diags.append(f"{tag}open_handles expected 0 after cleanup, got {_fmt(handles)}")
        mif = res.get("max_in_flight")
        if not _is_int(mif) or mif < 0 or mif > capacity + workers:
            diags.append(
                f"{tag}max_in_flight must be an integer within [0, queue_capacity + workers = {capacity + workers}], got {_fmt(mif)}"
            )
    if len(results) > 1:
        _require_identical_repeats(results, "results", diags)
    return diags


# --------------------------------------------------------------------------- cap-04


def _sigmoid(z: float) -> float:
    return 1.0 / (1.0 + math.exp(-z))


def check_cap04(case: dict[str, Any], results: list[dict[str, Any]]) -> Diags:
    diags: Diags = []
    res = results[0]
    payload = case["payload"]
    exp = case["expected"]
    got_rows = res.get("rows")
    if isinstance(got_rows, list):
        got_ids = [r.get("row_id") for r in got_rows if isinstance(r, dict)]
        missing = [r["row_id"] for r in exp["rows"] if r["row_id"] not in got_ids]
        if missing:
            diags.append(f"rows missing row_id(s) {missing} (cold-start rows must be retained with null features)")
    _diff("rows", exp["rows"], got_rows, diags)
    _diff("split", exp["split"], res.get("split"), diags)

    preds = res.get("predictions")
    if not isinstance(preds, dict):
        diags.append(f"predictions expected an object, got {_fmt(preds)}")
        return diags
    feature_by_row = {r["row_id"]: r["feature_value"] for r in exp["rows"]}
    weight = float(payload["model"]["weight"])
    bias = float(payload["model"]["bias"])
    impute = float(payload["impute_value"])
    expected_scores = []
    for row_id in exp["split"]["test"]:
        fv = feature_by_row[row_id]
        expected_scores.append(_sigmoid(weight * (impute if fv is None else float(fv)) + bias))
    run1, run2, onnx = preds.get("run1"), preds.get("run2"), preds.get("onnx")
    for name, series in (("run1", run1), ("run2", run2), ("onnx", onnx)):
        if not isinstance(series, list) or len(series) != len(expected_scores) or not all(_is_num(v) for v in series):
            diags.append(f"predictions.{name} must list {len(expected_scores)} finite scores aligned with split.test")
            return diags
    if run1 != run2:
        diags.append("predictions.run1 and predictions.run2 differ; reruns must be bit-identical")
    for idx, (want, got) in enumerate(zip(expected_scores, run1)):
        if abs(want - got) > 1e-9:
            diags.append(f"predictions.run1[{idx}] expected {want:.12f}, got {got}")
    atol = float(payload["onnx_atol"])
    for idx, (py_v, onnx_v) in enumerate(zip(run1, onnx)):
        if abs(py_v - onnx_v) > atol:
            diags.append(f"predictions.onnx[{idx}] deviates from run1 by {abs(py_v - onnx_v):.3g} > atol {atol:g}")
    return diags


# --------------------------------------------------------------------------- cap-05


def compute_psi(edges: list[float], baseline: list[float], current: list[float], eps: float) -> float:
    def proportions(values: list[float]) -> list[float]:
        counts = [0] * (len(edges) - 1)
        for v in values:
            idx = len(counts) - 1
            for b in range(len(counts)):
                if v < edges[b + 1]:
                    idx = b
                    break
            counts[idx] += 1
        total = max(len(values), 1)
        return [max(c / total, eps) for c in counts]

    base = proportions(baseline)
    cur = proportions(current)
    return sum((c - b) * math.log(c / b) for b, c in zip(base, cur))


def check_cap05(case: dict[str, Any], results: list[dict[str, Any]]) -> Diags:
    diags: Diags = []
    res = results[0]
    script = case["payload"]["script"]
    expected = case["expected"]["responses"]
    responses = res.get("responses")
    if not isinstance(responses, list) or len(responses) != len(script):
        return [f"responses must list one entry per script op ({len(script)}), got {_fmt(responses)}"]
    for idx, (op, want, got) in enumerate(zip(script, expected, responses)):
        label = f"responses[{idx}] ({op['op']})"
        if not isinstance(got, dict):
            diags.append(f"{label} expected an object")
            continue
        if "status" in want:
            if got.get("status") != want["status"]:
                diags.append(f"{label}.status expected {want['status']}, got {_fmt(got.get('status'))}")
        if "statuses" in want:
            statuses = got.get("statuses")
            if not isinstance(statuses, list) or len(statuses) != len(want["statuses"]):
                diags.append(f"{label}.statuses expected {len(want['statuses'])} codes, got {_fmt(statuses)}")
            else:
                for si, (w, g) in enumerate(zip(want["statuses"], statuses)):
                    ok = g in (429, 503) if w == "REJECT" else g == w
                    if not ok:
                        shown = "429 or 503 (backpressure)" if w == "REJECT" else str(w)
                        diags.append(f"{label}.statuses[{si}] expected {shown}, got {_fmt(g)}")
        if "completed" in want and got.get("completed") != want["completed"]:
            diags.append(f"{label}.completed expected {want['completed']}, got {_fmt(got.get('completed'))}")
        if op["op"] == "drift_check":
            psi = compute_psi(op["bin_edges"], op["baseline"], op["current"], float(op["epsilon"]))
            got_psi = got.get("psi")
            if not _is_num(got_psi) or abs(float(got_psi) - psi) > 1e-6:
                diags.append(f"{label}.psi expected {psi:.6f}, got {_fmt(got_psi)}")
            want_action = "alert" if psi > float(op["psi_threshold"]) else "none"
            if got.get("action") != want_action:
                diags.append(f"{label}.action expected {want_action!r}, got {_fmt(got.get('action'))}")
    return diags


# --------------------------------------------------------------------------- cap-06


def check_cap06(case: dict[str, Any], results: list[dict[str, Any]]) -> Diags:
    diags: Diags = []
    res = results[0]
    payload = case["payload"]
    dim = int(payload["dim"])
    top_k = int(payload["top_k"])
    max_retries = int(payload["max_retries"])
    doc_ids = [d["doc_id"] for d in payload["documents"]]

    embeddings = res.get("embeddings")
    if not isinstance(embeddings, dict) or sorted(embeddings) != sorted(doc_ids):
        diags.append(f"embeddings must map every doc_id {doc_ids}, got keys {_fmt(sorted(embeddings) if isinstance(embeddings, dict) else embeddings)}")
    else:
        for doc_id in doc_ids:
            vec = embeddings[doc_id]
            if not isinstance(vec, list) or len(vec) != dim or not all(_is_num(v) for v in vec):
                diags.append(f"embeddings.{doc_id} must be {dim} finite floats")
                continue
            norm = math.sqrt(sum(float(v) * float(v) for v in vec))
            if abs(norm - 1.0) > 1e-6:
                diags.append(f"embeddings.{doc_id} L2 norm expected 1.0 (+/-1e-6), got {norm:.6f}")

    answers = res.get("answers")
    queries = payload["queries"]
    if not isinstance(answers, list) or len(answers) != len(queries):
        diags.append(f"answers must list one entry per query ({len(queries)}), got {_fmt(answers)}")
    else:
        for q, ans in zip(queries, answers):
            label = f"answers[{q['query_id']}]"
            if not isinstance(ans, dict) or ans.get("query_id") != q["query_id"]:
                diags.append(f"{label} missing or out of order")
                continue
            failures = int(q.get("transient_failures", 0))
            want_attempts = min(failures, max_retries) + 1
            want_status = "ok" if failures <= max_retries else "failed"
            if ans.get("attempts") != want_attempts:
                diags.append(f"{label}.attempts expected {want_attempts} (bounded by max_retries={max_retries}), got {_fmt(ans.get('attempts'))}")
            if ans.get("status") != want_status:
                diags.append(f"{label}.status expected {want_status!r}, got {_fmt(ans.get('status'))}")
            retrieved = ans.get("retrieved")
            if (
                not isinstance(retrieved, list)
                or len(retrieved) != top_k
                or len(set(retrieved)) != top_k
                or any(r not in doc_ids for r in retrieved)
            ):
                diags.append(f"{label}.retrieved must list {top_k} distinct known doc_ids, got {_fmt(retrieved)}")
                continue
            citations = ans.get("citations")
            if not isinstance(citations, list):
                diags.append(f"{label}.citations expected a list")
                continue
            if not set(citations) <= set(retrieved):
                diags.append(f"{label}.citations {_fmt(citations)} must be a subset of retrieved {_fmt(retrieved)}")
            if want_status == "ok" and not citations:
                diags.append(f"{label}.citations must be non-empty for a successful answer")
            if want_status == "failed" and citations:
                diags.append(f"{label}.citations must be empty when generation failed")

    gate = res.get("gate")
    ev = payload["eval"]
    delta = float(ev["candidate"]) - float(ev["baseline"])
    regression = (float(ev["baseline"]) - float(ev["candidate"])) > float(ev["max_drop"])
    if not isinstance(gate, dict) or not _is_int(gate.get("exit_code")):
        diags.append(f"gate.exit_code must be an integer, got {_fmt(gate)}")
    else:
        if regression and gate["exit_code"] == 0:
            diags.append(f"gate.exit_code must be nonzero on induced metric regression (delta {delta:+.4f} beyond max_drop {ev['max_drop']})")
        if not regression and gate["exit_code"] != 0:
            diags.append(f"gate.exit_code must be 0 without regression (delta {delta:+.4f}), got {gate['exit_code']}")
        if not _is_num(gate.get("delta")) or abs(float(gate["delta"]) - delta) > 1e-9:
            diags.append(f"gate.delta expected {delta:.6f}, got {_fmt(gate.get('delta'))}")
    return diags


# --------------------------------------------------------------------------- cap-07


def compute_capacity(spec: dict[str, Any]) -> dict[str, Any]:
    concurrency = float(spec["peak_qps"]) * float(spec["p95_latency_ms"]) / 1000.0
    replicas = max(
        int(spec["min_replicas"]),
        math.ceil(concurrency * (1.0 + float(spec["headroom"])) / float(spec["per_replica_concurrency"])),
    )
    monthly = replicas * float(spec["cost_per_replica_hour"]) * 730.0
    return {"required_concurrency": concurrency, "replicas": replicas, "monthly_cost_usd": round(monthly, 2)}


def check_cap07(case: dict[str, Any], results: list[dict[str, Any]]) -> Diags:
    diags: Diags = []
    res = results[0]
    payload = case["payload"]
    exp = case["expected"]
    top_k = int(payload["top_k"])
    doc_ids = {d["doc_id"] for d in payload["documents"]}
    responses = res.get("responses")
    if not isinstance(responses, list) or len(responses) != len(exp["responses"]):
        diags.append(f"responses must list {len(exp['responses'])} entries, got {_fmt(responses)}")
    else:
        for want, got in zip(exp["responses"], responses):
            label = f"responses[{want['query_id']}]"
            _diff(label, want, got, diags)
            retrieved = got.get("retrieved") if isinstance(got, dict) else None
            if (
                not isinstance(retrieved, list)
                or len(retrieved) != top_k
                or len(set(retrieved)) != top_k
                or any(r not in doc_ids for r in retrieved)
            ):
                diags.append(f"{label}.retrieved must list {top_k} distinct known doc_ids, got {_fmt(retrieved)}")
    if "capacity" in payload:
        want_cap = compute_capacity(payload["capacity"])
        got_cap = res.get("capacity")
        if not isinstance(got_cap, dict):
            diags.append(f"capacity expected an object, got {_fmt(got_cap)}")
        else:
            _diff("capacity.replicas", want_cap["replicas"], got_cap.get("replicas"), diags)
            _diff("capacity.required_concurrency", want_cap["required_concurrency"], got_cap.get("required_concurrency"), diags, 1e-6)
            _diff("capacity.monthly_cost_usd", want_cap["monthly_cost_usd"], got_cap.get("monthly_cost_usd"), diags, 0.01)
    return diags


CHECKERS: dict[str, Callable[[dict[str, Any], list[dict[str, Any]]], Diags]] = {
    "cap-00": check_cap00,
    "cap-01": check_cap01,
    "cap-02": check_cap02,
    "cap-03": check_cap03,
    "cap-04": check_cap04,
    "cap-05": check_cap05,
    "cap-06": check_cap06,
    "cap-07": check_cap07,
}
