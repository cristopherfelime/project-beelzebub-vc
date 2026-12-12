# Profile 08: Local Model -- Retrieval Strategy Comparison on Held-Out Documents

- **Profile ID:** `local-model` (Rollout Order: 8)
- **Lesson Links:** Chapters `6.3` (`ch-6-3`), `6.4` (`ch-6-4`), `6.5` (`ch-6-5`)
- **Compose Project:** `beelzebub-lab-local-model`
- **Pinned Image:** `ghcr.io/ggml-org/llama.cpp:server-b5000` (`pull_policy: never`)
- **Loopback Port:** `127.0.0.1:18081` (llama.cpp HTTP server `8080`)
- **Optional Local Model:** User-supplied licensed `.gguf` file via `--model-path` or `BEELZEBUB_LOCAL_MODEL_PATH` (mounted read-only)
- **Minimum Resources (Unmeasured Baseline):** `4 CPU`, `6144 MB RAM`, `1024 MB disk` (plus user model size)
- **Offline Alternative:** `--mode offline-fixture` (stdlib keyword-overlap vs BM25 vs hybrid BM25+trigram retrieval with extractive grounded answers; see `incidents/inc-05-rag-injection-mrl` and `exercises/genai`)

## Architecture Sketch

```text
  labctl.py (local host)
       |
       +--> docker compose -p beelzebub-lab-local-model (isolated network: lab)
              |
              +--> llama.cpp:server-b5000 (127.0.0.1:18081 -> 8080)
                    |-- ${BEELZEBUB_LOCAL_MODEL_PATH}:/models/local.gguf:ro
                    +-- evaluated offline against model_eval_spec.json (10 docs, 8 queries)
```

## Deterministic Seed and Baseline

`seed` validates `model_eval_spec.json` (10 synthetic engineering runbook documents, 8 held-out queries with ground-truth relevant IDs, fixed `temperature = 0.0`, `seed = 42`, `top_k = 3`) and records only the privacy-safe model filename (never an absolute host path).

## Controlled Failure (`fault`)

Runs the naive unweighted keyword-overlap retriever (`keyword_overlap`). Common words and morphological/phrase drift cause misses on held-out queries (low `recall@3` and `MRR`), recording concrete failing query IDs.

## Learner Task

Compare `keyword_overlap`, `bm25`, and `hybrid_bm25_trigram` retrieval on the held-out set and verify:
1. Model identifier (basename only) and deterministic decoding settings are recorded.
2. `recall@3` and `MRR` improve measurably from `keyword_overlap` to `hybrid_bm25_trigram`.
3. Each answer cites the expected source and only retrieved document IDs (`[doc-XX]`).
4. Average retrieval latency and concrete failure example IDs are captured.

## Exact Commands

```bash
# Optional: point to a licensed local .gguf file before local-service mode
export BEELZEBUB_LOCAL_MODEL_PATH=/path/to/your-licensed-model.gguf

python3 local-labs/labctl.py check --profile local-model --offline
python3 local-labs/labctl.py up --profile local-model --offline
python3 local-labs/labctl.py seed --profile local-model
python3 local-labs/labctl.py fault --profile local-model
python3 local-labs/labctl.py verify --profile local-model --report /tmp/lab-llm.json
python3 local-labs/labctl.py down --profile local-model --report /tmp/lab-llm.json
```

## Expected Before / After Comparison

| Metric | Before (`keyword_overlap`) | After (`hybrid_bm25_trigram`) |
| --- | --- | --- |
| `recall@3` | `< 0.70` | `>= 0.85` (strictly higher) |
| `MRR` | `< 0.60` | `>= 0.75` (strictly higher) |
| Expected source cited | Measured on baseline | Target 1.0 |

In local-service mode the hybrid step sends each synthetic question and three excerpts to the loopback model server. Wait for the model to load before verifying. The report separates retrieval time from generation time and lists missed query IDs. Offline fixture mode uses the top document title as an extractive answer. This citation check measures source selection. Read the answers separately to judge factual accuracy.

## Explanation and Scoped Teardown

Evaluating retrieval separately from generation (using `recall@3`, `MRR`, and explicit citation grounding) prevents model fluency from masking retrieval misses. Combining IDF-weighted BM25 with character n-gram overlap handles identifier variations and technical morphology cleanly without remote API calls.

`down` runs `docker compose -p beelzebub-lab-local-model down -v --remove-orphans` and never modifies or deletes the user-supplied read-only model file.
