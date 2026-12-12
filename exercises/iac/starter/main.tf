# Starter Terraform stack for offline IaC security and FinOps repair drills.
# Do NOT apply this configuration to a live GCP project.

terraform {
  required_version = ">= 1.7.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = "asia-southeast1"
}

variable "project_id" {
  type = string
}

variable "min_instance_count" {
  type    = number
  default = 2
}

resource "google_service_account" "deployer" {
  account_id   = "starter-ci-deployer"
  display_name = "CI deployer service account"
}

resource "google_service_account_key" "ci_static_key" {
  service_account_id = google_service_account.deployer.name
}

resource "google_project_iam_member" "deployer_owner" {
  project = var.project_id
  role    = "roles/owner"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "starter-gh-pool"
  display_name              = "GitHub Actions Pool"
}

resource "google_iam_workload_identity_pool_provider" "github_oidc" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-oidc"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }

  attribute_mapping = {
    "google.subject"  = "assertion.sub"
    "attribute.actor" = "assertion.actor"
  }

  attribute_condition = "assertion.actor != ''"
}

resource "google_cloud_run_v2_service" "app" {
  name     = "starter-ingest-api"
  location = "asia-southeast1"
  ingress  = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"

  template {
    service_account = google_service_account.deployer.email

    scaling {
      min_instance_count = 2
      max_instance_count = 10
    }

    containers {
      image = "asia-southeast1-docker.pkg.dev/example/repo/app:latest"

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
        cpu_idle = false
      }
    }
  }
}
