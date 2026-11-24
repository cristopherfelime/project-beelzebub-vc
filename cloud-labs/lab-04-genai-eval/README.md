# Lab 04 — Bounded Vertex AI GenAI & Embeddings Evaluation (`$0` Idle)

This lab runs a **strictly capped 20-query evaluation** against Vertex AI pay-per-token Foundation Models (`gemini-2.5-flash` and `gemini-embedding-001`) in `us-central1` with **zero always-on infrastructure**.

## Why Pay-Per-Token APIs Beat Deployed Endpoints Under `$10/mo`

- **Deployed Vertex Endpoint (`g2-standard-4` + L4 GPU):** `~$450-$700/mo` even at 0 QPS.
- **Vertex Vector Search / Feature Store Online Nodes:** `~$100-$350/mo` minimum node uptime.
- **Pay-Per-Token `gemini-2.5-flash` + `gemini-embedding-001` (`lab-04`):** **`$0.00` idle cost**. A full 20-query evaluation capped at `256` output tokens costs **under `$0.02`** (well inside `$10/mo`).

---

## Hard Safety Caps in `run_bounded_eval.py`

1. `--max-queries` defaults to `20` and **hard-fails (`exit 2`)** if `< 1` or `> 20`.
2. `--max-output-tokens` defaults to `256` and **hard-fails (`exit 2`)** if `< 1` or `> 512`.
3. `--max-cost-usd` defaults to `0.25` and **hard-fails (`exit 2`)** if `<= 0` or `> 1.00`, AND aborts *before* sending requests if the worst-case projected spend exceeds the ceiling.
4. Uses `gcloud auth print-access-token` in `--live` mode (zero static JSON service account keys).

---

## Step-by-Step Usage

1. **Apply `$0`-idle API enablement + bounded eval artifact bucket (`us-central1`):**
   ```bash
   export PROJECT_ID="beelzebub-sandbox-01"
   export STATE_BUCKET="${PROJECT_ID}-tf-state"

   cd cloud-labs/lab-04-genai-eval
   terraform init \
     -backend-config="bucket=${STATE_BUCKET}" \
     -backend-config="prefix=cloud-labs/lab-04-genai-eval"

   terraform apply -var="project_id=${PROJECT_ID}"
   ```

2. **Run offline dry-run cost estimation first (`$0.00` spent):**
   ```bash
   python3 run_bounded_eval.py --dry-run --max-queries 20 --include-embeddings
   ```

3. **Run the bounded live Vertex AI eval (costs `~$0.01 - $0.02`):**
   ```bash
   python3 run_bounded_eval.py \
     --project "${PROJECT_ID}" \
     --region us-central1 \
     --live \
     --max-queries 20 \
     --max-output-tokens 256 \
     --max-cost-usd 0.25 \
     --include-embeddings \
     --output eval_report.json
   ```

4. **Tear down and run zero-billable-idle audit:**
   ```bash
   cd ../..
   ./cloud-labs/tools/teardown_lab.sh cloud-labs/lab-04-genai-eval "${PROJECT_ID}" lab-04-genai-eval
   ```
