# Beelzebub Tier-2B Optional Google Colab GPU Burst Labs (200 CU/mo Pool)

This directory contains optional, hands-on GPU notebooks engineered for **Acts 4-6** (`MLOps` and `Applied GenAI`) using the **200 Compute Units (CUs) per month** included in **Google AI Pro**, at **`$0` extra GCP billing**.

> **Architectural Boundary (Tier-1 vs. Tier-2A vs. Tier-2B):**
> - **Tier-1 (`src/`, `exercises/`, `incidents/`, `capstones/tools/`) stays 100% offline and GPU-free forever.** Every core chapter, WASM SQLite drill, pytest kata, noisy incident, and capstone verifier runs locally with zero internet or GPU access.
> - **Tier-2B (`colab-labs/`) is strictly optional GPU burst practice** so you never need to spin up `$450-$700/month` 24/7 Vertex AI L4/A100 endpoints inside your `$10/mo` GCP Developer Program sandbox.

---

## 1. The 4-Pool Learning & Engineering Workflow

Beelzebub v3.1 separates daily study and execution across four complementary compute pools to keep your costs near zero while giving you production-grade GPU and cloud experience:

| Pool | Surface | Cost Envelope | Primary Role in Beelzebub |
| :--- | :--- | :--- | :--- |
| **1. Local Coding & Offline Verification** | Antigravity / WSL2 + Browser App | **`$0`** (100% offline) | Read the 54 chapters, run the 7 interactive simulators and SQLite WASM crucible, solve Python/SQL/DSA/GenAI/Data-Platform/Privacy/IaC katas, debug all 10 noisy incidents, and run offline capstone verifiers. |
| **2. Socratic Coaching & Capstone Grading** | Google AI Studio (Web UI) | **`$0` API spend** | Paste `<AiStudioTip />` context prompts for math derivations, staff architecture pushback, interview roleplay, and `GRADE_REPORT.json` capstone rubric grading. |
| **3. Tier-2B GPU Burst Labs (This Directory)** | Google Colab (`colab-labs/`) | **200 CUs/mo included in Google AI Pro** (`$0` extra GCP spend) | Run real NVIDIA L4 / A100 bursts for GPU GBDT + TreeSHAP + ONNX parity, PyTorch BF16 AMP + `torch.profiler`, `vLLM` PagedAttention + KV-cache benchmarks, QLoRA SFT/DPO, and Hybrid RAG reranking. |
| **4. Tier-2A Ephemeral Live Cloud Labs** | GCP CLI + Terraform (`cloud-labs/`) | **`$10/mo` GDP recurring credit + Always Free Tier** | Practice BigQuery partitioning, Pub/Sub -> Cloud Run scale-to-zero, canary rollouts, bounded Gemini evals, and `<2h` GKE/Dataproc bursts in `us-central1` with `EXCLUDE_ALL_CREDITS` budgets and `$0`-idle verification (`cloud_audit.py`). |

---

## 2. Dynamic Compute Unit (CU) Burn Table

**Important:** Google Colab Compute Unit burn rates are **dynamic approximations** that fluctuate with regional demand, runtime availability, and backend capacity. Always monitor the **Resources** panel in the Colab UI (or the VS Code Colab extension) during active sessions.

| Runtime Accelerator | Memory | Approx. Dynamic Burn Rate | Approx. Hours per 200 CUs | Best Beelzebub Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **High-RAM CPU** | Extended System RAM | `~0.1-0.2 CU/hr` | `~1000-2000 hrs` | Syntax dry-runs, CPU data prep, non-GPU verification |
| **NVIDIA T4** | `15 GB VRAM` | `~1.1-1.9 CU/hr` | `~105-180 hrs` | Legacy FP16 (`GradScaler`) fallback experiments (no native BF16 tensor cores) |
| **NVIDIA L4 (DEFAULT BEST VALUE)** | `22.5 GB VRAM` | `~1.6 CU/hr` | `~125 hrs` | **Default for Acts 4-6** (`colab-01`..`colab-05`): native BF16, 4-bit QLoRA, `vLLM` 1.5B-7B inference, `bge-reranker-v2-m3` |
| **TPU v5e-1** | `16 GB HBM` | `~1.3-1.8 CU/hr` | `~110-150 hrs` | Optional JAX / XLA TPU experimentation |
| **TPU v6e-1** | `32 GB HBM` | `~2.0-3.0 CU/hr` | `~66-100 hrs` | Larger XLA sequence / matrix workloads |
| **NVIDIA A100 (40 GB)** | `40 GB VRAM` | `~5.3 CU/hr` | `~37 hrs` | Optional larger QLoRA / longer-context `colab-04` bursts |
| **NVIDIA A100 (80 GB)** | `80 GB VRAM` | `~7.5 CU/hr` | `~26 hrs` | Full BF16 7B LoRA comparison or high-concurrency `vLLM` bursts (reserve strictly for heavy runs) |

