# Capstone 07 Integrated Mini-Bundle (`capstones/datasets/cap-07/`)

Capstone 07 integrates every data, MLOps, serving, and evaluation tier across Acts 0-7.
Use the local starter datasets below directly, and reuse the upstream dirty packs via `--seed-datasets` or explicit paths:

## Bundled Files Here
- `sample_events.jsonl` — compact multi-tenant payment/support event stream containing valid events, duplicate out-of-order replays, a negative-amount poison pill, and raw email/MyKad/PAN PII patterns for ingress redaction tests.
- `sample_runbooks.jsonl` — compact ops runbooks (exact error codes, regional code-switched queries, and an indirect prompt-injection test chunk).

## Upstream Capstone Dataset Cross-Reference
- Dirty CSV/JSONL contracts (`cap-00`): `../cap-00/orders_dirty.csv`, `../cap-00/events_dirty.jsonl`
- Medallion multi-day batches (`cap-01`): `../cap-01/day1_orders.jsonl`, `../cap-01/day2_orders.jsonl`, `../cap-01/merchants_day1.csv`, `../cap-01/merchants_day2_multichange.csv`
- PIT fraud labels & leaks (`cap-04`): `../cap-04/fraud_labels.csv`, `../cap-04/feature_history.csv`
- Drift CSVs (`cap-05`): `../cap-05/baseline_features.csv`, `../cap-05/drifted_features.csv`
- Golden RAG eval suite (`cap-06`): `../cap-06/runbooks_corpus.jsonl`, `../cap-06/golden_v1.jsonl`
