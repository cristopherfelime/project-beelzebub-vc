#!/usr/bin/env bash
set -euo pipefail

# Teardown + zero-billable-idle audit runner for Beelzebub Tier-2 GCP labs.
# 1. Runs `terraform -chdir=<lab-dir> destroy -auto-approve` when Terraform config exists.
# 2. Sweeps untagged Artifact Registry digests in <region>-docker.pkg.dev/<project-id>.
# 3. Cleans temporary `tmp/` objects inside non-state lab GCS buckets.
# 4. Runs `cloud_audit.py --strict-exit --json > CLOUD_AUDIT.json` (exit 2 if anything idle remains).

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <LAB_DIR> <PROJECT_ID> [LAB_ID] [REGION] [OUTPUT_JSON]" >&2
  exit 1
fi

LAB_DIR="$1"
PROJECT_ID="$2"
if [[ -d "${LAB_DIR}" ]]; then
  REAL_LAB_DIR="$(cd "${LAB_DIR}" && pwd -P)"
else
  REAL_LAB_DIR="${LAB_DIR%/}"
fi
LAB_BASENAME="$(basename "${REAL_LAB_DIR}")"
LAB_ID="${3:-${LAB_BASENAME}}"
REGION="${4:-us-central1}"
OUTPUT_JSON="${5:-CLOUD_AUDIT.json}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "${LAB_BASENAME}" == "bootstrap" || "${LAB_ID}" == "bootstrap" ]]; then
  echo "ERROR: Refusing to destroy bootstrap/ (state bucket, AR repo, billing budget, and WIF live there)." >&2
  exit 1
fi

echo "[1/4] Destroying Terraform stack(s) in '${REAL_LAB_DIR}' (project=${PROJECT_ID}, region=${REGION})..."
TF_DIRS=()
if [[ -d "${REAL_LAB_DIR}" ]]; then
  while IFS= read -r TF_DIR; do
    [[ -n "${TF_DIR}" ]] || continue
    REAL_TF_DIR="$(cd "${TF_DIR}" && pwd -P)"
    if [[ "$(basename "${REAL_TF_DIR}")" == "bootstrap" || "/${REAL_TF_DIR}/" == */bootstrap/* ]]; then
      echo "ERROR: Refusing to destroy bootstrap/ ('${REAL_TF_DIR}')." >&2
      exit 1
    fi
    TF_DIRS+=("${REAL_TF_DIR}")
  done < <(find "${REAL_LAB_DIR}" -maxdepth 2 -name '*.tf' -exec dirname {} + | sort -u)
fi
if [[ "${#TF_DIRS[@]}" -eq 0 ]]; then
  echo "      Skipping terraform destroy (no .tf files found in '${REAL_LAB_DIR}')."
else
  for REAL_TF_DIR in "${TF_DIRS[@]}"; do
    TF_VARS=(-var="project_id=${PROJECT_ID}")
    if grep -qE 'variable[[:space:]]+"region"' "${REAL_TF_DIR}"/*.tf 2>/dev/null; then
      TF_VARS+=(-var="region=${REGION}")
    fi
    echo "      Running terraform destroy in '${REAL_TF_DIR}'..."
    terraform -chdir="${REAL_TF_DIR}" destroy -auto-approve "${TF_VARS[@]}"
  done
fi

echo "[2/4] Sweeping untagged Artifact Registry digests in ${REGION}..."
if command -v gcloud > /dev/null 2>&1; then
  while IFS= read -r REPO; do
    [[ -n "${REPO}" ]] || continue
    REPO_SHORT="${REPO##*/}"
    PKG_PATH="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_SHORT}"
    while IFS= read -r IMAGE_REF; do
      [[ -n "${IMAGE_REF}" ]] || continue
      echo "      Deleting untagged digest ${IMAGE_REF}..."
      gcloud artifacts docker images delete "${IMAGE_REF}" --delete-tags --quiet || true
    done < <(gcloud artifacts docker images list "${PKG_PATH}" --include-tags --filter='NOT tags:*' --format='value[separator=@](package,version)' 2>/dev/null || true)
  done < <(gcloud artifacts repositories list --project="${PROJECT_ID}" --location="${REGION}" --format='value(name)' 2>/dev/null || true)

  echo "[3/4] Sweeping temporary tmp/ objects in non-state lab buckets..."
  while IFS= read -r BUCKET; do
    [[ -n "${BUCKET}" ]] || continue
    if [[ "${BUCKET}" == *-tf-state* ]]; then
      continue
    fi
    gcloud storage rm -r "gs://${BUCKET}/tmp/**" 2>/dev/null || true
  done < <(gcloud storage buckets list --project="${PROJECT_ID}" --format='value(name)' 2>/dev/null || true)
else
  echo "      gcloud CLI not found; skipping AR/GCS sweep."
fi

AUDIT_LOCATIONS="us-central1,us-east1,us-west1,asia-southeast1,asia-southeast2"
case ",${AUDIT_LOCATIONS}," in
  *",${REGION},"*) ;;
  *) AUDIT_LOCATIONS="${AUDIT_LOCATIONS},${REGION}" ;;
esac

echo "[4/4] Running 12-check zero-billable-idle audit -> ${OUTPUT_JSON}..."
set +e
python3 "${SCRIPT_DIR}/cloud_audit.py" \
  --project "${PROJECT_ID}" \
  --lab-id "${LAB_ID}" \
  --locations "${AUDIT_LOCATIONS}" \
  --json \
  --strict-exit > "${OUTPUT_JSON}"
AUDIT_EXIT=$?
set -e

echo "Audit complete (exit=${AUDIT_EXIT}). Report written to ${OUTPUT_JSON}."
exit "${AUDIT_EXIT}"
