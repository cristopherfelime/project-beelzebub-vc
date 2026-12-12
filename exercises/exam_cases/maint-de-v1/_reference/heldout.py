"""Held-out harness for maint-de-v1 (never copied into learner workspaces)."""

import copy
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "_common"))
from harness import Recorder, use_target  # noqa: E402

SEED = 20261211
use_target()
from service.pipeline import process  # noqa: E402
from service.watermark import initial_state  # noqa: E402


def ids(events):
    return [e["id"] for e in events]


def run_batches(batches):
    state = initial_state()
    out = []
    for batch in batches:
        accepted, state = process(copy.deepcopy(batch), state)
        out.append(ids(accepted))
    return out, state


rec = Recorder()

rec.eq("core", lambda: run_batches([[{"id": "a", "ts": 100}], [{"id": "b", "ts": 100}]])[0], [["a"], ["b"]])
rec.eq(
    "core",
    lambda: run_batches([[{"id": "a", "ts": 100}, {"id": "b", "ts": 100}], [{"id": "a", "ts": 100}, {"id": "b", "ts": 100}]])[0],
    [["a", "b"], []],
)
rec.eq(
    "core",
    lambda: run_batches([[{"id": "a", "ts": 5}], [{"id": "b", "ts": 5}], [{"id": "c", "ts": 5}, {"id": "a", "ts": 5}]])[1],
    {"watermark": 5, "boundary_ids": ["a", "b", "c"]},
)


def chunked_equals_oneshot(seed):
    rng = random.Random(seed)
    events = [{"id": f"e{i}", "ts": rng.choice([10, 10, 11, 12, 12, 12, 15, 20]), "value": i} for i in range(30)]
    events.sort(key=lambda e: e["ts"])
    batches, i = [], 0
    while i < len(events):
        step = rng.randrange(1, 6)
        batches.append(events[i:i + step])
        i += step
    got = [x for batch in run_batches(batches)[0] for x in batch]
    return sorted(got) == sorted(e["id"] for e in events) and len(got) == len(set(got))


for k in range(4):
    rec.flag("core", chunked_equals_oneshot(SEED + k))

rec.eq("edge", lambda: run_batches([[{"id": "a", "ts": 10}], [{"id": "late", "ts": 3}]])[0], [["a"], []])
rec.eq("edge", lambda: run_batches([[{"id": "a", "ts": 1}, {"id": "b"}, None, {"id": "c", "ts": "nope"}]])[0], [["a"]])
rec.eq("edge", lambda: run_batches([[{"id": "a", "ts": 7}, {"id": "a", "ts": 7}, {"id": "b", "ts": 7}]])[0], [["a", "b"]])
rec.eq("edge", lambda: process([], {"watermark": 4, "boundary_ids": ["q"]})[1], {"watermark": 4, "boundary_ids": ["q"]})
rec.eq(
    "edge",
    lambda: run_batches([[{"id": "a", "ts": 100}], [{"id": "b", "ts": "1970-01-01T00:01:40Z"}]])[0],
    [["a"], ["b"]],
)


def state_not_mutated():
    state = {"watermark": 5, "boundary_ids": ["x"]}
    before = copy.deepcopy(state)
    process([{"id": "y", "ts": 5}, {"id": "z", "ts": 9}], state)
    return state == before


rec.flag("edge", state_not_mutated())
rec.eq("edge", lambda: process([{"id": "a", "ts": 0}], None)[1], {"watermark": 0, "boundary_ids": ["a"]})
rec.emit()
