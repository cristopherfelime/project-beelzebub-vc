variable "project_id" {
  type = string
}

variable "region" {
  type = string
}

variable "service_name" {
  type = string

  validation {
    condition     = length(var.service_name) >= 1 && length(var.service_name) <= 21
    error_message = "service_name must be <= 21 characters so <service_name>-deployer fits GCP's 30-character SA ID cap."
  }
}

variable "container_image" {
  type = string
}

variable "min_instance_count" {
  type    = number
  default = 0
}

variable "max_instance_count" {
  type    = number
  default = 10
}

variable "github_org" {
  type = string
}

variable "github_repo" {
  type = string
}

variable "github_branch" {
  type    = string
  default = "refs/heads/main"
}

variable "deployer_roles" {
  type = list(string)
}

variable "ingress" {
  description = "Cloud Run ingress policy. Use INGRESS_TRAFFIC_ALL + IAM roles/run.invoker ($0/mo LB cost) for $10/mo sandbox labs; INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER requires a Cloud Load Balancer forwarding rule (~$18/mo+ minimum)."
  type        = string
  default     = "INGRESS_TRAFFIC_ALL"

  validation {
    condition = contains(
      [
        "INGRESS_TRAFFIC_ALL",
        "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER",
        "INGRESS_TRAFFIC_INTERNAL_ONLY",
      ],
      var.ingress,
    )
    error_message = "ingress must be a valid Cloud Run v2 IngressTraffic enum."
  }
}

variable "invoker_members" {
  description = "IAM principals granted roles/run.invoker on the Cloud Run service (e.g., serviceAccount:caller@...)."
  type        = list(string)
  default     = []
}

locals {
  github_repository = "${var.github_org}/${var.github_repo}"
}

resource "google_service_account" "runtime" {
  account_id   = "${var.service_name}-runtime"
  display_name = "Dedicated runtime SA for ${var.service_name}"
}

resource "google_service_account" "deployer" {
  account_id   = "${var.service_name}-deployer"
  display_name = "Keyless WIF CI deployer SA for ${var.service_name}"
}

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "${var.service_name}-gh-pool"
  display_name              = "GitHub Actions OIDC Pool"
  description               = "Keyless OIDC federation restricted to ${local.github_repository}"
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

  attribute_condition = "assertion.repository == '${local.github_repository}' && assertion.ref == '${var.github_branch}'"
}

resource "google_service_account_iam_member" "deployer_wif_user" {
  service_account_id = google_service_account.deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${local.github_repository}"
}

resource "google_project_iam_member" "deployer_least_privilege" {
  for_each = toset(var.deployer_roles)

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

resource "google_service_account_iam_member" "deployer_act_as_runtime" {
  service_account_id = google_service_account.runtime.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.deployer.email}"
}

resource "google_cloud_run_v2_service" "app" {
  name                = var.service_name
  location            = var.region
  ingress             = var.ingress
  deletion_protection = false

  template {
    service_account = google_service_account.runtime.email

    scaling {
      min_instance_count = var.min_instance_count
      max_instance_count = var.max_instance_count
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

resource "google_cloud_run_v2_service_iam_member" "invoker" {
  for_each = toset(var.invoker_members)

  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.app.name
  role     = "roles/run.invoker"
  member   = each.value
}

output "cloud_run_uri" {
  value = google_cloud_run_v2_service.app.uri
}

output "workload_identity_provider" {
  value = google_iam_workload_identity_pool_provider.github_oidc.name
}

output "deployer_service_account_email" {
  value = google_service_account.deployer.email
}

output "runtime_service_account_email" {
  value = google_service_account.runtime.email
}
