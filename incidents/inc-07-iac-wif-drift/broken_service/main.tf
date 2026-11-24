terraform {
  required_version = ">= 1.6.0"

  backend "gcs" {
    bucket = "beelzebub-tf-state-prod"
    prefix = "ingest-api/prod"
  }
}

variable "project_id" {
  type    = string
  default = "beelzebub-prod-4410"
}

variable "region" {
  type    = string
  default = "asia-southeast1"
}

variable "service_name" {
  type    = string
  default = "beelzebub-ingest-api"
}

variable "container_image" {
  type    = string
  default = "asia-southeast1-docker.pkg.dev/beelzebub-prod-4410/apps/ingest-api@sha256:4f8d2c1b9a7e6d5c4b3a2f1e0d9c8b7a6f5e4d3c2b1a0f9e8d7c6b5a4f3e2d1c"
}

variable "github_org" {
  type    = string
  default = "beelzebub-org"
}

variable "github_repo" {
  type    = string
  default = "ingest-api"
}

variable "github_branch" {
  type    = string
  default = "refs/heads/main"
}

locals {
  github_repository = "${var.github_org}/${var.github_repo}"
}

resource "google_service_account" "runtime" {
  account_id   = "${var.service_name}-runtime"
  display_name = "Runtime SA for ${var.service_name}"
}

resource "google_service_account" "deployer" {
  account_id   = "${var.service_name}-deployer"
  display_name = "CI Deployer SA for ${var.service_name}"
}

resource "google_service_account_key" "deployer_key" {
  service_account_id = google_service_account.deployer.name
}

resource "google_project_iam_member" "deployer_access" {
  project = var.project_id
  role    = "roles/editor"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "${var.service_name}-gh-pool"
  display_name              = "GitHub Actions OIDC Pool"
}

resource "google_iam_workload_identity_pool_provider" "github_oidc" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-oidc"
  display_name                       = "GitHub Actions OIDC Provider"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }

  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.actor"      = "assertion.actor"
    "attribute.repository" = "assertion.repository"
    "attribute.ref"        = "assertion.ref"
  }

  attribute_condition = "assertion.repository.matches('.*')"
}

resource "google_service_account_iam_member" "deployer_wif_user" {
  service_account_id = google_service_account.deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/*"
}

resource "google_cloud_run_v2_service" "app" {
  name     = var.service_name
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"

  template {
    service_account = google_service_account.runtime.email

    scaling {
      min_instance_count = 3
      max_instance_count = 10
    }

    containers {
      image = var.container_image

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
        cpu_idle = true
      }
    }
  }
}
