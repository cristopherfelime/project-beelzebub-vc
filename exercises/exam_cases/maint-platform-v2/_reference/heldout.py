"""Held-out harness for maint-platform-v2 (never copied into learner workspaces)."""

import copy
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "_common"))
from harness import Recorder, use_target  # noqa: E402

SEED = 20261212
use_target()
from rollout.engine import evaluate_rollout  # noqa: E402
from rollout.gate import decide  # noqa: E402
from rollout.policy import load_policy  # noqa: E402


def st(name, requests, errors):
    return {"name": name, "requests": requests, "errors": errors}


def oracle_decide(stage, policy):
    if stage["requests"] < policy["min_requests"]:
        return "hold"
    rate = stage["errors"] / stage["requests"] if stage["requests"] else 0.0
    if rate >= policy["max_error_rate"]:
        return "rollback"
    if rate >= policy["warn_error_rate"]:
        return "hold"
    return "promote"


def oracle_rollout(stages, overrides=None):
    policy = load_policy(overrides)
    verdicts = []
    for stage in stages:
        verdict = oracle_decide(stage, policy)
        verdicts.append({"stage": stage["name"], "verdict": verdict})
        if verdict != "promote":
            return {"decision": verdict, "stopped_at": stage["name"], "verdicts": verdicts}
    return {"decision": "promote", "stopped_at": None, "verdicts": verdicts}


rec = Recorder()
P = load_policy()
rec.eq("core", lambda: decide(st("c", 0, 0), P), "hold")
rec.eq("core", lambda: [decide(st("c", 99, 0), P), decide(st("c", 100, 0), P)], ["hold", "promote"])
rec.eq("core", lambda: decide(st("c", 20, 15), P), "hold")
rec.eq("core", lambda: evaluate_rollout([st("s1", 1000, 0), st("s2", 40, 0), st("s3", 9000, 0)])["stopped_at"], "s2")
rec.eq(
    "core",
    lambda: [decide(st("c", 10, 0), load_policy({"min_requests": 10})), decide(st("c", 9, 0), load_policy({"min_requests": 10}))],
    ["promote", "hold"],
)
for k in range(4):
    rng = random.Random(SEED + k)
    stages = []
    for i in range(rng.randrange(1, 6)):
        requests = rng.choice([0, 3, 50, 99, 100, 101, 400, 5000])
        stages.append(st(f"s{i}", requests, rng.randrange(0, requests // 10 + 1) if requests else 0))
    overrides = rng.choice([None, {"min_requests": rng.choice([0, 1, 50, 400])}])
    rec.eq("core", lambda stages=stages, overrides=overrides: evaluate_rollout(copy.deepcopy(stages), overrides), oracle_rollout(stages, overrides))

rec.eq("edge", lambda: [decide(st("c", 1000, 19), P), decide(st("c", 1000, 20), P), decide(st("c", 1000, 50), P)], ["promote", "hold", "rollback"])
rec.eq("edge", lambda: evaluate_rollout([]), {"decision": "promote", "stopped_at": None, "verdicts": []})
rec.raises("edge", lambda: evaluate_rollout([st("bad", 5, 9)]), ValueError)
rec.raises("edge", lambda: evaluate_rollout([st("x", 500, 0)], {"nope": 1}), ValueError)
rec.eq("edge", lambda: decide(st("c", 0, 0), load_policy({"min_requests": 0})), "promote")
rec.eq("edge", lambda: evaluate_rollout([st("a", 500, 0), st("b", 1000, 90)])["decision"], "rollback")


def not_mutated():
    stages = [st("a", 500, 0), st("b", 3, 0)]
    before = copy.deepcopy(stages)
    evaluate_rollout(stages)
    return stages == before


rec.flag("edge", not_mutated())
rec.emit()
