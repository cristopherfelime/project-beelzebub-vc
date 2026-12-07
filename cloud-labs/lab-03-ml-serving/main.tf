terraform {
  required_version = ">= 1.7.0"

  backend "gcs" {}

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

variable "project_id" {
  description = "Dedicated sandbox GCP project ID."
  type        = string
}

variable "region" {
  description = "US Always Free primary region (defaults to us-central1 Tier-1)."
  type        = string
  default     = "us-central1"

  validation {
    condition     = contains(["us-central1", "us-east1", "us-west1"], var.region)
    error_message = "Use a US Always Free single-region (us-central1, us-east1, or us-west1)."
  }
}

variable "model_image" {
  description = "Artifact Registry digest-pinned FastAPI+ONNX container image."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

variable "stable_revision_name" {
  description = "Optional verified stable revision name when splitting 90% stable / 10% canary traffic."
  type        = string
  default     = ""
}

variable "deployer_service_account_email" {
  description = "Optional keyless GitHub deployer SA email (defaults to bootstrap beelzebub-ci-deployer)."
  type        = string
  default     = ""
}

variable "enable_secret_env" {
  description = "Set true only after populating version 1 of lab03-model-api-salt out-of-band."
  type        = bool
  default     = false
}

variable "invoker_members" {
  description = "IAM principals granted roles/run.invoker (replaces paid Load Balancer)."
  type        = list(string)
  default     = []
}

locals {
  common_labels = {
    env         = "sandbox"
    managed_by  = "terraform"
    budget_tier = "gdp-10-monthly"
    lab         = "lab-03-ml-serving"
  }

  ci_deployer_sa_email = (
    var.deployer_service_account_email != ""
    ? var.deployer_service_account_email
    : "beelzebub-ci-deployer@${var.project_id}.iam.gserviceaccount.com"
  )
}

resource "google_project_service" "apis" {
  for_each = toset([
    "iam.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
  ])

  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

resource "google_service_account" "serving_runtime" {
  depends_on = [google_project_service.apis]

  account_id   = "lab03-ml-serving-rt"
  display_name = "Dedicated runtime SA for Lab 03 FastAPI+ONNX Cloud Run service"
}

# Secret Manager shell only (no secret payload stored in Terraform state).
# Always Free allows up to 6 active secret versions total across the project.
resource "google_secret_manager_secret" "model_api_salt" {
  depends_on = [google_project_service.apis]

  secret_id = "lab03-model-api-salt"
  labels    = local.common_labels

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_iam_member" "runtime_secret_access" {
  project   = var.project_id
  secret_id = google_secret_manager_secret.model_api_salt.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.serving_runtime.email}"
}

resource "google_service_account_iam_member" "ci_deployer_act_as_runtime" {
  service_account_id = google_service_account.serving_runtime.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${local.ci_deployer_sa_email}"
}

resource "google_cloud_run_v2_service" "ml_serving" {
  depends_on = [
    google_project_service.apis,
    google_secret_manager_secret_iam_member.runtime_secret_access,
  ]

  name                = "lab03-ml-serving"
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = false
  labels              = local.common_labels

  lifecycle {
    ignore_changes = [template[0].containers[0].image, traffic]
  }

  template {
    service_account = google_service_account.serving_runtime.email
    labels          = local.common_labels

    scaling {
      min_instance_count = 0
      max_instance_count = 3
    }

    containers {
      image = var.model_image

      env {
        name  = "OMP_NUM_THREADS"
        value = "1"
      }

      env {
        name  = "ORT_INTRA_OP_NUM_THREADS"
        value = "1"
      }

      dynamic "env" {
        for_each = var.enable_secret_env ? [1] : []
        content {
          name = "MODEL_API_SALT"
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.model_api_salt.secret_id
              version = "latest"
            }
          }
        }
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "1Gi"
        }
        cpu_idle = true
      }
    }
  }

  # Initial deployment tags latest healthy revision as "stable";
  # when stable_revision_name is supplied, splits 90% stable / 10% canary.
  dynamic "traffic" {
    for_each = var.stable_revision_name == "" ? [1] : []
    content {
      type    = "TRAFFIC_TARGET_ALLOCATION_TYPE_LATEST"
      percent = 100
      tag     = "stable"
    }
  }

  dynamic "traffic" {
    for_each = var.stable_revision_name != "" ? [1] : []
    content {
      type     = "TRAFFIC_TARGET_ALLOCATION_TYPE_REVISION"
      revision = var.stable_revision_name
      percent  = 90
      tag      = "stable"
    }
  }

  dynamic "traffic" {
    for_each = var.stable_revision_name != "" ? [1] : []
    content {
      type    = "TRAFFIC_TARGET_ALLOCATION_TYPE_LATEST"
      percent = 10
      tag     = "canary"
    }
  }
}

resource "google_cloud_run_v2_service_iam_member" "ci_deployer_invoker" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.ml_serving.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${local.ci_deployer_sa_email}"
}

resource "google_cloud_run_v2_service_iam_member" "invokers" {
  for_each = toset(var.invoker_members)

  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.ml_serving.name
  role     = "roles/run.invoker"
  member   = each.value
}

output "service_uri" {
  description = "Cloud Run v2 ML serving HTTPS URI."
  value       = google_cloud_run_v2_service.ml_serving.uri
}

output "runtime_service_account_email" {
  description = "Dedicated runtime service account email."
  value       = google_service_account.serving_runtime.email
}

output "secret_id" {
  description = "Secret Manager shell ID (populate out-of-band, keep <= 6 active versions)."
  value       = google_secret_manager_secret.model_api_salt.secret_id
}