### 90-Day FIFO Rollover Rule

Unused monthly Compute Units in your 200 CU/month allowance roll over and expire on a **90-day First-In, First-Out (FIFO)** schedule:
- When you run a GPU session, Colab deducts CUs from your **oldest active grant first** (FIFO).
- Any unused units expire **90 days** after they were granted rather than resetting strictly at day 30.
- Running all 5 Beelzebub Tier-2B labs once on **NVIDIA L4** burns roughly **5-12 CUs total** -- leaving ~94%+ of a single month's pool intact for repeated experiments.

---

## 3. Running Notebooks (Browser UI & VS Code Colab Extension)

### Option A: Browser Colab UI
1. Upload the target `colab-labs/colab-XX-.../lab.ipynb` file to Colab (or open from a private GitHub fork).
2. Select **Runtime -> Change runtime type -> L4 GPU** (or A100 only when experimenting with larger variants in `colab-04`).
3. Run cells top-to-bottom. The final cell saves `COLAB_RUN_SUMMARY.json` and automatically invokes `runtime.unassign()` to terminate the VM.

### Option B: VS Code Google Colab Extension Workflow
You can stay inside VS Code / WSL2 while bursting compute onto a Colab L4:
1. Install the official **Google Colab** extension in VS Code.
2. Open any local notebook directly (for example, `colab-labs/colab-02-pytorch-amp-profiler/lab.ipynb`).
3. Click **Select Kernel -> Colab -> New Colab Server** and pick **NVIDIA L4 GPU**.
4. Run cells inline inside VS Code and inspect `COLAB_RUN_SUMMARY.json` and any exported `.onnx` / adapter outputs locally or in the remote workspace.

