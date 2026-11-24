from __future__ import annotations

from bisect import bisect_left, bisect_right
from collections import Counter, OrderedDict, defaultdict, deque
from collections.abc import Callable, Iterable, Mapping, Sequence
import hashlib
import heapq
import math
import random
import re
import time
from typing import Any


class _ReverseStr:
    """Wrapper inverting string comparison for min-heap tie breaking."""

    __slots__ = ("value",)

    def __init__(self, value: str) -> None:
        self.value = value

    def __lt__(self, other: _ReverseStr) -> bool:
        return self.value > other.value

    def __eq__(self, other: object) -> bool:
        return isinstance(other, _ReverseStr) and self.value == other.value


# 1. top_k_frequent_keys
def top_k_frequent_keys(keys: Iterable[str], k: int) -> list[tuple[str, int]]:
    """Return top-k (key, count) pairs in O(N + U log K) ordered by (-count, key)."""
    if k < 0:
        raise ValueError("k must be >= 0")
    if k == 0:
        return []

    counts = Counter(keys)
    min_heap: list[tuple[int, _ReverseStr, str]] = []
    for key, count in counts.items():
        entry = (count, _ReverseStr(key), key)
        if len(min_heap) < k:
            heapq.heappush(min_heap, entry)
        elif entry > min_heap[0]:
            heapq.heapreplace(min_heap, entry)

    result = [(key, count) for count, _rev, key in min_heap]
    result.sort(key=lambda item: (-item[1], item[0]))
    return result


# 2. merge_session_intervals
def merge_session_intervals(
    intervals: Iterable[tuple[int, int]],
    max_gap: int = 0,
) -> list[tuple[int, int]]:
    """Merge overlapping or within-max_gap [start, end] session intervals."""
    if max_gap < 0:
        raise ValueError("max_gap must be >= 0")

    sorted_intervals = sorted(intervals)
    for start, end in sorted_intervals:
        if start > end:
            raise ValueError(f"invalid interval ({start}, {end}): start > end")

    if not sorted_intervals:
        return []

    merged: list[tuple[int, int]] = [sorted_intervals[0]]
    for start, end in sorted_intervals[1:]:
        prev_start, prev_end = merged[-1]
        if start <= prev_end + max_gap:
            merged[-1] = (prev_start, max(prev_end, end))
        else:
            merged.append((start, end))
    return merged


# 3. dag_topological_sort
def dag_topological_sort(
    nodes: Iterable[str],
    edges: Iterable[tuple[str, str]],
) -> list[str]:
    """Deterministic lexicographical Kahn topological sort; raise ValueError on cycle."""
    node_set = set(nodes)
    adj: dict[str, list[str]] = {n: [] for n in node_set}
    indegree: dict[str, int] = {n: 0 for n in node_set}

    for u, v in edges:
        if u not in node_set or v not in node_set:
            raise ValueError(f"edge ({u!r}, {v!r}) references unknown node")
        adj[u].append(v)
        indegree[v] += 1

    ready = [n for n, deg in indegree.items() if deg == 0]
    heapq.heapify(ready)

    order: list[str] = []
    while ready:
        cur = heapq.heappop(ready)
        order.append(cur)
        for nxt in adj[cur]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                heapq.heappush(ready, nxt)

    if len(order) != len(node_set):
        raise ValueError("cycle detected in DAG")
    return order


