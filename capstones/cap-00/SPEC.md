# Capstone 0 Specification (`cap-00`): Hexagonal Data Contract Validator & `git bisect` Proof

**Mode:** Solo AI-Graded (`solo`) | **Act:** Act 0 (Foundations, Python, SQL & Solo Git) | **Target Time:** 3-5 Hours

---

## 1. Mission Objective

Build a production-grade, 100% offline **Hexagonal Python CLI (`contract-validator`)** that ingests raw CSV and JSONL financial/order event streams, validates every record against frozen **Pydantic v2** contracts with exact `Decimal` monetary precision and deterministic `uuid5` keys, routes invalid records into a structured **Dead-Letter / Quarantine JSONL** file without crashing healthy rows, and emits a deterministic summary report.

Alongside the code, you will demonstrate **professional solo Git discipline**:
- Work strictly on feature branches (`feat/...`, `fix/...`) and merge onto `main` via `--no-ff` (zero direct feature commits on `main`).
- Follow **Conventional Commits** (`feat:`, `fix:`, `test:`, `chore:`, `docs:`).
- Intentionally seed a realistic bug (e.g., `float` precision drift or `load_dotenv(override=True)` / `uuid5` collision bug), locate the exact culprit commit automatically using `git bisect run`, fix it cleanly on a `fix/` branch, and document the exact SHAs in `BISECT_REPORT.md`.
- Tag the clean submission (`git tag -a v0.1.0 -m "cap-00 submission"`).

---

## 2. Standalone Offline Workspace Setup

Initialize a standalone offline Python 3.12 repository with `git` and `uv`:

```bash
mkdir cap-00-contract-validator && cd cap-00-contract-validator
git init -b main
uv init --python 3.12
uv add pydantic
uv add --dev pytest mypy
```

Starter dirty fixtures (`UTF-8 BOM`, float precision traps, poison-pill truncated JSON, and duplicate keys) are bundled at `capstones/datasets/cap-00/orders_dirty.csv` and `capstones/datasets/cap-00/events_dirty.jsonl` inside `project-beelzebub-vc`.

*(Optional external tooling: if you separately have `asmodeus` installed locally, you can scaffold with `asmodeus new cap-00-contract-validator --flavor python-hex --study-mode`. Optional team-style protected `main` hook practice: run `python3 capstones/tools/setup_team_sim.py --capstone cap-00 --out /tmp/beelzebub-sim-cap00 --teammates 1 --your-name "Jeremie" --your-email "jeremie@sim.local"` and build inside `workspace-you/`.)*

---

## 3. Architecture & Technical Requirements

### Hexagonal Directory Layout (`src/contract_validator/`)
1. **`domain/models.py`**:
   - Frozen Pydantic v2 models (`model_config = ConfigDict(frozen=True, strict=False)` or explicit strict validators rejecting raw IEEE-754 floats for money).
   - Monetary amounts MUST parse into `Decimal` (`max_digits`, `decimal_places=2`, no `float` intermediate conversion!). Reject negative/NaN/Infinity/excess-precision amounts.
   - Generate deterministic `event_id = uuid.uuid5(NAMESPACE_OID, f"{source}:{order_ref}:{seq}")` and preserve explicit `payload_version` for idempotency safety.
   - Pure domain summary statistics (`ValidationSummary`: `total_rows`, `valid_count`, `quarantined_count`, `total_amount_minor_units`, `duplicate_keys_seen`).
2. **`domain/ports.py`**:
   - `typing.Protocol` interfaces:
     - `EventReaderPort` (yields raw record dicts + line numbers from CSV or JSONL).
     - `EventSinkPort` (writes valid canonical events and quarantined failure envelopes).
   - Domain validation service MUST depend ONLY on these `Protocol` ports (zero direct `pathlib` / `sqlite3` / `os.environ` inside domain functions).
3. **`adapters/`**:
   - `csv_jsonl_reader.py`: streams CSV or JSONL line-by-line (handles UTF-8 BOM, malformed JSON lines without aborting the stream).
   - `jsonl_sink.py`: writes valid normalized JSONL (`valid.jsonl`) and quarantine JSONL (`quarantine.jsonl` containing `line_number`, `raw_payload`, `error_type`, `error_detail`).
   - `config_adapter.py`: loads configuration from process environment / optional `.env` with `override=False` semantics (orchestrator env vars always win!).
4. **`cli.py`**:
   - CLI entrypoint (`uv run python -m contract_validator.cli validate --input ... --out-dir ...`).
   - Exit codes:
     - `0`: all rows valid (or `--allow-quarantine` enabled when invalid rows were cleanly quarantined).
     - `2`: invalid rows detected in strict mode (`--strict`), after writing `quarantine.jsonl`.
     - `1`: unreadable input file or fatal configuration error.

### Static Typing & Testing Requirements
- `uv run mypy --strict src tests` MUST pass with 0 errors.
- `uv run pytest -v` MUST run 100% offline using temporary fixtures (`tmp_path`), verifying:
  - CSV and JSONL ingestion.
  - `Decimal("0.10") + Decimal("0.20") == Decimal("0.30")` accuracy (no `0.30000000000000004` float drift).
  - Poison-pill malformed JSON lines routed to `quarantine.jsonl` while healthy rows still succeed.
  - Deterministic `uuid5` generation across repeated runs.
  - Env precedence (injected process env var beats local `.env`).

---

## 4. Mandatory `git bisect` Regression Exercise

1. After your initial working `feat/validator-core` merge onto `main`, create a branch `feat/perf-tweak` containing 4-6 small Conventional Commits.
2. In ONE middle commit, intentionally introduce a subtle regression (e.g., coercing `Decimal(float(raw_amount))` or setting `override=True` on env loading).
3. Merge `feat/perf-tweak --no-ff` onto `main`, notice the regression test fails, and run:
   ```bash
   git bisect start HEAD <known_good_sha>
   git bisect run uv run pytest -q
   ```
4. Capture the terminal transcript (good SHA, bad SHA, culprit SHA returned by `git bisect`, and `git bisect reset`) into `BISECT_REPORT.md`.
5. Fix the culprit logic on `fix/bisect-decimal-precision`, merge `--no-ff` onto `main`, and add an annotated tag (`v0.1.0`).

---

## 5. Git Hygiene & Offline Audit Gate

Ensure `.gitignore` ignores `.env`, `.env.*` (`!.env.example`), `.venv/`, `__pycache__/`, `.pytest_cache/`, `.mypy_cache/`, and `*.pyc`. Keep an example `.env.example` with non-secret placeholders only.

Run the deterministic Beelzebub auditor and Capstone verifier from the `project-beelzebub-vc` root:

```bash
python3 capstones/tools/git_audit.py /path/to/cap-00-contract-validator \
  --json --require-tag --max-direct-main 0 > GIT_AUDIT.json
python3 capstones/tools/verify_capstone.py --capstone cap-00 \
  --repo /path/to/cap-00-contract-validator --json --out VERIFY_REPORT.json
```

Verify `"audit_passed": true`, `"conventional_commit_rate": 1.0`, `"direct_main_commits": 0`, and `"clean": true` under both `working_tree` and `hygiene`.

---

## 6. Submission & Grading Flow

1. Produce `GIT_AUDIT.json` using the exact command above.
2. Give `GIT_AUDIT.json`, `BISECT_REPORT.md`, `mypy` / `pytest` outputs, and [GRADER_PROMPT.md](./GRADER_PROMPT.md) to your AI Grader.
3. Paste the returned `GRADE_REPORT.json` into **Beelzebub UI -> Capstone Hub -> Import GRADE_REPORT.json**.
