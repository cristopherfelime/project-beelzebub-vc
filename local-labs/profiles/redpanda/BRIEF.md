# Profile 04: Redpanda -- Consumer Restart, Duplicates, and Malformed Event

- **Profile ID:** `redpanda` (Rollout Order: 4)
- **Lesson Links:** Chapters `2.2` (`ch-2-2`), `2.3` (`ch-2-3`)
- **Compose Project:** `beelzebub-lab-redpanda`
- **Pinned Image:** `docker.redpanda.com/redpandadata/redpanda:v24.2.8` (`pull_policy: never`)
- **Loopback Ports:** `127.0.0.1:19192` (Kafka API), `127.0.0.1:19644` (Admin API)
- **Minimum Resources (Unmeasured Baseline):** `1 CPU`, `1536 MB RAM`, `2048 MB disk`
- **Offline Alternative:** `--mode offline-fixture` (pure-Python partition log with offsets stored alongside an idempotent SQLite sink; see `incidents/inc-03-kafka-poison-dlq` and `exercises/data-platform`)

## Architecture Sketch

```text
  labctl.py (local host)
       |
       +--> docker compose -p beelzebub-lab-redpanda (isolated network: lab)
              |
              +--> redpanda:v24.2.8 (127.0.0.1:19192, 127.0.0.1:19644)
                    |-- topic: lab.payments (40 valid + 5 dup + 1 malformed = 46 records)
                    |-- topic: lab.payments.dlq (quarantined poison records)
                    +-- volume: redpanda-data (project-scoped, disposable)
```

## Deterministic Seed and Baseline

`seed` creates topics `lab.payments` and `lab.payments.dlq` and publishes 46 deterministic messages: 40 unique valid payment events (`evt-0001`..`evt-0040`), 5 redelivered duplicates of earlier `event_id` values, and 1 malformed JSON poison pill at offset `22`.

## Controlled Failure (`fault`)

Simulates a naive consumer that crashes on the malformed payload at offset `22` without committing or quarantining it, leaving consumer lag stuck at `24` and replaying offsets `15..21` on restart (creating 7 duplicate writes in a non-idempotent sink).

## Learner Task

Run an idempotent consumer backed by a unique `event_id` sink constraint and dead-letter quarantine so:
1. Consumer offsets advance to the high watermark (`lag = 0`).
2. Every valid event appears exactly once (`unique_rows = 40`, `duplicate_rows = 0`).
3. The malformed event is quarantined in `lab.payments.dlq` (`dlq_quarantined = 1`).

## Exact Commands

```bash
python3 local-labs/labctl.py check --profile redpanda --offline
python3 local-labs/labctl.py up --profile redpanda --offline
python3 local-labs/labctl.py seed --profile redpanda
python3 local-labs/labctl.py fault --profile redpanda
python3 local-labs/labctl.py verify --profile redpanda --report /tmp/lab-redpanda.json
python3 local-labs/labctl.py down --profile redpanda --report /tmp/lab-redpanda.json
```

## Expected Before / After Comparison

| Metric | Before (`fault`) | After (`verify`) |
| --- | --- | --- |
| Committed offset / High watermark | `22 / 46` (`lag = 24`) | `46 / 46` (`lag = 0`) |
| Unique valid events stored | `22` (incomplete) | `40` |
| Duplicate rows in sink | `7` | `0` |
| Malformed events quarantined (DLQ) | `0` | `1` |

## Explanation and Scoped Teardown

At-least-once delivery guarantees redeliveries on consumer restart, so downstream sinks must deduplicate on business `event_id` (e.g., `INSERT OR IGNORE` / `ON CONFLICT DO NOTHING`) while routing unparseable poison pills to a dead-letter topic so partition lag drains cleanly.

`down` runs `docker compose -p beelzebub-lab-redpanda down -v --remove-orphans` and removes only this profile's disposable state.
