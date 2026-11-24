# Capstone 02 Spec: Shard-Keyed Idempotent Stream Processor & Team Git Collaboration

- **Capstone ID:** `cap-02`
- **Act:** Act 2 — Distributed Systems, Streaming, Spark & Database Scaling
- **Mode:** `collab-1` (1 AI Teammate: `Ezra Sim <ezra@sim.local>`)
- **Difficulty:** Intermediate (`4-6 hours`)
- **Audit Command:** `python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-02/origin.git --json --require-tag --max-direct-main 0 > GIT_AUDIT.json`

---

## 1. Mission Overview

You are building an offline **Shard-Keyed Idempotent Event Aggregation Engine** in Python 3.12 (`pytest` tested) while collaborating with an AI teammate (`Ezra Sim`) inside a protected-branch Git repository.

Unlike solo exercises, `cap-02` tests **both**:
1. Distributed data correctness (consistent-hash shard routing, monotonic version guards against out-of-order replays, event-time tumbling windows with allowed lateness + late side output, and poison-pill DLQ routing without consumer rewind livelock); and
2. Real-world **Git Part II collaboration** (`git fetch` + `git pull --rebase`, resolving an authentic **3-way `<<<<<<< HEAD` rebase conflict** without dropping teammate edits, and catching **2 intentionally planted production bugs** in a teammate PR before approving merge to `main`).

---

## 2. Mode A Setup (100% Offline Bare-Remote Simulator)

Provision the local bare remote (`origin.git` with `pre-receive` protection on `main`), your workspace (`workspace-you`), and Ezra's workspace (`workspace-teammate`):

```bash
python3 capstones/tools/setup_team_sim.py \
  --capstone cap-02 \
  --out ~/beelzebub-capstones/cap-02 \
  --teammates 1
```

For Mode B (Private GitHub PRs), follow [GITHUB_MODE.md](./GITHUB_MODE.md).

Use the bundled starter dirty stream in `capstones/datasets/cap-02/cdc_stream_out_of_order.jsonl` (containing out-of-order `version` arrivals, corrupt JSON poison pills, late watermark events, and a skewed hot merchant key) as an initial fixture.

---

## 3. Technical Architecture & File Contract

To create a predictable, realistic collaboration boundary, initialize the shared package skeleton in `workspace-you/` on a feature branch and merge it onto `main` first (`PR #1`), OR coordinate with `TEAMMATE_PROMPT.md` so both you and Ezra touch `src/schema.py`.

### Required Modules (`workspace-you/`)

1. **`src/schema.py`** (Shared Contract — triggers Phase 1 3-way conflict):
   - Define `EventEnvelope` dataclass/TypedDict with fields:
     - `event_id: str`
     - `partition_key: str`
     - `event_ts_ms: int`
     - `version: int`
     - `amount_cents: int` (integer minor units — NEVER binary `float` for money)
     - `schema_version: int = 1`
   - Define `DeadLetterRecord` (`raw_payload: bytes | str`, `offset: int`, `error_type: str`, `error_detail: str`, `partition: int`).
   - Define `LateEventRecord` (`envelope: EventEnvelope`, `watermark_ms: int`, `window_end_ms: int`).

2. **`src/router.py`** (Consistent Hashing Ring + Virtual Nodes):
   - Implement `ConsistentHashRing(nodes: list[str], vnodes: int = 64)` using `hashlib.blake2b` / `sha256` ring placement.
   - `get_shard(partition_key: str) -> str`: deterministically routes all events for the same `partition_key` to the same shard.
   - Include a helper `rebalance_delta(old_nodes, new_nodes, sample_keys)` verifying adding 1 shard moves roughly `1 / (S + 1)` keys rather than naive `S / (S + 1)`.

3. **`src/processor.py`** (Idempotent Sink + Watermark Windows + Poison-Pill DLQ):
   - `process_batch(records: list[tuple[int, bytes]], allowed_lateness_ms: int = 5_000, window_size_ms: int = 60_000)`:
     - **Poison-Pill DLQ:** Malformed JSON, negative/non-int `amount_cents`, or missing required keys MUST be caught per record, emitted to `dlq: list[DeadLetterRecord]` with raw payload + offset + error metadata, and processing MUST continue cleanly (never crash-loop the whole batch).
     - **Out-of-Order Idempotency:** Maintain state keyed by `event_id` (or `(partition_key, window_start, event_id)`). If a replay arrives with `incoming.version <= stored.version`, keep the newer state intact (never downgrade newer state with stale replays; allow higher `version` corrections via monotonic `version > stored.version`).
     - **Event-Time Watermarks & Late Side Output:** Track `watermark_ms = max_seen_event_ts_ms - max_out_of_orderness_ms`. Events falling past `window_end_ms + allowed_lateness_ms` route to `late_side_output` rather than corrupting finalized windows.
     - **Strict Money Math:** Use integer cents (`int`) or `Decimal` throughout.

