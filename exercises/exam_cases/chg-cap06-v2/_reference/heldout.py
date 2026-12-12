"""Held-out harness for chg-cap06-v2 (never copied into learner workspaces)."""

import copy
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "_common"))
from harness import Recorder, use_target  # noqa: E402

SEED = 20261222
use_target()
from gate.promote import evaluate_candidate  # noqa: E402


def card(model_id, auc, **slices):
    return {"model_id": model_id, "auc": auc, "slices": slices}


def oracle(cand, champ, min_gain=0.005, max_drop=0.02):
    gain = round(cand["auc"] - champ["auc"], 6)
    blocked = sorted(
        n for n, v in champ["slices"].items() if n not in cand["slices"] or round(v - cand["slices"][n], 6) > max_drop
    )
    return {"model_id": cand["model_id"], "gain": gain, "promote": gain >= min_gain and not blocked, "blocked_slices": blocked}


rec = Recorder()
rec.eq("core", lambda: evaluate_candidate(card("c", 0.96, a=0.60), card("p", 0.90, a=0.75)),
       {"model_id": "c", "gain": 0.06, "promote": False, "blocked_slices": ["a"]})
rec.eq("core", lambda: evaluate_candidate(card("c", 0.93, a=0.78), card("p", 0.90, a=0.80))["blocked_slices"], [])
rec.eq("core", lambda: evaluate_candidate(card("c", 0.93, a=0.779), card("p", 0.90, a=0.80))["blocked_slices"], ["a"])
rec.eq("core", lambda: evaluate_candidate(card("c", 0.93, z=0.9), card("p", 0.90, z=0.9, m=0.4, b=0.4))["blocked_slices"], ["b", "m"])
rec.eq("core", lambda: evaluate_candidate(card("c", 0.93, a=0.5), card("p", 0.90, a=0.6), max_slice_drop=0.1)["promote"], True)
rec.eq("core", lambda: evaluate_candidate(card("c", 0.93, a=0.5), card("p", 0.90, a=0.6), max_slice_drop=0.05)["promote"], False)
for k in range(4):
    rng = random.Random(SEED + k)
    names = ["eu", "us", "apac", "latam", "mea"]
    champ = card("p", round(rng.uniform(0.6, 0.9), 4), **{n: round(rng.uniform(0.5, 0.95), 3) for n in rng.sample(names, 4)})
    cand = card("c", round(rng.uniform(0.6, 0.95), 4), **{n: round(rng.uniform(0.5, 0.95), 3) for n in rng.sample(names, 4)})
    rec.eq("core", lambda cand=cand, champ=champ: evaluate_candidate(copy.deepcopy(cand), copy.deepcopy(champ)), oracle(cand, champ))

rec.eq("edge", lambda: evaluate_candidate(card("c", 0.902), card("p", 0.90))["promote"], False)
rec.eq("edge", lambda: evaluate_candidate(card("c", 0.905), card("p", 0.90))["promote"], True)
rec.eq("edge", lambda: evaluate_candidate(card("c", 0.91, new=0.1), card("p", 0.90))["blocked_slices"], [])
rec.raises("edge", lambda: evaluate_candidate({"model_id": "c", "auc": 2}, card("p", 0.9)), ValueError)
rec.raises("edge", lambda: evaluate_candidate(card("c", 0.9), "nope"), ValueError)
rec.eq("edge", lambda: evaluate_candidate({"model_id": "c", "auc": 0.95}, {"model_id": "p", "auc": 0.9})["blocked_slices"], [])
rec.eq("edge", lambda: evaluate_candidate(card("c", 0.9234567), card("p", 0.9))["gain"], 0.023457)
rec.eq("edge", lambda: evaluate_candidate(card("c", 0.95), card("p", 0.9), min_gain=0.1)["promote"], False)


def not_mutated():
    cand, champ = card("c", 0.95, a=0.5), card("p", 0.9, a=0.6)
    before = copy.deepcopy((cand, champ))
    evaluate_candidate(cand, champ)
    return (cand, champ) == before


rec.flag("edge", not_mutated())
rec.emit()