# 4. BoundedTTLCache
class BoundedTTLCache[K, V]:
    """O(1) bounded LRU cache with per-entry TTL expiration and injectable clock."""

    def __init__(
        self,
        capacity: int,
        default_ttl_s: float,
        clock_fn: Callable[[], float] = time.monotonic,
    ) -> None:
        if capacity <= 0:
            raise ValueError("capacity must be > 0")
        if default_ttl_s <= 0:
            raise ValueError("default_ttl_s must be > 0")
        self._capacity = capacity
        self._default_ttl_s = default_ttl_s
        self._clock = clock_fn
        self._entries: OrderedDict[K, tuple[V, float]] = OrderedDict()

    def _purge_expired(self, now: float) -> None:
        expired = [k for k, (_val, exp) in self._entries.items() if now >= exp]
        for k in expired:
            del self._entries[k]

    def get(self, key: K) -> V | None:
        now = self._clock()
        item = self._entries.get(key)
        if item is None:
            return None
        value, expires_at = item
        if now >= expires_at:
            del self._entries[key]
            return None
        self._entries.move_to_end(key)
        return value

    def put(self, key: K, value: V, ttl_s: float | None = None) -> None:
        effective_ttl = self._default_ttl_s if ttl_s is None else ttl_s
        if effective_ttl <= 0:
            raise ValueError("ttl_s must be > 0")
        now = self._clock()
        self._purge_expired(now)

        if key in self._entries:
            self._entries.move_to_end(key)
        elif len(self._entries) >= self._capacity:
            self._entries.popitem(last=False)

        self._entries[key] = (value, now + effective_ttl)

    def delete(self, key: K) -> bool:
        return self._entries.pop(key, None) is not None

    def __len__(self) -> int:
        self._purge_expired(self._clock())
        return len(self._entries)


# 5. ConsistentHashRing
class ConsistentHashRing:
    """Virtual-node consistent hash ring for distributed sharding."""

    def __init__(self, nodes: Iterable[str] = (), virtual_nodes: int = 100) -> None:
        if virtual_nodes <= 0:
            raise ValueError("virtual_nodes must be > 0")
        self._virtual_nodes = virtual_nodes
        self._ring_hashes: list[int] = []
        self._ring_nodes: dict[int, str] = {}
        self._physical_nodes: set[str] = set()
        for node in nodes:
            self.add_node(node)

    @staticmethod
    def _hash(value: str) -> int:
        return int.from_bytes(
            hashlib.blake2b(value.encode("utf-8"), digest_size=8).digest(),
            "big",
        )

    def add_node(self, node: str) -> None:
        if node in self._physical_nodes:
            return
        self._physical_nodes.add(node)
        for vnode in range(self._virtual_nodes):
            token = self._hash(f"{node}#vn{vnode}")
            while token in self._ring_nodes:
                token = (token + 1) & 0xFFFFFFFFFFFFFFFF
            self._ring_nodes[token] = node
        self._ring_hashes = sorted(self._ring_nodes.keys())

    def remove_node(self, node: str) -> None:
        if node not in self._physical_nodes:
            return
        self._physical_nodes.remove(node)
        for h in [h for h, owner in self._ring_nodes.items() if owner == node]:
            del self._ring_nodes[h]
        self._ring_hashes = sorted(self._ring_nodes.keys())

    def get_node(self, key: str) -> str:
        if not self._ring_hashes:
            raise LookupError("consistent hash ring has no nodes")
        idx = bisect_left(self._ring_hashes, self._hash(key))
        if idx == len(self._ring_hashes):
            idx = 0
        return self._ring_nodes[self._ring_hashes[idx]]

    def get_nodes(self, key: str, count: int) -> list[str]:
        if count <= 0 or not self._ring_hashes:
            return []
        target = min(count, len(self._physical_nodes))
        start_idx = bisect_left(self._ring_hashes, self._hash(key))
        out: list[str] = []
        seen: set[str] = set()
        n = len(self._ring_hashes)
        for offset in range(n):
            node = self._ring_nodes[self._ring_hashes[(start_idx + offset) % n]]
            if node not in seen:
                seen.add(node)
                out.append(node)
                if len(out) == target:
                    break
        return out


# 6. SlidingWindowRateLimiter
class SlidingWindowRateLimiter:
    """Per-key sliding window log rate limiter with injectable monotonic clock."""

    def __init__(
        self,
        max_requests: int,
        window_s: float,
        clock_fn: Callable[[], float] = time.monotonic,
    ) -> None:
        if max_requests <= 0:
            raise ValueError("max_requests must be > 0")
        if window_s <= 0:
            raise ValueError("window_s must be > 0")
        self._max_requests = max_requests
        self._window_s = window_s
        self._clock = clock_fn
        self._logs: dict[str, deque[float]] = defaultdict(deque)

    def _evict_stale(self, key: str, now: float) -> deque[float]:
        q = self._logs[key]
        cutoff = now - self._window_s
        while q and q[0] <= cutoff:
            q.popleft()
        return q

    def allow(self, key: str) -> bool:
        now = self._clock()
        q = self._evict_stale(key, now)
        if len(q) >= self._max_requests:
            return False
        q.append(now)
        return True

    def remaining(self, key: str) -> int:
        now = self._clock()
        q = self._evict_stale(key, now)
        return max(0, self._max_requests - len(q))


