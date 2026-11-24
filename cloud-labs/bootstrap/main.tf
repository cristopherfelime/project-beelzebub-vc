terraform {
  required_version = ">= 1.7.0"

  # Parameterized GCS backend: supply -backend-config="bucket=..." and -backend-config="prefix=..."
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

locals {
  common_labels = {
    env         = "sandbox"
    managed_by  = "terraform"
    budget_tier = "gdp-10-monthly"
    lab         = "bootstrap"
  }

  enabled_services = toset([
    "artifactregistry.googleapis.com",
    "billingbudgets.googleapis.com",
    "cloudbilling.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "pubsub.googleapis.com",
    "run.googleapis.com",
    "storage.googleapis.com",
    "sts.googleapis.com",
  ])
}

resource "google_project_service" "required" {
  for_each = local.enabled_services

  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

# Terraform remote state bucket in us-central1 (Always Free 5 GB US single-region).
resource "google_storage_bucket" "tf_state" {
  depends_on = [google_project_service.required]

  name                        = var.state_bucket_name
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  labels                      = local.common_labels

  versioning {
    enabled = true
  }

  soft_delete_policy {
    retention_duration_seconds = 0
  }

  # Keep only the 5 newest state versions to prevent silent storage creep.
  lifecycle_rule {
    condition {
      num_newer_versions = 5
    }
    action {
      type = "Delete"
    }
  }
}

# Artifact Registry repository capped via automated keep-2 + 1-day sweep (< 0.5 GB free tier).
resource "google_artifact_registry_repository" "lab_images" {
  depends_on = [google_project_service.required]

  location               = var.region
  repository_id          = var.artifact_repo_id
  description            = "Container images for Beelzebub Tier-2 labs (keep-2 cost guard)."
  format                 = "DOCKER"
  cleanup_policy_dry_run = false
  labels                 = local.common_labels

  cleanup_policies {
    id     = "keep-minimum-2-versions"
    action = "KEEP"
    most_recent_versions {
      keep_count = 2
    }
  }

  cleanup_policies {
    id     = "delete-older-versions-after-1d"
    action = "DELETE"
    condition {
      tag_state  = "ANY"
      older_than = "86400s"
    }
  }
}
