#!/usr/bin/env python3
"""Verification harness for INC-09: Canonical transfer locks & lock-safe DDL."""

from __future__ import annotations

import argparse
import importlib.util
import re
import sys
import tempfile
import threading
from pathlib import Path

INCIDENT_DIR = Path(__file__).resolve().parent


def _load_ledger_module(target_name: str):
    module_path = INCIDENT_DIR / target_name / "ledger_migrator.py"
    spec = importlib.util.spec_from_file_location(f"inc09_ledger_{target_name}", module_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {module_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _strip_sql_comments(sql: str) -> str:
    no_block = re.sub(r"/\*[\s\S]*?\*/", " ", sql)
    no_line = re.sub(r"--[^\n]*", " ", no_block)
    return no_line


def _parse_timeout_ms(stmt: str) -> int | None:
    match = re.search(
        r"\bSET\s+(?:LOCAL\s+)?lock_timeout\s*(?:=|\bTO\b)\s*'?([0-9]+)\s*(ms|s|min)?'?",
        stmt,
        re.IGNORECASE,
    )
    if not match:
        return None
    val = int(match.group(1))
    unit = (match.group(2) or "ms").lower()
    if unit == "ms":
        return val
    if unit == "s":
        return val * 1000
    if unit == "min":
        return val * 60_000
    return val


def _verify_migration_sql(statements: list[str]) -> list[str]:
    errors: list[str] = []
    if not statements:
        return ["get_migration_sql() returned empty list"]

    flattened: list[str] = []
    for raw in statements:
        cleaned = _strip_sql_comments(raw)
        for part in cleaned.split(";"):
            stmt = " ".join(part.split())
            if stmt:
                flattened.append(stmt)

    in_tx = False
    lock_timeout_ms: int | None = None
    lock_timeout_is_local = False
    create_index_count = 0

    for stmt in flattened:
        upper = stmt.upper()
        if re.match(r"^(BEGIN|START\s+TRANSACTION)\b", upper):
            in_tx = True
            continue
        if re.match(r"^(COMMIT|ROLLBACK|END)\b", upper):
            in_tx = False
            if lock_timeout_is_local:
                lock_timeout_ms = None
                lock_timeout_is_local = False
            continue

        parsed_timeout = _parse_timeout_ms(stmt)
        if parsed_timeout is not None:
            lock_timeout_ms = parsed_timeout
            lock_timeout_is_local = bool(re.match(r"^SET\s+LOCAL\b", upper))
            continue

        if re.match(r"^CREATE\s+(?:UNIQUE\s+)?INDEX\b", upper):
            create_index_count += 1
            if "CONCURRENTLY" not in upper.split():
                errors.append(f"CREATE INDEX missing CONCURRENTLY (blocks table writes): {stmt}")
            if in_tx:
                errors.append(f"CREATE INDEX CONCURRENTLY cannot run inside BEGIN...COMMIT: {stmt}")
            if lock_timeout_ms is None or lock_timeout_ms <= 0 or lock_timeout_ms > 5000:
                errors.append(
                    f"CREATE INDEX missing bounded lock_timeout (1ms..5000ms), got {lock_timeout_ms!r}"
                )

        if re.match(r"^ALTER\s+TABLE\b", upper):
            if lock_timeout_ms is None or lock_timeout_ms <= 0 or lock_timeout_ms > 5000:
                errors.append(
                    f"ALTER TABLE missing bounded lock_timeout (1ms..5000ms), got {lock_timeout_ms!r}"
                )

    if create_index_count == 0:
        errors.append("get_migration_sql() must include at least one CREATE INDEX statement")
    return errors


def run_verification(target_name: str) -> int:
    target_dir = INCIDENT_DIR / target_name
    if not target_dir.is_dir():
        print(f"[FAIL] Target directory does not exist: {target_dir}")
        if target_name == "work":
            print(f"Hint: Run exercises/python/.venv/bin/python incidents/arena.py init {INCIDENT_DIR.name}")
        return 1

    failures: list[str] = []
    ledger = None

    try:
        mod = _load_ledger_module(target_name)
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "ledger.db"
            ledger = mod.AccountLedger(db_path, deadlock_timeout_s=0.25)
            ledger.seed_accounts({"acct-A": 100_000, "acct-B": 100_000})

            # 1. Deterministic concurrent opposite-direction AB/BA transfer stress test
            rounds = 10
            barrier = threading.Barrier(2, timeout=2.0)
            thread_errors: list[str] = []
            err_lock = threading.Lock()

            def _worker(src: str, dst: str, amount: int) -> None:
                for idx in range(rounds):
                    try:
                        barrier.wait()
                        ledger.transfer(src, dst, amount, between_locks_delay=0.008)
                    except Exception as exc:
                        with err_lock:
                            thread_errors.append(f"{src}->{dst} round {idx}: {type(exc).__name__}: {exc}")
                        barrier.abort()
                        return

            t1 = threading.Thread(target=_worker, args=("acct-A", "acct-B", 100))
            t2 = threading.Thread(target=_worker, args=("acct-B", "acct-A", 50))
            t1.start()
            t2.start()
            t1.join(timeout=5.0)
            t2.join(timeout=5.0)

            if t1.is_alive() or t2.is_alive():
                failures.append("Concurrent transfer threads hung past 5s timeout")
            elif thread_errors:
                failures.append(f"Concurrent AB/BA transfers failed: {thread_errors[0]}")
            else:
                bal_a = ledger.get_balance("acct-A")
                bal_b = ledger.get_balance("acct-B")
                total = ledger.total_balance()
                if bal_a != 99_500 or bal_b != 100_500 or total != 200_000:
                    failures.append(
                        f"Ledger balance conservation mismatch: A={bal_a}, B={bal_b}, total={total}"
                    )
                else:
                    print(
                        "[PASS] 20 concurrent bidirectional transfers completed deadlock-free "
                        f"(A={bal_a}, B={bal_b}, total={total})"
                    )
            ledger.close()
            ledger = None

        # 2. PostgreSQL migration lock safety verification
        ddl_errors = _verify_migration_sql(mod.get_migration_sql())
        if ddl_errors:
            failures.extend(ddl_errors)
        else:
            print("[PASS] Migration SQL enforces bounded lock_timeout and non-blocking CONCURRENTLY index")
    except Exception as exc:
        failures.append(f"Verification crashed: {type(exc).__name__}: {exc}")
    finally:
        if ledger is not None:
            ledger.close()

    if failures:
        for msg in failures:
            print(f"[FAIL] {msg}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify INC-09 remediation")
    parser.add_argument(
        "--target",
        choices=("broken_service", "work", "reference_fix"),
        default="broken_service",
        help="Subdirectory to verify",
    )
    args = parser.parse_args()
    return run_verification(args.target)


if __name__ == "__main__":
    sys.exit(main())
