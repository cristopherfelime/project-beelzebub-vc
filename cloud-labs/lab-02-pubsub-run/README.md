# Lab 02 — Event-Driven Pub/Sub + DLQ + Scale-to-Zero Cloud Run v2 (`$0` Idle)

This lab builds an asynchronous event pipeline with **zero idle cost**:
- Primary Pub/Sub topic (`beelzebub-events`) pushing authenticated OIDC tokens to a Cloud Run v2 worker (`min_instance_count = 0`, `cpu_idle = true`).
- Dead-Letter Topic (`beelzebub-events-dlq`) + pull inspection subscription after `max_delivery_attempts = 5`.
- Explicit IAM grants for the Google-managed **Pub/Sub Service Agent** (`service-<PROJECT_NUMBER>@gcp-sa-pubsub.iam.gserviceaccount.com`) so DLQ forwarding and OIDC push token minting work reliably without silent 403/permission-denied drops.
- `INGRESS_TRAFFIC_ALL` + IAM `roles/run.invoker` (`$0/mo` LB cost instead of `$18+/mo` Internal Cloud Load Balancer).

---

## Why Explicit Pub/Sub Service Agent IAM Is Required

1. **OIDC Push Minting:** Pub/Sub calls `iamcredentials.generateIdToken` as `service-<PROJECT_NUMBER>@gcp-sa-pubsub.iam.gserviceaccount.com` on behalf of the `pubsub_push_invoker` service account (`roles/iam.serviceAccountTokenCreator`).
2. **Dead-Letter Topic Forwarding:** When a push message fails 5 times, Pub/Sub acts as both subscriber on the source subscription (`roles/pubsub.subscriber`) and publisher onto the DLQ topic (`roles/pubsub.publisher`). Missing either binding leaves failing messages stuck until retention expires instead of routing to the DLQ!

---

## Walkthrough & Poison-Message Drill

1. **Apply Terraform (`us-central1`):**
   ```bash
   export PROJECT_ID="beelzebub-sandbox-01"
   export STATE_BUCKET="${PROJECT_ID}-tf-state"

   cd cloud-labs/lab-02-pubsub-run
   terraform init \
     -backend-config="bucket=${STATE_BUCKET}" \
     -backend-config="prefix=cloud-labs/lab-02-pubsub-run"

   terraform apply -var="project_id=${PROJECT_ID}"
   ```

2. **Publish a valid test event & a malformed poison event:**
   ```bash
   gcloud pubsub topics publish beelzebub-events \
     --message='{"event_id":"evt-001","status":"ok"}'

   # If your Cloud Run container returns HTTP 400/500 on malformed JSON, Pub/Sub retries 5x
   # with exponential backoff and routes the payload into beelzebub-events-dlq.
   gcloud pubsub topics publish beelzebub-events \
     --message='not-valid-json-poison'
   ```

3. **Inspect the Dead-Letter Queue pull subscription:**
   ```bash
   gcloud pubsub subscriptions pull beelzebub-events-dlq-pull --auto-ack --limit=5
   ```

4. **Tear down and run zero-billable-idle audit:**
   ```bash
   cd ../..
   ./cloud-labs/tools/teardown_lab.sh cloud-labs/lab-02-pubsub-run "${PROJECT_ID}" lab-02-pubsub-run
   ```
