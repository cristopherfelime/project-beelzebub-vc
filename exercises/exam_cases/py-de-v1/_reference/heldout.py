"""Held-out harness for py-de-v1 (never copied into learner workspaces)."""

import copy
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "_common"))
from harness import Recorder, load_reference, use_target  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SEED = 20261201

ref = load_reference("exam_ref_solution", os.path.join(HERE, "patched", "solution.py"))
use_target()
import solution  # noqa: E402


def make_scenario(rng):
    refs = [f"TX-{rng.randrange(1, 60):04d}" for _ in range(24)]
    ledger, bank = [], []

    def mess(text):
        return rng.choice([text, text.lower(), f" {text} ", text.upper()])

    for r in sorted(set(refs)):
        total = rng.randrange(-5000, 20000)
        cuts = sorted(rng.randrange(-3000, 3000) for _ in range(rng.randrange(0, 3)))
        parts, prev = [], 0
        for c in cuts:
            parts.append(c)
            prev += c
        parts.append(total - prev)
        for p in parts:
            ledger.append({"ref": mess(r), "amount_cents": p, "memo": "x"})
        roll = rng.random()
        if roll < 0.7:
            bank.append({"ref": mess(r), "amount_cents": total})
        elif roll < 0.85:
            bank.append({"ref": mess(r), "amount_cents": total + rng.choice([-7, 1, 250])})
    for i in range(4):
        bank.append({"ref": f"BANK-{rng.randrange(100)}-{i}", "amount_cents": rng.randrange(1, 900)})
    junk = [None, 5, {"amount_cents": 3}, {"ref": "", "amount_cents": 3}, {"ref": "J", "amount_cents": 1.5},
            {"ref": "J", "amount_cents": True}, {"ref": 7, "amount_cents": 3}, {"ref": "J"}]
    for _ in range(3):
        ledger.insert(rng.randrange(len(ledger) + 1), rng.choice(junk))
        bank.insert(rng.randrange(len(bank) + 1), rng.choice(junk))
    rng.shuffle(ledger)
    rng.shuffle(bank)
    return ledger, bank


def call(fn, ledger, bank):
    return lambda: fn(copy.deepcopy(ledger), copy.deepcopy(bank))


rec = Recorder()
for i in range(6):
    ledger, bank = make_scenario(random.Random(SEED + i))
    rec.eq("core", call(solution.reconcile, ledger, bank), ref.reconcile(copy.deepcopy(ledger), copy.deepcopy(bank)))

rec.eq(
    "core",
    lambda: solution.reconcile(
        [{"ref": "a", "amount_cents": 100}, {"ref": "A", "amount_cents": -40}, {"ref": "b", "amount_cents": 5}],
        [{"ref": " A ", "amount_cents": 60}, {"ref": "c", "amount_cents": 9}],
    ),
    {
        "matched": ["A"],
        "amount_mismatch": [],
        "missing_in_bank": ["B"],
        "missing_in_ledger": ["C"],
        "rejected": [],
    },
)

EMPTY = {"matched": [], "amount_mismatch": [], "missing_in_bank": [], "missing_in_ledger": [], "rejected": []}
rec.eq("edge", lambda: solution.reconcile([], []), EMPTY)
rec.eq(
    "edge",
    lambda: solution.reconcile([{"ref": "x", "amount_cents": 0}, {"ref": "X", "amount_cents": 0}], [{"ref": "X", "amount_cents": 0}]),
    {**EMPTY, "matched": ["X"]},
)
rec.eq(
    "edge",
    lambda: solution.reconcile(
        [{"ref": "r", "amount_cents": 10}, "bad", {"ref": "r", "amount_cents": 1.0}],
        [{"amount_cents": 3}, {"ref": "r", "amount_cents": False}, {"ref": "r", "amount_cents": 10}],
    ),
    {
        **EMPTY,
        "matched": ["R"],
        "rejected": [
            {"source": "ledger", "index": 1, "reason": "malformed_row"},
            {"source": "ledger", "index": 2, "reason": "bad_amount"},
            {"source": "bank", "index": 0, "reason": "missing_ref"},
            {"source": "bank", "index": 1, "reason": "bad_amount"},
        ],
    },
)
rec.eq(
    "edge",
    lambda: solution.reconcile([{"ref": "n", "amount_cents": -250}], [{"ref": "N", "amount_cents": -100}]),
    {**EMPTY, "amount_mismatch": [{"ref": "N", "ledger_cents": -250, "bank_cents": -100, "delta_cents": 150}]},
)


def not_mutated():
    ledger = [{"ref": " a ", "amount_cents": 1}, {"ref": "a", "amount_cents": 2}]
    bank = [{"ref": "A", "amount_cents": 3}]
    before = copy.deepcopy((ledger, bank))
    solution.reconcile(ledger, bank)
    return (ledger, bank) == before


rec.flag("edge", not_mutated())
ledger, bank = make_scenario(random.Random(SEED + 99))
rec.eq("edge", call(solution.reconcile, ledger, bank), ref.reconcile(copy.deepcopy(ledger), copy.deepcopy(bank)))
rec.emit()