4. **`tests/test_processor.py`** (Offline Unit & Regression Suite):
   - Test valid batch processing & tumbling window aggregation.
   - Test poison-pill isolation (corrupt JSON at offset 1 does not block offsets 0 and 2; DLQ captures raw payload + offset).
   - Test out-of-order CDC replay (`version=2` followed by stale `version=1` leaves `version=2`; correction `version=3` updates state).
   - Test consistent hash stability (`add_node` moves far fewer keys than `hash % S` and preserves key affinity).
   - Test watermark late-event routing to `late_side_output`.

---

## 4. Team Collaboration Choreography (Phase 1 & Phase 2)

1. **Seed Base Skeleton (`PR #1`)**:
   - In `workspace-you/`, create branch `feat/base-aggregator-skeleton`, implement initial `src/schema.py`, `src/router.py`, `src/processor.py`, `tests/test_processor.py`, push `origin`, review via `PR_BOARD.md`, and merge `--no-ff` onto `main` (`BEELZEBUB_SIM_ADMIN=1 git push origin main`).
2. **Start Your Feature Branch**:
   - Create `feat/you-watermark-metrics` from `main` in `workspace-you/` and modify `src/schema.py` (e.g., adding window/watermark metadata fields and validation helpers). Commit locally without pushing yet.
3. **Teammate Parallel Change + Merge (`Phase 1` in `TEAMMATE_PROMPT.md`)**:
   - Run your AI teammate in `workspace-teammate/`. Ezra branches from `main` (`feat/ezra-partition-schema-v2`), edits the SAME region of `src/schema.py` (e.g., `schema_version`, `source_lsn`, and shard-key normalization), commits, and merges `--no-ff` onto `main`.
4. **Your 3-Way Rebase Conflict Resolution**:
   - In `workspace-you/`, run `git fetch origin && git rebase origin/main`.
   - Resolve the `<<<<<<< HEAD` conflict in `src/schema.py` by **keeping BOTH** Ezra's `schema_version` / `source_lsn` contract AND your watermark metadata fields. Verify with `pytest -v`, finish `git rebase --continue`, push your branch, and merge via `PR_BOARD.md`.
5. **Teammate PR with 2 Planted Bugs (`Phase 2` in `TEAMMATE_PROMPT.md`)**:
   - Ezra opens `feat/ezra-cdc-relay` adding a CDC batch relay helper and records it in `PR_BOARD.md`.
   - **You MUST inspect Ezra's diff (`git fetch origin && git diff main...origin/feat/ezra-cdc-relay`) and catch BOTH production defects in `PR_BOARD.md`** before allowing merge (reviewing shard affinity, replay ordering/idempotency, and error/DLQ handling carefully).
   - Ezra commits fixes after your review; verify tests pass, merge `--no-ff` onto `main`, and tag `git tag -a v0.1.0 -m "cap-02 release" && BEELZEBUB_SIM_ADMIN=1 git push origin main --tags`.

---

## 5. Verification & Submission

1. Ensure clean working tree in `workspace-you/` and all tests pass (`pytest -v`).
2. Run deterministic Git audit against `origin.git` and Capstone verifier against `workspace-you/` (or your local clone for GitHub mode):
   ```bash
   python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-02/origin.git --json --require-tag --max-direct-main 0 > GIT_AUDIT.json
   python3 capstones/tools/verify_capstone.py --capstone cap-02 --repo ~/beelzebub-capstones/cap-02/workspace-you --json --out VERIFY_REPORT.json
   ```
3. Run your AI Grader with [GRADER_PROMPT.md](./GRADER_PROMPT.md), [GRADING_RUBRIC.json](./GRADING_RUBRIC.json), `GIT_AUDIT.json`, and `PR_BOARD.md` to generate `GRADE_REPORT.json`.
4. Paste `GRADE_REPORT.json` into **Beelzebub -> Capstone Hub -> Import GRADE_REPORT.json**.
