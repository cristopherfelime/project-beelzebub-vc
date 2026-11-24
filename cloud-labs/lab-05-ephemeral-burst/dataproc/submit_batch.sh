#!/usr/bin/env bash
set -euo pipefail

# Lab 05 Sub-Track B: Auto-terminating Dataproc Serverless PySpark batch (<30m TTL, max 2 executors).
# Zero persistent GCE cluster; billing stops automatically when the batch finishes.

if [[ $# -lt 3 ]]; then
  echo "Usage: $0 <PROJECT_ID> <PYSPARK_SCRIPT_GCS_URI> <STAGING_BUCKET_NAME> [REGION]" >&2
  exit 1
fi

PROJECT_ID="$1"
PYSPARK_SCRIPT_URI="$2"
STAGING_BUCKET="${3#gs://}"
STAGING_BUCKET="${STAGING_BUCKET%/}"
REGION="${4:-us-central1}"
BATCH_ID="beelzebub-burst-$(date -u +%Y%m%d-%H%M%S)"

# Prerequisite: Dataproc Serverless requires Private Google Access enabled on the target VPC subnet
# (e.g., `gcloud compute networks subnets update default --region="${REGION}" --enable-private-ip-google-access`).
echo "Submitting bounded Dataproc Serverless batch '${BATCH_ID}' in ${REGION} (maxExecutors=2, ttl=30m)..."
echo "Note: target VPC subnet in ${REGION} must have Private Google Access enabled."

gcloud dataproc batches submit pyspark "${PYSPARK_SCRIPT_URI}" \
  --project="${PROJECT_ID}" \
  --region="${REGION}" \
  --batch="${BATCH_ID}" \
  --deps-bucket="gs://${STAGING_BUCKET}" \
  --ttl="30m" \
  --properties="spark.executor.instances=2,spark.dynamicAllocation.enabled=true,spark.dynamicAllocation.minExecutors=2,spark.dynamicAllocation.maxExecutors=2,spark.driver.cores=4,spark.executor.cores=4" \
  --labels="env=sandbox,managed_by=gcloud,budget_tier=gdp-10-monthly,lab=lab-05-ephemeral-burst"

echo "Batch '${BATCH_ID}' completed and auto-terminated with zero idle VMs."
