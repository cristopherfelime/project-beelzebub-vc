# Lab 03 — CPU ONNX FastAPI ML Serving on Cloud Run v2 + Canary Rollout (`$0` Idle)

This lab deploys an authenticated ML inference endpoint on Cloud Run v2 with:
- **Zero idle compute cost:** `min_instance_count = 0`, `max_instance_count = 3`, `cpu_idle = true`.
- **Zero `$18/mo` Load Balancer:** `INGRESS_TRAFFIC_ALL` + IAM `roles/run.invoker` (callers present an identity token).
- **CPU Thread Guardrails:** `OMP_NUM_THREADS=1` and `ORT_INTRA_OP_NUM_THREADS=1` so ONNX Runtime does not oversubscribe threads on a 1 vCPU container.
- **Secret Manager Shell:** Creates only the Secret Manager secret resource and grants `roles/secretmanager.secretAccessor` to the runtime SA (never hardcode secret payloads in Terraform state; keep active versions `<= 6` for Always Free).
- **90/10 Canary Split + Digest-Pinned CI:** Uses `steps.build_push.outputs.digest` (`@sha256:...`) via keyless GitHub OIDC.

---

## 1. Apply Infrastructure & Add Out-of-Band Secret Version

```bash
export PROJECT_ID="beelzebub-sandbox-01"
export STATE_BUCKET="${PROJECT_ID}-tf-state"

cd cloud-labs/lab-03-ml-serving
terraform init \
  -backend-config="bucket=${STATE_BUCKET}" \
  -backend-config="prefix=cloud-labs/lab-03-ml-serving"

terraform apply \
  -var="project_id=${PROJECT_ID}" \
  -var="invoker_members=[\"user:$(gcloud config get-value account)\"]"
```

Add an out-of-band secret version (stays within the 6 active versions Always Free limit) and optionally enable `enable_secret_env = true`:

```bash
printf '%s' "sandbox-salt-only-for-test" | \
  gcloud secrets versions add lab03-model-api-salt --data-file=-
```

---

## 2. Authenticated Invocation (Zero Public Exposure, Zero Paid LB)

Use your developer `authorized_user` identity token directly (note `--audiences` on `gcloud auth print-identity-token` only works with service-account credentials or `--impersonate-service-account=<SA_EMAIL>`, as used in `deploy-canary.yml`):

```bash
export SERVICE_URL="$(terraform output -raw service_uri)"
curl -sf -H "Authorization: Bearer $(gcloud auth print-identity-token)" \
  "${SERVICE_URL}/healthz"
# Alternative when local Cloud Run invoker proxy is preferred:
# gcloud run services proxy lab03-ml-serving --region us-central1
```

---

## 3. Manual 90/10 Canary Traffic Split & Instant Rollback

1. Pin the known-good revision with the `stable` tag before deploying the canary candidate (preserve an already-pinned concrete `stable` tag if present, otherwise select the highest-percent active concrete revision, falling back to `latestReadyRevisionName` only on initial deploy):
   ```bash
   export SERVICE_JSON="$(gcloud run services describe lab03-ml-serving --region us-central1 --format=json)"
   export STABLE_REV="$(python3 -c '
   import json, sys
   data = json.load(sys.stdin)
   status = data.get("status") or {}
   traffic = [t for t in (status.get("traffic") or []) if isinstance(t, dict)]
   has_pinned_stable = any(
       t.get("tag") == "stable" and t.get("revisionName") and not t.get("latestRevision")
       for t in traffic
   )
   if not has_pinned_stable:
       concrete = [
           t for t in traffic
           if t.get("revisionName") and int(t.get("percent") or 0) > 0 and not t.get("latestRevision")
       ]
       serving = concrete or [t for t in traffic if t.get("revisionName") and int(t.get("percent") or 0) > 0]
       if serving:
           print(max(serving, key=lambda t: int(t.get("percent") or 0))["revisionName"])
       elif status.get("latestReadyRevisionName"):
           print(status["latestReadyRevisionName"])
   ' <<< "${SERVICE_JSON}")"
   if [[ -n "${STABLE_REV}" ]]; then
     gcloud run services update-traffic lab03-ml-serving \
       --region us-central1 \
       --update-tags "stable=${STABLE_REV}"
   fi
   ```
2. Deploy a candidate revision tagged `canary` with zero initial traffic:
   ```bash
   gcloud run deploy lab03-ml-serving \
     --region us-central1 \
     --image "us-central1-docker.pkg.dev/${PROJECT_ID}/beelzebub-labs/ml-serving@sha256:<64-hex-digest>" \
     --min-instances 0 --max-instances 3 --cpu-throttling \
     --ingress all --no-allow-unauthenticated \
     --no-traffic --tag canary
   ```
3. Smoke-test the tagged canary revision via its tag URL, then split `90/10` between `stable` and `canary`:
   ```bash
   export CANARY_URL="$(gcloud run services describe lab03-ml-serving --region us-central1 --format=json | python3 -c '
   import json, sys
   data = json.load(sys.stdin)
   for entry in (data.get("status") or {}).get("traffic") or []:
       if isinstance(entry, dict) and entry.get("tag") == "canary" and entry.get("url"):
           print(entry["url"])
           break
   ')"
   curl -sf -H "Authorization: Bearer $(gcloud auth print-identity-token)" "${CANARY_URL}/healthz"

   gcloud run services update-traffic lab03-ml-serving \
     --region us-central1 \
     --to-tags "stable=90,canary=10"
   ```
4. Instant rollback (`100%` back to the `stable` tag) if p99 latency or error rate regresses (never pass `--to-latest`, which routes 100% to the newest canary revision):
   ```bash
   gcloud run services update-traffic lab03-ml-serving \
     --region us-central1 \
     --to-tags "stable=100"
   # Or pin an explicit healthy revision:
   # gcloud run services update-traffic lab03-ml-serving --region us-central1 --to-revisions "${STABLE_REV}=100"
   ```

---

## 4. Teardown & Audit

```bash
cd ../..
./cloud-labs/tools/teardown_lab.sh cloud-labs/lab-03-ml-serving "${PROJECT_ID}" lab-03-ml-serving
```
