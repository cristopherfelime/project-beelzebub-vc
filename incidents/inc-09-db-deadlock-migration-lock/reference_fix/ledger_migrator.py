"""Deadlock-free ledger transfer engine and lock-safe PostgreSQL migration generator."""

from __future__ import annotations

from pathlib import Path
import sqlite3
import threading
import time


class DeadlockError(RuntimeError):
    """Raised when a transfer times out waiting on a conflicting account lock."""


class AccountLedger:
    """Thread-safe SQLite-backed ledger using canonical lock ordering."""

    def __init__(self, db_path: str | Path, deadlock_timeout_s: float = 0.25) -> None:
        self.db_path = Path(db_path)
        self.deadlock_timeout_s = deadlock_timeout_s
        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._db_lock = threading.Lock()
        self._registry_lock = threading.Lock()
        self._account_locks: dict[str, threading.Lock] = {}
        self._init_schema()

    def _init_schema(self) -> None:
        with self._db_lock:
            self._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS accounts (
                    account_id TEXT PRIMARY KEY,
                    balance_cents INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS ledger_entries (
                    entry_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    account_id TEXT NOT NULL,
                    delta_cents INTEGER NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )
            self._conn.commit()

    def _lock_for(self, account_id: str) -> threading.Lock:
        with self._registry_lock:
            lock = self._account_locks.get(account_id)
            if lock is None:
                lock = threading.Lock()
                self._account_locks[account_id] = lock
            return lock

    def seed_accounts(self, balances: dict[str, int]) -> None:
        with self._db_lock:
            for account_id, balance_cents in balances.items():
                self._conn.execute(
                    "INSERT OR REPLACE INTO accounts (account_id, balance_cents) VALUES (?, ?)",
                    (account_id, int(balance_cents)),
                )
            self._conn.commit()

    def get_balance(self, account_id: str) -> int:
        with self._db_lock:
            row = self._conn.execute(
                "SELECT balance_cents FROM accounts WHERE account_id = ?",
                (account_id,),
            ).fetchone()
        if row is None:
            raise KeyError(f"Unknown account: {account_id}")
        return int(row[0])

    def total_balance(self) -> int:
        with self._db_lock:
            row = self._conn.execute("SELECT COALESCE(SUM(balance_cents), 0) FROM accounts").fetchone()
        return int(row[0])

    def transfer(
        self,
        from_account: str,
        to_account: str,
        amount_cents: int,
        between_locks_delay: float = 0.0,
    ) -> dict[str, object]:
        if amount_cents <= 0:
            raise ValueError("amount_cents must be positive")

        if from_account == to_account:
            lock = self._lock_for(from_account)
            if not lock.acquire(timeout=self.deadlock_timeout_s):
                raise DeadlockError(f"Timed out locking {from_account}")
            try:
                bal = self.get_balance(from_account)
                return {"from_balance": bal, "to_balance": bal}
            finally:
                lock.release()

        first_id, second_id = sorted((from_account, to_account))
        first_lock = self._lock_for(first_id)
        second_lock = self._lock_for(second_id)

        if not first_lock.acquire(timeout=self.deadlock_timeout_s):
            raise DeadlockError(f"Timed out acquiring canonical first lock {first_id}")
        try:
            if between_locks_delay > 0:
                time.sleep(between_locks_delay)
            if not second_lock.acquire(timeout=self.deadlock_timeout_s):
                raise DeadlockError(f"Timed out acquiring canonical second lock {second_id}")
            try:
                return self._apply_transfer_sql(from_account, to_account, amount_cents)
            finally:
                second_lock.release()
        finally:
            first_lock.release()

    def _apply_transfer_sql(
        self,
        from_account: str,
        to_account: str,
        amount_cents: int,
    ) -> dict[str, object]:
        with self._db_lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                from_row = self._conn.execute(
                    "SELECT balance_cents FROM accounts WHERE account_id = ?",
                    (from_account,),
                ).fetchone()
                to_row = self._conn.execute(
                    "SELECT balance_cents FROM accounts WHERE account_id = ?",
                    (to_account,),
                ).fetchone()
                if from_row is None or to_row is None:
                    raise KeyError("Missing source or destination account")
                if int(from_row[0]) < amount_cents:
                    raise ValueError(f"Insufficient balance in {from_account}")

                new_from = int(from_row[0]) - amount_cents
                new_to = int(to_row[0]) + amount_cents
                self._conn.execute(
                    "UPDATE accounts SET balance_cents = ? WHERE account_id = ?",
                    (new_from, from_account),
                )
                self._conn.execute(
                    "UPDATE accounts SET balance_cents = ? WHERE account_id = ?",
                    (new_to, to_account),
                )
                self._conn.execute(
                    "INSERT INTO ledger_entries (account_id, delta_cents, created_at) VALUES (?, ?, datetime('now'))",
                    (from_account, -amount_cents),
                )
                self._conn.execute(
                    "INSERT INTO ledger_entries (account_id, delta_cents, created_at) VALUES (?, ?, datetime('now'))",
                    (to_account, amount_cents),
                )
                self._conn.execute("COMMIT")
                return {"from_balance": new_from, "to_balance": new_to}
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def close(self) -> None:
        with self._db_lock:
            self._conn.close()


def get_migration_sql() -> list[str]:
    """Return non-blocking, lock-timeout-bounded PostgreSQL DDL statements."""
    return [
        "SET lock_timeout = '2s';",
        "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ledger_entries_account_created ON ledger_entries (account_id, created_at);",
        "SET lock_timeout = '2s';",
        "ALTER TABLE ledger_entries ADD COLUMN IF NOT EXISTS settlement_ref TEXT DEFAULT 'legacy';",
    ]
