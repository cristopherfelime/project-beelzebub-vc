# Lab 05 — Ephemeral `< 2h` Same-Session Burst Labs (Destroy Before Closing Terminal)

Lab 05 demonstrates distributed systems that **DO incur hourly charges while active** (GKE Autopilot, Dataproc Serverless, and Vertex AI KFP v2). Every burst in this directory MUST obey the **Same-Session `< 2h` Rule**:

1. Provision / submit at the start of a single focused study session.
2. Cap scale aggressively (`maxExecutors = 2`, `--ttl=30m`, CPU-only `e2-standard-4`, zero paid Load Balancers via `kubectl port-forward`, KFP `enable_caching = True`).
3. Destroy **immediately** in the same session and verify `zeroBillableIdle: true` with `tools/teardown_lab.sh`.

---

## Sub-Track A: GKE Autopilot (`gke/main.tf`) — Verified via `kubectl port-forward`

- **Why NO `type: LoadBalancer` Service or Gateway:** A GCP Load Balancer forwarding rule costs `~$18+/mo` minimum + hourly proxy charges. Use a Kubernetes `ClusterIP` service and verify locally via `kubectl port-forward` (`$0` networking fee).
- **Same-session cost (~2 hours):** `~$0.10 - $0.25` total. Leaving an Autopilot cluster running 24/7 costs `$70+/mo` in cluster management + pod vCPU/RAM.

```bash
export PROJECT_ID="beelzebub-sandbox-01"
export STATE_BUCKET="${PROJECT_ID}-tf-state"

cd cloud-labs/lab-05-ephemeral-burst/gke
terraform init \
  -backend-config="bucket=${STATE_BUCKET}" \
  -backend-config="prefix=cloud-labs/lab-05-gke"
terraform apply -var="project_id=${PROJECT_ID}"

gcloud container clusters get-credentials lab05-autopilot-burst --region us-central1

# Verify with zero paid LoadBalancer using ClusterIP + port-forward:
kubectl create deployment hello --image=us-docker.pkg.dev/cloudrun/container/hello --port=8080
kubectl rollout status deployment/hello --timeout=180s
kubectl expose deployment hello --type=ClusterIP --port=80 --target-port=8080
kubectl port-forward svc/hello 8080:80 &
PF_PID=$!
sleep 2
curl -sf http://127.0.0.1:8080/
kill "${PF_PID}"

# MANDATORY SAME-SESSION DESTROY + AUDIT:
cd ../../..
./cloud-labs/tools/teardown_lab.sh cloud-labs/lab-05-ephemeral-burst/gke "${PROJECT_ID}" lab-05-ephemeral-burst
```

---

## Sub-Track B: Dataproc Serverless (`dataproc/submit_batch.sh`)

- Auto-terminates as soon as the PySpark batch finishes (with `--ttl=30m` safety cutoff and `maxExecutors=2`) — zero persistent master/worker cluster left idle.
- **VPC prerequisite:** Dataproc Serverless requires **Private Google Access** enabled on the subnet in your chosen region (`gcloud compute networks subnets update default --region=us-central1 --enable-private-ip-google-access`).

```bash
chmod +x cloud-labs/lab-05-ephemeral-burst/dataproc/submit_batch.sh
./cloud-labs/lab-05-ephemeral-burst/dataproc/submit_batch.sh \
  "${PROJECT_ID}" \
  "gs://${PROJECT_ID}-lakehouse-landing/jobs/sample_spark.py" \
  "${PROJECT_ID}-lakehouse-landing"
```

---

## Sub-Track C: Cached CPU-Only Vertex KFP v2 Pipeline (`vertex-kfp/run_cpu_pipeline.py`)

- Runs purely on `e2-standard-4` CPU workers with `enable_caching = True` (so re-runs reuse completed steps at `$0` compute), zero GPUs, and zero deployed Vertex Endpoints.

```bash
# Offline spec + cache/CPU guardrail verification ($0):
python3 cloud-labs/lab-05-ephemeral-burst/vertex-kfp/run_cpu_pipeline.py --dry-run

# Optional live submission (requires kfp + google-cloud-aiplatform):
python3 cloud-labs/lab-05-ephemeral-burst/vertex-kfp/run_cpu_pipeline.py \
  --project "${PROJECT_ID}" \
  --staging-bucket "gs://${PROJECT_ID}-genai-eval" \
  --submit
```