# 7. k_way_merge_sorted_runs
def k_way_merge_sorted_runs[T](
    runs: Sequence[Iterable[T]],
    *,
    key: Callable[[T], Any] | None = None,
) -> list[T]:
    """Merge k pre-sorted runs in O(N log K) using a min-heap."""
    heap: list[tuple[Any, int, int, T, Any]] = []
    seq = 0
    for run_idx, run in enumerate(runs):
        it = iter(run)
        try:
            first = next(it)
        except StopIteration:
            continue
        sort_key = key(first) if key is not None else first
        heap.append((sort_key, run_idx, seq, first, it))
        seq += 1

    heapq.heapify(heap)
    merged: list[T] = []
    while heap:
        _k, run_idx, _seq, item, it = heapq.heappop(heap)
        merged.append(item)
        try:
            nxt = next(it)
        except StopIteration:
            continue
        sort_key = key(nxt) if key is not None else nxt
        heapq.heappush(heap, (sort_key, run_idx, seq, nxt, it))
        seq += 1

    return merged


# 8. SimpleBloomFilter
class SimpleBloomFilter:
    """Bitset Bloom filter using double hashing (zero false negatives)."""

    def __init__(self, size_bits: int = 1024, num_hashes: int = 3) -> None:
        if size_bits <= 0:
            raise ValueError("size_bits must be > 0")
        if num_hashes <= 0:
            raise ValueError("num_hashes must be > 0")
        self._size_bits = size_bits
        self._num_hashes = num_hashes
        self._bits = bytearray((size_bits + 7) // 8)

    def _positions(self, item: str) -> list[int]:
        raw = item.encode("utf-8")
        h1 = int.from_bytes(hashlib.sha256(raw).digest()[:8], "big")
        h2 = int.from_bytes(hashlib.blake2b(raw, digest_size=8).digest(), "big") | 1
        return [(h1 + i * h2) % self._size_bits for i in range(self._num_hashes)]

    def add(self, item: str) -> None:
        for pos in self._positions(item):
            self._bits[pos >> 3] |= 1 << (pos & 7)

    def __contains__(self, item: str) -> bool:
        return all(
            bool(self._bits[pos >> 3] & (1 << (pos & 7)))
            for pos in self._positions(item)
        )

    def bit_count(self) -> int:
        return sum(b.bit_count() for b in self._bits)


# 9. PrefixRouteTrie
class _TrieNode:
    __slots__ = ("children", "target")

    def __init__(self) -> None:
        self.children: dict[str, _TrieNode] = {}
        self.target: str | None = None


class PrefixRouteTrie:
    """Trie supporting longest-prefix routing and prefix listing."""

    def __init__(self) -> None:
        self._root = _TrieNode()

    def insert(self, prefix: str, target: str) -> None:
        node = self._root
        for ch in prefix:
            child = node.children.get(ch)
            if child is None:
                child = _TrieNode()
                node.children[ch] = child
            node = child
        node.target = target

    def longest_prefix_match(self, path: str) -> tuple[str, str] | None:
        node = self._root
        best: tuple[str, str] | None = None
        if node.target is not None:
            best = ("", node.target)
        for idx, ch in enumerate(path):
            child = node.children.get(ch)
            if child is None:
                break
            node = child
            if node.target is not None:
                best = (path[: idx + 1], node.target)
        return best

    def keys_with_prefix(self, prefix: str) -> list[str]:
        node = self._root
        for ch in prefix:
            child = node.children.get(ch)
            if child is None:
                return []
            node = child

        results: list[str] = []

        def _dfs(cur: _TrieNode, chars: list[str]) -> None:
            if cur.target is not None:
                results.append(prefix + "".join(chars))
            for ch in sorted(cur.children.keys()):
                chars.append(ch)
                _dfs(cur.children[ch], chars)
                chars.pop()

        _dfs(node, [])
        return results


# 10. RunningMedian
class RunningMedian:
    """Streaming median via two balanced heaps (max-heap lower, min-heap upper)."""

    def __init__(self) -> None:
        self._low: list[float] = []   # negated max-heap
        self._high: list[float] = []  # min-heap

    def add(self, value: float) -> None:
        if not math.isfinite(value):
            raise ValueError("value must be finite")
        if not self._low or value <= -self._low[0]:
            heapq.heappush(self._low, -float(value))
        else:
            heapq.heappush(self._high, float(value))

        if len(self._low) > len(self._high) + 1:
            heapq.heappush(self._high, -heapq.heappop(self._low))
        elif len(self._high) > len(self._low):
            heapq.heappush(self._low, -heapq.heappop(self._high))

    def median(self) -> float:
        if not self._low:
            raise ValueError("cannot compute median of empty stream")
        if len(self._low) > len(self._high):
            return -self._low[0]
        return (-self._low[0] + self._high[0]) / 2.0

    def __len__(self) -> int:
        return len(self._low) + len(self._high)


# 11. WeightedRouter
class WeightedRouter:
    """Prefix-sum + binary-search O(log N) weighted traffic router."""

    def __init__(
        self,
        weights: Mapping[str, float],
        rng_fn: Callable[[], float] | None = None,
    ) -> None:
        if not weights:
            raise ValueError("weights must not be empty")
        self._targets: list[str] = []
        self._prefix_sums: list[float] = []
        running = 0.0
        for target, weight in weights.items():
            if not math.isfinite(weight) or weight < 0:
                raise ValueError(f"invalid weight {weight!r} for {target!r}")
            if weight == 0:
                continue
            running += float(weight)
            self._targets.append(target)
            self._prefix_sums.append(running)

        if not self._targets or running <= 0:
            raise ValueError("at least one target must have positive weight")

        self._total = running
        self._rng = rng_fn if rng_fn is not None else random.Random().random

    def pick(self) -> str:
        u = min(max(self._rng(), 0.0), 1.0 - 1e-12) * self._total
        idx = bisect_right(self._prefix_sums, u)
        if idx >= len(self._targets):
            idx = len(self._targets) - 1
        return self._targets[idx]


# 12. reservoir_sample
def reservoir_sample[T](
    stream: Iterable[T],
    k: int,
    *,
    seed: int | None = None,
) -> list[T]:
    """Single-pass Algorithm R uniform reservoir sampling of size <= k."""
    if k < 0:
        raise ValueError("k must be >= 0")
    if k == 0:
        return []

    rng = random.Random(seed)
    reservoir: list[T] = []
    for idx, item in enumerate(stream):
        if idx < k:
            reservoir.append(item)
        else:
            j = rng.randint(0, idx)
            if j < k:
                reservoir[j] = item
    return reservoir


# 13. MiniBM25Index
_TOKEN_RE = re.compile(r"[a-z0-9]+")


def _tokenize(text: str) -> list[str]:
    return _TOKEN_RE.findall(text.lower())


class MiniBM25Index:
    """In-memory BM25 inverted index with Okapi/Lucene IDF scoring."""

    def __init__(self, k1: float = 1.5, b: float = 0.75) -> None:
        if k1 < 0:
            raise ValueError("k1 must be >= 0")
        if not (0.0 <= b <= 1.0):
            raise ValueError("b must be in [0, 1]")
        self._k1 = k1
        self._b = b
        self._docs: dict[str, int] = {}
        self._postings: dict[str, dict[str, int]] = defaultdict(dict)
        self._total_len = 0

    def add_document(self, doc_id: str, text: str) -> None:
        if doc_id in self._docs:
            raise ValueError(f"duplicate doc_id {doc_id!r}")
        tokens = _tokenize(text)
        self._docs[doc_id] = len(tokens)
        self._total_len += len(tokens)
        tf_counts = Counter(tokens)
        for term, tf in tf_counts.items():
            self._postings[term][doc_id] = tf

    def search(self, query: str, top_k: int = 5) -> list[tuple[str, float]]:
        if top_k <= 0 or not self._docs:
            return []
        terms = _tokenize(query)
        if not terms:
            return []

        n_docs = len(self._docs)
        avgdl = self._total_len / n_docs if self._total_len > 0 else 1.0
        scores: dict[str, float] = defaultdict(float)

        for term in set(terms):
            postings = self._postings.get(term)
            if not postings:
                continue
            df = len(postings)
            idf = math.log((n_docs - df + 0.5) / (df + 0.5) + 1.0)
            for doc_id, tf in postings.items():
                dl = self._docs[doc_id]
                denom = tf + self._k1 * (1.0 - self._b + self._b * (dl / avgdl))
                scores[doc_id] += idf * ((tf * (self._k1 + 1.0)) / denom)

        ranked = sorted(scores.items(), key=lambda item: (-item[1], item[0]))
        return ranked[:top_k]


# 14. reciprocal_rank_fusion
def reciprocal_rank_fusion(
    ranked_lists: Sequence[Sequence[str]],
    k: int = 60,
) -> list[tuple[str, float]]:
    """Fuse multiple ranked ID lists via Reciprocal Rank Fusion: sum 1 / (k + rank)."""
    if k < 0:
        raise ValueError("k must be >= 0")

    scores: dict[str, float] = defaultdict(float)
    for ranked in ranked_lists:
        seen_in_list: set[str] = set()
        for rank, doc_id in enumerate(ranked, start=1):
            if doc_id in seen_in_list:
                continue
            seen_in_list.add(doc_id)
            scores[doc_id] += 1.0 / (k + rank)

    return sorted(scores.items(), key=lambda item: (-item[1], item[0]))


# 15. levenshtein_distance
def levenshtein_distance(a: str, b: str) -> int:
    """Compute Levenshtein edit distance in O(min(|a|, |b|)) memory."""
    if len(a) < len(b):
        a, b = b, a
    if not b:
        return len(a)

    prev = list(range(len(b) + 1))
    for i, ch_a in enumerate(a, start=1):
        curr = [i]
        for j, ch_b in enumerate(b, start=1):
            cost = 0 if ch_a == ch_b else 1
            curr.append(min(curr[-1] + 1, prev[j] + 1, prev[j - 1] + cost))
        prev = curr
    return prev[-1]


# 16. entity_resolution_clusters
def entity_resolution_clusters(
    records: Iterable[str],
    matches: Iterable[tuple[str, str]],
) -> list[list[str]]:
    """Cluster matching entity IDs via Union-Find with path compression & rank."""
    parent: dict[str, str] = {}
    rank: dict[str, int] = {}
    for rec in records:
        if rec not in parent:
            parent[rec] = rec
            rank[rec] = 0

    def _find(x: str) -> str:
        root = x
        while parent[root] != root:
            root = parent[root]
        while parent[x] != root:
            nxt = parent[x]
            parent[x] = root
            x = nxt
        return root

    for left, right in matches:
        if left not in parent or right not in parent:
            raise ValueError(f"match pair ({left!r}, {right!r}) references unknown record")
        rl = _find(left)
        rr = _find(right)
        if rl == rr:
            continue
        if rank[rl] < rank[rr]:
            rl, rr = rr, rl
        parent[rr] = rl
        if rank[rl] == rank[rr]:
            rank[rl] += 1

    groups: dict[str, list[str]] = defaultdict(list)
    for rec in parent:
        groups[_find(rec)].append(rec)

    clusters = [sorted(members) for members in groups.values()]
    clusters.sort(key=lambda members: members[0])
    return clusters


# 17. schedule_max_profit_jobs
def schedule_max_profit_jobs(
    jobs: Sequence[tuple[int, int, int]],
) -> tuple[int, list[tuple[int, int, int]]]:
    """Weighted interval scheduling DP returning (max_profit, chosen_jobs)."""
    if not jobs:
        return 0, []

    for start, end, profit in jobs:
        if start > end:
            raise ValueError(f"invalid job ({start}, {end}, {profit}): start > end")
        if profit < 0:
            raise ValueError(f"invalid job ({start}, {end}, {profit}): profit < 0")

    ordered = sorted(jobs, key=lambda job: (job[1], job[0], job[2]))
    ends = [job[1] for job in ordered]
    n = len(ordered)

    dp = [0] * (n + 1)
    choose = [False] * n
    prev_idx = [0] * n

    for i in range(n):
        start, _end, profit = ordered[i]
        # Latest compatible job index p in 0..i-1 has end <= start -> count of such jobs is bisect_right
        p = bisect_right(ends, start, 0, i)
        prev_idx[i] = p
        take = profit + dp[p]
        skip = dp[i]
        if take >= skip:
            dp[i + 1] = take
            choose[i] = True
        else:
            dp[i + 1] = skip

    selected: list[tuple[int, int, int]] = []
    idx = n
    while idx > 0:
        if choose[idx - 1]:
            selected.append(ordered[idx - 1])
            idx = prev_idx[idx - 1]
        else:
            idx -= 1
    selected.reverse()
    return dp[n], selected


# 18. CircularRingBuffer
class CircularRingBuffer[T]:
    """Fixed-capacity O(1) circular ring buffer with optional overwrite mode."""

    def __init__(self, capacity: int, *, overwrite: bool = False) -> None:
        if capacity <= 0:
            raise ValueError("capacity must be > 0")
        self._capacity = capacity
        self._overwrite = overwrite
        self._buf: list[T | None] = [None] * capacity
        self._head = 0
        self._tail = 0
        self._size = 0

    def push(self, item: T) -> bool:
        if self._size == self._capacity:
            if not self._overwrite:
                return False
            self._buf[self._tail] = item
            self._tail = (self._tail + 1) % self._capacity
            self._head = (self._head + 1) % self._capacity
            return True

        self._buf[self._tail] = item
        self._tail = (self._tail + 1) % self._capacity
        self._size += 1
        return True

    def pop(self) -> T:
        if self._size == 0:
            raise IndexError("pop from empty CircularRingBuffer")
        item = self._buf[self._head]
        self._buf[self._head] = None
        self._head = (self._head + 1) % self._capacity
        self._size -= 1
        return item  # type: ignore[return-value]

    def peek(self) -> T:
        if self._size == 0:
            raise IndexError("peek from empty CircularRingBuffer")
        return self._buf[self._head]  # type: ignore[return-value]

    def to_list(self) -> list[T]:
        return [
            self._buf[(self._head + i) % self._capacity]  # type: ignore[misc]
            for i in range(self._size)
        ]

    def is_empty(self) -> bool:
        return self._size == 0

    def is_full(self) -> bool:
        return self._size == self._capacity

    def __len__(self) -> int:
        return self._size


# 19. asof_binary_search
def asof_binary_search[T](
    series: Sequence[tuple[int, T]],
    query_ts: int,
    max_staleness: int | None = None,
) -> tuple[int, T] | None:
    """Find latest (ts, value) with ts <= query_ts within optional max_staleness."""
    if max_staleness is not None and max_staleness < 0:
        raise ValueError("max_staleness must be >= 0")
    if not series:
        return None

    idx = bisect_right(series, query_ts, key=lambda pair: pair[0]) - 1
    if idx < 0:
        return None

    ts, value = series[idx]
    if max_staleness is not None and (query_ts - ts) > max_staleness:
        return None
    return (ts, value)


# 20. detect_deadlock_wait_graph
def detect_deadlock_wait_graph(
    wait_edges: Mapping[str, Iterable[str]],
) -> list[str] | None:
    """Detect cycle in wait-for directed graph via 3-color DFS; return cycle or None."""
    all_nodes: set[str] = set(wait_edges.keys())
    adj: dict[str, list[str]] = {}
    for src, targets in wait_edges.items():
        sorted_targets = sorted(set(targets))
        adj[src] = sorted_targets
        all_nodes.update(sorted_targets)
    for node in all_nodes:
        adj.setdefault(node, [])

    state: dict[str, int] = {}  # 0/absent=unvisited, 1=visiting, 2=done
    stack: list[str] = []

    def _dfs(u: str) -> list[str] | None:
        state[u] = 1
        stack.append(u)
        for v in adj[u]:
            v_state = state.get(v, 0)
            if v_state == 1:
                cycle_start = stack.index(v)
                return stack[cycle_start:] + [v]
            if v_state == 0:
                found = _dfs(v)
                if found is not None:
                    return found
        stack.pop()
        state[u] = 2
        return None

    for node in sorted(all_nodes):
        if state.get(node, 0) == 0:
            cycle = _dfs(node)
            if cycle is not None:
                return cycle
    return None
