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
  description = "Vertex AI US Always Free / Tier-1 region (defaults to us-central1)."
  type        = string
  default     = "us-central1"

  validation {
    condition     = contains(["us-central1", "us-east1", "us-west1"], var.region)
    error_message = "Use a US Always Free single-region (us-central1, us-east1, or us-west1)."
  }
}

locals {
  common_labels = {
    env         = "sandbox"
    managed_by  = "terraform"
    budget_tier = "gdp-10-monthly"
    lab         = "lab-04-genai-eval"
  }
}

# Pay-per-token Vertex AI + 7-day auto-deleted US-regional GCS bucket ($0 idle cost).
# Zero google_vertex_ai_endpoint_deployment or google_vertex_ai_index_endpoint resources.
resource "google_project_service" "genai_apis" {
  for_each = toset([
    "aiplatform.googleapis.com",
    "iam.googleapis.com",
    "storage.googleapis.com",
  ])

  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

resource "google_service_account" "eval_runner" {
  depends_on = [google_project_service.genai_apis]

  account_id   = "lab04-genai-eval"
  display_name = "Least-privilege Vertex AI pay-per-token eval SA"
}

resource "google_project_iam_member" "eval_vertex_user" {
  project = var.project_id
  role    = "roles/aiplatform.user"
  member  = "serviceAccount:${google_service_account.eval_runner.email}"
}

resource "google_storage_bucket" "eval_artifacts" {
  depends_on = [google_project_service.genai_apis]

  name                        = "${var.project_id}-genai-eval"
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = true
  labels                      = local.common_labels

  soft_delete_policy {
    retention_duration_seconds = 0
  }

  lifecycle_rule {
    condition {
      age = 7
    }
    action {
      type = "Delete"
    }
  }
}

output "eval_artifacts_bucket" {
  description = "US-regional GCS bucket for bounded evaluation JSON reports."
  value       = google_storage_bucket.eval_artifacts.name
}

output "eval_runner_service_account" {
  description = "Least-privilege service account email for bounded Vertex AI calls."
  value       = google_service_account.eval_runner.email
}
