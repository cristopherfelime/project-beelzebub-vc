from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import sys
from types import ModuleType

import pytest


def _load_module(unique_name: str, file_path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(unique_name, file_path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[unique_name] = module
    spec.loader.exec_module(module)
    return module


_BASE_DIR = Path(__file__).resolve().parent
_TARGET = os.environ.get("BEELZEBUB_TARGET", "solutions").strip().lower()
if _TARGET not in {"solutions", "practice"}:
    raise ValueError(f"Unsupported BEELZEBUB_TARGET={_TARGET!r}; expected 'solutions' or 'practice'.")

starter = _load_module("_beelzebub_dsa_starter", _BASE_DIR / "starter" / "problems.py")
if _TARGET == "practice":
    _target_path = _BASE_DIR / ".practice" / "problems.py"
    if not _target_path.is_file():
        raise FileNotFoundError(
            f"Practice file missing at {_target_path}. Run: exercises/python/.venv/bin/python exercises/kata.py reset dsa"
        )
    solutions = _load_module("_beelzebub_dsa_practice", _target_path)
else:
    solutions = _load_module("_beelzebub_dsa_solutions", _BASE_DIR / "solutions" / "problems.py")


def test_01_top_k_frequent_keys() -> None:
    keys = ["kafka", "spark", "kafka", "flink", "spark", "rust", "kafka", "go", "go"]
    assert solutions.top_k_frequent_keys(keys, 3) == [
        ("kafka", 3),
        ("go", 2),
        ("spark", 2),
    ]
    assert solutions.top_k_frequent_keys(keys, 0) == []


def test_02_merge_session_intervals() -> None:
    intervals = [(10, 20), (22, 30), (50, 60), (15, 25)]
    assert solutions.merge_session_intervals(intervals, max_gap=0) == [(10, 30), (50, 60)]
    assert solutions.merge_session_intervals([(1, 5), (8, 12), (20, 25)], max_gap=3) == [
        (1, 12),
        (20, 25),
    ]


def test_03_dag_topological_sort() -> None:
    order = solutions.dag_topological_sort(
        ["extract", "validate", "enrich", "load"],
        [("extract", "validate"), ("extract", "enrich"), ("validate", "load"), ("enrich", "load")],
    )
    assert order == ["extract", "enrich", "validate", "load"]

    with pytest.raises(ValueError, match="cycle"):
        solutions.dag_topological_sort(["a", "b"], [("a", "b"), ("b", "a")])


def test_04_bounded_ttl_cache() -> None:
    now = 0.0
    cache = solutions.BoundedTTLCache[str, int](capacity=2, default_ttl_s=5.0, clock_fn=lambda: now)
    cache.put("a", 1)
    cache.put("b", 2)
    assert cache.get("a") == 1  # promotes "a"
    cache.put("c", 3)           # evicts "b"
    assert cache.get("b") is None
    assert len(cache) == 2

    now = 5.0  # TTL expires
    assert cache.get("a") is None
    assert len(cache) == 0


def test_05_consistent_hash_ring() -> None:
    ring = solutions.ConsistentHashRing(["shard-1", "shard-2", "shard-3"], virtual_nodes=50)
    owner = ring.get_node("merchant-42")
    assert owner in {"shard-1", "shard-2", "shard-3"}
    replicas = ring.get_nodes("merchant-42", 2)
    assert len(replicas) == 2 and len(set(replicas)) == 2
    ring.remove_node("shard-3")
    assert ring.get_node("merchant-42") in {"shard-1", "shard-2"}


def test_06_sliding_window_rate_limiter() -> None:
    now = 10.0
    limiter = solutions.SlidingWindowRateLimiter(max_requests=2, window_s=5.0, clock_fn=lambda: now)
    assert limiter.allow("u1") is True
    assert limiter.allow("u1") is True
    assert limiter.allow("u1") is False
    assert limiter.remaining("u1") == 0
    now = 15.0  # first request at t=10.0 expires at window_s=5.0
    assert limiter.remaining("u1") == 2
    assert limiter.allow("u1") is True


def test_07_k_way_merge_sorted_runs() -> None:
    runs = [
        [(1, "a"), (4, "d"), (9, "i")],
        [(1, "x"), (2, "b"), (7, "g")],
        [],
        [(3, "c"), (5, "e")],
    ]
    merged = solutions.k_way_merge_sorted_runs(runs, key=lambda pair: pair[0])
    assert [x[0] for x in merged] == [1, 1, 2, 3, 4, 5, 7, 9]


def test_08_simple_bloom_filter() -> None:
    bf = solutions.SimpleBloomFilter(size_bits=512, num_hashes=4)
    inserted = [f"evt-{i}" for i in range(40)]
    for item in inserted:
        bf.add(item)
    assert bf.bit_count() > 0
    for item in inserted:
        assert item in bf  # zero false negatives guaranteed


def test_09_prefix_route_trie() -> None:
    trie = solutions.PrefixRouteTrie()
    trie.insert("/api", "gateway")
    trie.insert("/api/v1/orders", "orders-svc")
    trie.insert("/api/v1/payments", "payments-svc")
    assert trie.longest_prefix_match("/api/v1/orders/123") == ("/api/v1/orders", "orders-svc")
    assert trie.longest_prefix_match("/api/v2/users") == ("/api", "gateway")
    assert trie.longest_prefix_match("/health") is None
    assert trie.keys_with_prefix("/api/v1") == ["/api/v1/orders", "/api/v1/payments"]


def test_10_running_median() -> None:
    rm = solutions.RunningMedian()
    with pytest.raises(ValueError):
        rm.median()
    for val, expected in [(5.0, 5.0), (15.0, 10.0), (1.0, 5.0), (3.0, 4.0)]:
        rm.add(val)
        assert rm.median() == pytest.approx(expected)
    assert len(rm) == 4


def test_11_weighted_router() -> None:
    draws = iter([0.05, 0.25, 0.85])
    router = solutions.WeightedRouter({"canary": 0.2, "primary": 0.8}, rng_fn=lambda: next(draws))
    assert router.pick() == "canary"
    assert router.pick() == "primary"
    assert router.pick() == "primary"


def test_12_reservoir_sample() -> None:
    data = list(range(100))
    s1 = solutions.reservoir_sample(data, 10, seed=42)
    s2 = solutions.reservoir_sample(data, 10, seed=42)
    assert s1 == s2
    assert len(s1) == 10 and len(set(s1)) == 10
    assert solutions.reservoir_sample([1, 2], 5, seed=1) == [1, 2]


def test_13_mini_bm25_index() -> None:
    idx = solutions.MiniBM25Index()
    idx.add_document("d1", "kafka consumer lag partition rebalance")
    idx.add_document("d2", "postgres vacuum bloat index scan")
    idx.add_document("d3", "kafka streams watermark kafka consumer")
    hits = idx.search("kafka consumer", top_k=2)
    assert [doc_id for doc_id, _score in hits] == ["d3", "d1"]
    assert hits[0][1] > hits[1][1] > 0


def test_14_reciprocal_rank_fusion() -> None:
    fused = solutions.reciprocal_rank_fusion(
        [["d1", "d2", "d1"], ["d2", "d3"]],
        k=60,
    )
    scores = dict(fused)
    assert scores["d2"] == pytest.approx(1 / 62 + 1 / 61)
    assert scores["d1"] == pytest.approx(1 / 61)
    assert fused[0][0] == "d2"


def test_15_levenshtein_distance() -> None:
    assert solutions.levenshtein_distance("kitten", "sitting") == 3
    assert solutions.levenshtein_distance("", "abc") == 3
    assert solutions.levenshtein_distance("same", "same") == 0


def test_16_entity_resolution_clusters() -> None:
    clusters = solutions.entity_resolution_clusters(
        ["r1", "r2", "r3", "r4", "r5"],
        [("r3", "r1"), ("r2", "r4"), ("r1", "r5")],
    )
    assert clusters == [["r1", "r3", "r5"], ["r2", "r4"]]


def test_17_schedule_max_profit_jobs() -> None:
    jobs = [(1, 3, 50), (2, 5, 20), (4, 6, 60), (6, 9, 40)]
    max_profit, selected = solutions.schedule_max_profit_jobs(jobs)
    assert max_profit == 150
    assert selected == [(1, 3, 50), (4, 6, 60), (6, 9, 40)]


def test_18_circular_ring_buffer() -> None:
    rb = solutions.CircularRingBuffer[str](capacity=2, overwrite=False)
    assert rb.is_empty() is True
    assert rb.push("a") is True
    assert rb.push("b") is True
    assert rb.is_full() is True
    assert rb.push("c") is False
    assert rb.peek() == "a"
    assert rb.pop() == "a"
    assert rb.to_list() == ["b"]

    rb_over = solutions.CircularRingBuffer[int](capacity=2, overwrite=True)
    for x in (1, 2, 3):
        assert rb_over.push(x) is True
    assert rb_over.to_list() == [2, 3]


def test_19_asof_binary_search() -> None:
    series = [(10, "a"), (25, "b"), (50, "c")]
    assert solutions.asof_binary_search(series, 5) is None
    assert solutions.asof_binary_search(series, 25) == (25, "b")
    assert solutions.asof_binary_search(series, 40) == (25, "b")
    assert solutions.asof_binary_search(series, 40, max_staleness=10) is None
    assert solutions.asof_binary_search(series, 40, max_staleness=15) == (25, "b")


def test_20_detect_deadlock_wait_graph() -> None:
    acyclic = {"t1": ["t2"], "t2": ["t3"], "t3": []}
    assert solutions.detect_deadlock_wait_graph(acyclic) is None

    deadlocked = {"t1": ["t2"], "t2": ["t3"], "t3": ["t1"]}
    cycle = solutions.detect_deadlock_wait_graph(deadlocked)
    assert cycle == ["t1", "t2", "t3", "t1"]


@pytest.mark.skipif(_TARGET == "practice", reason="Starter stub check runs only against default solutions target")
def test_all_20_starter_katas_raise_not_implemented() -> None:
    with pytest.raises(NotImplementedError):
        starter.top_k_frequent_keys(["a"], 1)
    with pytest.raises(NotImplementedError):
        starter.merge_session_intervals([(1, 2)])
    with pytest.raises(NotImplementedError):
        starter.dag_topological_sort(["a"], [])
    with pytest.raises(NotImplementedError):
        starter.BoundedTTLCache(2, 1.0)
    with pytest.raises(NotImplementedError):
        starter.ConsistentHashRing(["n1"])
    with pytest.raises(NotImplementedError):
        starter.SlidingWindowRateLimiter(2, 1.0)
    with pytest.raises(NotImplementedError):
        starter.k_way_merge_sorted_runs([[1]])
    with pytest.raises(NotImplementedError):
        starter.SimpleBloomFilter()
    with pytest.raises(NotImplementedError):
        starter.PrefixRouteTrie()
    with pytest.raises(NotImplementedError):
        starter.RunningMedian()
    with pytest.raises(NotImplementedError):
        starter.WeightedRouter({"a": 1.0})
    with pytest.raises(NotImplementedError):
        starter.reservoir_sample([1], 1)
    with pytest.raises(NotImplementedError):
        starter.MiniBM25Index()
    with pytest.raises(NotImplementedError):
        starter.reciprocal_rank_fusion([["a"]])
    with pytest.raises(NotImplementedError):
        starter.levenshtein_distance("a", "b")
    with pytest.raises(NotImplementedError):
        starter.entity_resolution_clusters(["a"], [])
    with pytest.raises(NotImplementedError):
        starter.schedule_max_profit_jobs([(0, 1, 1)])
    with pytest.raises(NotImplementedError):
        starter.CircularRingBuffer(2)
    with pytest.raises(NotImplementedError):
        starter.asof_binary_search([(1, "x")], 1)
    with pytest.raises(NotImplementedError):
        starter.detect_deadlock_wait_graph({"a": []})
