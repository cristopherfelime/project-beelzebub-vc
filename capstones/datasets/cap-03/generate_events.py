#!/usr/bin/env python3
"""Deterministic offline event generator for Capstone 03 benchmarking (stdlib only)."""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
import random

MERCHANTS = [
    "m-hot-01",  # intentionally skewed hot partition key (~40% traffic)
    "m-02",
    "m-03",
    "m-04",
    "m-05",
    "m-06",
    "m-07",
    "m-08",
]
CURRENCIES = ["MYR", "SGD", "USD"]
STATUSES = ["paid", "paid", "paid", "pending", "refunded"]


def generate_events(
    *,
    rows: int = 50_000,
    fmt: str = "ndjson",
    out_path: Path,
    seed: int = 42,
    malformed_rate: float = 0.01,
) -> int:
    if rows <= 0:
        raise ValueError("--rows must be > 0")
    if fmt not in {"ndjson", "csv"}:
        raise ValueError("--format must be 'ndjson' or 'csv'")
    if not (0.0 <= malformed_rate < 1.0):
        raise ValueError("--malformed-rate must be in [0.0, 1.0)")

    rng = random.Random(seed)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    base_ts = 1_763_600_000_000
    malformed_stride = int(round(1.0 / malformed_rate)) if malformed_rate > 0 else 0

    if fmt == "ndjson":
        with out_path.open("w", encoding="utf-8", newline="\n") as fh:
            for idx in range(rows):
                if malformed_stride and (idx % malformed_stride == malformed_stride - 1):
                    if idx % 2 == 0:
                        fh.write(f'{{"event_id": "bad-{idx}", "truncated": \n')
                    else:
                        fh.write(
                            json.dumps(
                                {
                                    "event_id": f"bad-amt-{idx}",
                                    "merchant_id": "m-02",
                                    "currency": "MYR",
                                    "amount_cents": -250,
                                    "version": 1,
                                    "event_ts_ms": base_ts + idx * 10,
                                }
                            )
                            + "\n"
                        )
                    continue

                merchant = MERCHANTS[0] if rng.random() < 0.40 else rng.choice(MERCHANTS[1:])
                version = 3 if idx % 17 == 0 else (1 if idx % 5 else 2)
                record = {
                    "event_id": f"evt-{idx:06d}",
                    "merchant_id": merchant,
                    "currency": rng.choice(CURRENCIES),
                    "amount_cents": rng.randint(100, 125_000),
                    "status": rng.choice(STATUSES),
                    "version": version,
                    "event_ts_ms": base_ts + idx * 10 - (rng.randint(0, 8_000) if idx % 23 == 0 else 0),
                }
                fh.write(json.dumps(record, separators=(",", ":")) + "\n")
    else:
        fieldnames = [
            "event_id",
            "merchant_id",
            "currency",
            "amount_cents",
            "status",
            "version",
            "event_ts_ms",
        ]
        with out_path.open("w", encoding="utf-8", newline="") as fh:
            writer = csv.DictWriter(fh, fieldnames=fieldnames)
            writer.writeheader()
            for idx in range(rows):
                if malformed_stride and (idx % malformed_stride == malformed_stride - 1):
                    writer.writerow(
                        {
                            "event_id": f"bad-amt-{idx}",
                            "merchant_id": "",
                            "currency": "INVALID",
                            "amount_cents": -100,
                            "status": "corrupt",
                            "version": 1,
                            "event_ts_ms": base_ts + idx * 10,
                        }
                    )
                    continue
                merchant = MERCHANTS[0] if rng.random() < 0.40 else rng.choice(MERCHANTS[1:])
                writer.writerow(
                    {
                        "event_id": f"evt-{idx:06d}",
                        "merchant_id": merchant,
                        "currency": rng.choice(CURRENCIES),
                        "amount_cents": rng.randint(100, 125_000),
                        "status": rng.choice(STATUSES),
                        "version": 3 if idx % 17 == 0 else 1,
                        "event_ts_ms": base_ts + idx * 10,
                    }
                )
    return rows


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Generate deterministic synthetic event stream for Capstone 03 Go/Rust benchmarks."
    )
    parser.add_argument("--rows", type=int, default=50_000, help="Number of rows to generate (default: 50000)")
    parser.add_argument("--format", choices=["ndjson", "csv"], default="ndjson", help="Output format")
    parser.add_argument("--out", required=True, help="Output file path")
    parser.add_argument("--seed", type=int, default=42, help="Deterministic PRNG seed (default: 42)")
    parser.add_argument(
        "--malformed-rate",
        type=float,
        default=0.01,
        help="Fraction of intentional poison-pill records (default: 0.01)",
    )
    args = parser.parse_args(argv)
    written = generate_events(
        rows=args.rows,
        fmt=args.format,
        out_path=Path(args.out),
        seed=args.seed,
        malformed_rate=args.malformed_rate,
    )
    print(f"Generated {written} {args.format} rows -> {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
