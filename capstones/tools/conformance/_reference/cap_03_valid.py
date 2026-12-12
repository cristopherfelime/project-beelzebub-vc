#!/usr/bin/env python3
"""Reference valid adapter for cap-03 (bounded worker pool, cancellation, error cleanup)."""

from __future__ import annotations

import argparse
import json
import queue
import threading
from pathlib import Path
from typing import Any


def _digest(value: int) -> int:
    return (value * 2654435761) % 4294967296


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    items: list[dict[str, Any]] = list(payload["items"])
    workers = max(1, int(payload["workers"]))
    capacity = max(1, int(payload["queue_capacity"]))
    cancel_at = payload.get("cancel_at_index")
    fail_at = payload.get("fail_at_index")

    work_q: queue.Queue[tuple[int, dict[str, Any]] | None] = queue.Queue(maxsize=capacity)
    sem = threading.Semaphore(capacity + workers)
    lock = threading.Lock()
    in_flight = 0
    max_in_flight = 0
    open_handles = workers
    results_map: dict[int, dict[str, Any]] = {}
    error_obj: dict[str, Any] | None = None
    stop_event = threading.Event()

    def worker() -> None:
        nonlocal in_flight, open_handles, error_obj
        try:
            while True:
                task = work_q.get()
                if task is None:
                    work_q.task_done()
                    break
                idx, item = task
                try:
                    if fail_at is not None and idx == int(fail_at):
                        with lock:
                            if error_obj is None:
                                error_obj = {"item_index": idx, "message": f"failed on {item['id']}"}
                        stop_event.set()
                    elif not stop_event.is_set():
                        results_map[idx] = {
                            "id": item["id"],
                            "digest": _digest(int(item["value"])),
                        }
                finally:
                    with lock:
                        in_flight -= 1
                    sem.release()
                    work_q.task_done()
        finally:
            with lock:
                open_handles -= 1

    threads = [threading.Thread(target=worker) for _ in range(workers)]
    for t in threads:
        t.start()

    cancelled = False
    limit = int(cancel_at) if cancel_at is not None else len(items)
    if cancel_at is not None:
        cancelled = True

    for idx, item in enumerate(items[:limit]):
        if stop_event.is_set():
            break
        sem.acquire()
        with lock:
            in_flight += 1
            if in_flight > max_in_flight:
                max_in_flight = in_flight
        work_q.put((idx, item))

    for _ in range(workers):
        work_q.put(None)
    work_q.join()
    for t in threads:
        t.join()

    ordered_results = [results_map[i] for i in sorted(results_map)]
    return {
        "results": ordered_results,
        "cancelled": cancelled,
        "error": error_obj,
        "open_handles": open_handles,
        "max_in_flight": max_in_flight,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    req = json.loads(Path(args.input).read_text(encoding="utf-8"))
    resp = {
        "contract_version": req["contract_version"],
        "case_id": req["case_id"],
        "result": handle(req["payload"]),
    }
    Path(args.output).write_text(json.dumps(resp, sort_keys=True), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