> **CRITICAL IDLE-DRAIN WARNING (VS Code Colab Extension):**
> Closing a `.ipynb` editor tab or shutting down VS Code does **NOT** automatically terminate your remote Google Colab runtime! Idle GPU kernels continue burning Compute Units until timeout.
> **Always open the VS Code Google Colab extension sidebar when finished and explicitly Disconnect / Delete the active runtime** (in addition to letting the notebook's final `runtime.unassign()` cell run).

---

## 4. Strict Privacy & Zero-Secrets Rules

Every notebook in `colab-labs/` uses **synthetic datasets** and **public open-weights models** with zero API keys required. Protect your accounts and repositories with these non-negotiable rules:

1. **NEVER upload sensitive files to Colab:** Do not upload `.env` files, `~/.ssh/` private keys, GCP service account JSON keyfiles, production databases, or personal/proprietary customer data.
2. **NEVER hardcode tokens in notebook cells:** Do not paste API keys, access tokens, or bearer secrets into code cells or Markdown cells.
3. **Use Colab Secrets for optional tokens:** If you swap `MODEL_ID` to a gated HuggingFace model, store your token in the **Colab Secrets** vault (left sidebar key icon -> enable notebook access) and read it strictly at runtime via:
   ```python
   from google.colab import userdata
   hub_token = userdata.get("HF_TOKEN")
   ```
4. **Keep outputs stripped in git:** Notebook files committed to git maintain `"outputs": []` and `"execution_count": null` on every code cell (`COLAB_RUN_SUMMARY.json` stays local/untracked).

---

## 5. Mandatory Notebook Contract & `runtime.unassign()` Guard

Every `.ipynb` under `colab-labs/` obeys this 3-part safety contract:
1. **Cell 1 (Markdown):** Lab title, exact mapped Beelzebub chapter IDs and capstone ID, recommended GPU tier, estimated CU burn, and an explicit privacy / zero-secrets + runtime-disconnect warning.
2. **Cell 2 (Code):** Hardware telemetry check inspecting `torch.cuda.is_available()`, `torch.cuda.get_device_name(0)`, VRAM in GiB (`total_memory / 1024**3`), and BF16 support (`torch.cuda.is_bf16_supported()`), with a clean **CPU fallback** path so every notebook can also be syntax-checked or dry-run offline without crashing.
3. **Final Code Cell (`runtime.unassign()`):** Exports `COLAB_RUN_SUMMARY.json` (lab metadata, hardware telemetry, and benchmark metrics), prints an explicit download/save reminder, and ends with:
   ```python
   AUTO_UNASSIGN = True
   if AUTO_UNASSIGN:
       try:
           from google.colab import runtime
           runtime.unassign()
       except ImportError:
           print("Not running inside Google Colab; skipping runtime.unassign().")
   ```

---

## 6. Complete 5-Lab Catalog (`colab-01` .. `colab-05`)

| Lab Directory | Mapped Chapters & Capstone | Recommended Runtime | Est. CU / Run | Core Production Engineering Skills |
| :--- | :--- | :--- | :--- | :--- |
| [`colab-01-gbdt-shap-onnx/lab.ipynb`](./colab-01-gbdt-shap-onnx/lab.ipynb) | `ch-4-2`, `ch-4-3`, `ch-4-5`, `ch-4-6`, `cap-04` | **NVIDIA L4 (22.5 GB)** | `~0.5-1.0 CU` | Chronological train/val/test split (zero leakage), GPU XGBoost/LightGBM/CatBoost + Optuna PR-AUC sweep, Sigmoid vs. Isotonic calibration, asymmetric Bayes cost thresholding, `shap.TreeExplainer`, MLflow-style lineage JSON, and ONNX (`zipmap=False`) parity check via `onnxruntime` |
| [`colab-02-pytorch-amp-profiler/lab.ipynb`](./colab-02-pytorch-amp-profiler/lab.ipynb) | `ch-4-7`, `cap-04` | **NVIDIA L4 (22.5 GB)** | `~0.5-1.5 CU` | Live L4 reproduction & fix of `ch-4-7` Pain-First: `DataLoader` `num_workers=0` starvation vs. pinned/persistent workers, FP32 vs. native BF16 AMP (no `GradScaler`), `model.eval()` dropout/BatchNorm drift fix, `torch.inference_mode()` autograd VRAM leak fix, and `torch.profiler` summary tables |
| [`colab-03-vllm-kvcache-bench/lab.ipynb`](./colab-03-vllm-kvcache-bench/lab.ipynb) | `ch-5-2`, `ch-6-1`, `cap-05`, `cap-07` | **NVIDIA L4 (22.5 GB)** | `~1.0-2.0 CUs` | `vLLM` PagedAttention + prefix caching on GQA open weights, concurrency (`c = 1, 4, 16, 32`) & context sweep measuring TTFT/TPOT/tok-per-sec/KV occupancy vs. Beelzebub's Little's Law (`rho >= 0.8` knee) and GQA KV-cache byte formulas |
| [`colab-04-qlora-sft-dpo-budget/lab.ipynb`](./colab-04-qlora-sft-dpo-budget/lab.ipynb) | `ch-6-2`, `ch-6-6`, `cap-06` | **NVIDIA L4 (22.5 GB)** or **A100 (40/80 GB)** | `~2.0-6.0 CUs` | NF4 4-bit QLoRA (`prepare_model_for_kbit_training`, non-reentrant gradient checkpointing `use_reentrant=False`, `paged_adamw_8bit`) + compact SFT -> DPO alignment step comparing measured `max_memory_allocated()` against Beelzebub's VRAM budget model |
| [`colab-05-hybrid-rag-rerank-docling/lab.ipynb`](./colab-05-hybrid-rag-rerank-docling/lab.ipynb) | `ch-6-3`, `ch-6-5`, `ch-6-6`, `cap-06`, `cap-07` | **NVIDIA L4 (22.5 GB)** | `~1.0-2.0 CUs` | Layout-aware document parsing (`docling`/`marker-pdf`), BM25 + dense MRL embeddings proving L2 re-normalization after dimension truncation, Reciprocal Rank Fusion + `bge-reranker-v2-m3`, and debiased pairwise LLM-as-judge (`$0` API cost) |

---

## 7. Offline Structural Verification Gate

Before committing or launching notebooks, verify nbformat 4 structure, Python 3.12 `ast.parse` syntax across all non-magic lines, zero hardcoded keys/tokens, zero Unicode emojis, and the `runtime.unassign()` contract locally without any GPU:

```bash
exercises/python/.venv/bin/pytest -q colab-labs/tools/test_colab_labs.py
```
