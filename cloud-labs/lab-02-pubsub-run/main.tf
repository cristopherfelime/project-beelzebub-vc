terraform {
  required_version = ">= 1.7.0"

  backend "gcs" {}

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
    google-beta = {
      source  = "hashicorp/google-beta"
      version = "~> 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

provider "google-beta" {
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

variable "worker_image" {
  description = "Container image for the Pub/Sub push Cloud Run worker (digest-pinned AR image recommended)."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

data "google_project" "current" {
  depends_on = [google_project_service.apis]

  project_id = var.project_id
}

locals {
  common_labels = {
    env         = "sandbox"
    managed_by  = "terraform"
    budget_tier = "gdp-10-monthly"
    lab         = "lab-02-pubsub-run"
  }

  pubsub_service_agent = "serviceAccount:${google_project_service_identity.pubsub_sa.email}"
}

resource "google_project_service" "apis" {
  for_each = toset([
    "cloudresourcemanager.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "pubsub.googleapis.com",
    "run.googleapis.com",
  ])

  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

# Materialize the Google-managed Pub/Sub service agent before granting IAM so fresh projects do not race.
resource "google_project_service_identity" "pubsub_sa" {
  provider   = google-beta
  depends_on = [google_project_service.apis]

  project = var.project_id
  service = "pubsub.googleapis.com"
}

resource "google_service_account" "worker_runtime" {
  depends_on = [google_project_service.apis]

  account_id   = "lab02-event-worker"
  display_name = "Dedicated runtime SA for Lab 02 Pub/Sub Cloud Run worker"
}

resource "google_service_account" "pubsub_push_invoker" {
  depends_on = [google_project_service.apis]

  account_id   = "lab02-pubsub-invoker"
  display_name = "OIDC push invoker SA for Lab 02 Pub/Sub subscription"
}

# Allow Google-managed Pub/Sub service agent to mint OIDC tokens for pubsub_push_invoker.
resource "google_service_account_iam_member" "pubsub_token_creator" {
  service_account_id = google_service_account.pubsub_push_invoker.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = local.pubsub_service_agent
}

resource "google_pubsub_topic" "events" {
  depends_on = [google_project_service.apis]

  name   = "beelzebub-events"
  labels = local.common_labels
}

resource "google_pubsub_topic" "events_dlq" {
  depends_on = [google_project_service.apis]

  name   = "beelzebub-events-dlq"
  labels = local.common_labels
}

resource "google_pubsub_subscription" "events_dlq_pull" {
  name                       = "beelzebub-events-dlq-pull"
  topic                      = google_pubsub_topic.events_dlq.id
  ack_deadline_seconds       = 20
  message_retention_duration = "86400s"
  labels                     = local.common_labels
}

# Required by Pub/Sub dead_letter_policy before forwarding unacknowledged events to DLQ.
resource "google_pubsub_topic_iam_member" "pubsub_dlq_publisher" {
  project = var.project_id
  topic   = google_pubsub_topic.events_dlq.name
  role    = "roles/pubsub.publisher"
  member  = local.pubsub_service_agent
}

# Scale-to-zero Cloud Run v2 worker: $0 idle, INGRESS_TRAFFIC_ALL + IAM invoker ($0 LB).
resource "google_cloud_run_v2_service" "event_worker" {
  depends_on = [google_project_service.apis]

  name                = "lab02-event-worker"
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = false
  labels              = local.common_labels

  lifecycle {
    ignore_changes = [template[0].containers[0].image]
  }

  template {
    service_account = google_service_account.worker_runtime.email
    labels          = local.common_labels

    scaling {
      min_instance_count = 0
      max_instance_count = 3
    }

    containers {
      image = var.worker_image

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

resource "google_cloud_run_v2_service_iam_member" "pubsub_invoker" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.event_worker.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${google_service_account.pubsub_push_invoker.email}"
}

resource "google_pubsub_subscription" "events_push_sub" {
  depends_on = [
    google_pubsub_topic_iam_member.pubsub_dlq_publisher,
    google_service_account_iam_member.pubsub_token_creator,
    google_cloud_run_v2_service_iam_member.pubsub_invoker,
  ]

  name                 = "beelzebub-events-push"
  topic                = google_pubsub_topic.events.id
  ack_deadline_seconds = 30
  labels               = local.common_labels

  push_config {
    push_endpoint = google_cloud_run_v2_service.event_worker.uri

    oidc_token {
      service_account_email = google_service_account.pubsub_push_invoker.email
      audience              = google_cloud_run_v2_service.event_worker.uri
    }
  }

  dead_letter_policy {
    dead_letter_topic     = google_pubsub_topic.events_dlq.id
    max_delivery_attempts = 5
  }

  retry_policy {
    minimum_backoff = "10s"
    maximum_backoff = "60s"
  }
}

# Required by Pub/Sub dead_letter_policy to acknowledge & remove messages from the source sub.
resource "google_pubsub_subscription_iam_member" "pubsub_source_subscriber" {
  project      = var.project_id
  subscription = google_pubsub_subscription.events_push_sub.name
  role         = "roles/pubsub.subscriber"
  member       = local.pubsub_service_agent
}

output "event_worker_uri" {
  description = "Cloud Run v2 worker HTTPS URI (IAM-authenticated, scale-to-zero)."
  value       = google_cloud_run_v2_service.event_worker.uri
}

output "events_topic_id" {
  description = "Primary Pub/Sub ingestion topic ID."
  value       = google_pubsub_topic.events.id
}

output "dlq_subscription_id" {
  description = "Pull subscription ID for inspecting dead-lettered events."
  value       = google_pubsub_subscription.events_dlq_pull.id
}
