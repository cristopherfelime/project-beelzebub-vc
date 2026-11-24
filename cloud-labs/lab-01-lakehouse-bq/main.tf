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
  description = "US Always Free single-region (us-central1 qualifies for 5 GB GCS Always Free; avoid multi-region US or asia-southeast1)."
  type        = string
  default     = "us-central1"

  validation {
    condition     = contains(["us-central1", "us-east1", "us-west1"], var.region)
    error_message = "Use a US Always Free single-region (us-central1, us-east1, or us-west1)."
  }
}

variable "dataset_id" {
  description = "BigQuery dataset ID for the bounded lakehouse."
  type        = string
  default     = "beelzebub_lakehouse"
}

locals {
  common_labels = {
    env         = "sandbox"
    managed_by  = "terraform"
    budget_tier = "gdp-10-monthly"
    lab         = "lab-01-lakehouse-bq"
  }
}

resource "google_project_service" "lakehouse_apis" {
  for_each = toset([
    "bigquery.googleapis.com",
    "storage.googleapis.com",
  ])

  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

# US single-region GCS bucket with 7-day auto-expiry so test objects never accumulate.
resource "google_storage_bucket" "landing" {
  depends_on = [google_project_service.lakehouse_apis]

  name                        = "${var.project_id}-lakehouse-landing"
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

resource "google_bigquery_dataset" "lakehouse" {
  depends_on = [google_project_service.lakehouse_apis]

  dataset_id                  = var.dataset_id
  friendly_name               = "Beelzebub Bounded Lakehouse"
  description                 = "Sandbox BigQuery dataset with 7-day table expiration and mandatory partition filters."
  location                    = var.region
  default_table_expiration_ms = 604800000
  delete_contents_on_destroy  = true
  labels                      = local.common_labels
}

resource "google_bigquery_table" "fct_orders" {
  dataset_id               = google_bigquery_dataset.lakehouse.dataset_id
  table_id                 = "fct_orders"
  deletion_protection      = false
  require_partition_filter = true
  labels                   = local.common_labels

  time_partitioning {
    type          = "DAY"
    field         = "event_ts"
    expiration_ms = 604800000
  }

  clustering = ["merchant_id", "status"]

  schema = jsonencode([
    {
      name = "order_id"
      type = "STRING"
      mode = "REQUIRED"
    },
    {
      name = "merchant_id"
      type = "STRING"
      mode = "REQUIRED"
    },
    {
      name = "status"
      type = "STRING"
      mode = "REQUIRED"
    },
    {
      name = "amount_cents"
      type = "INT64"
      mode = "REQUIRED"
    },
    {
      name = "event_ts"
      type = "TIMESTAMP"
      mode = "REQUIRED"
    },
  ])
}

output "landing_bucket_name" {
  description = "US-regional GCS landing bucket name."
  value       = google_storage_bucket.landing.name
}

output "bigquery_dataset_id" {
  description = "BigQuery lakehouse dataset ID."
  value       = google_bigquery_dataset.lakehouse.dataset_id
}

output "bigquery_table_id" {
  description = "Partitioned and clustered orders table ID."
  value       = "${var.project_id}.${google_bigquery_dataset.lakehouse.dataset_id}.${google_bigquery_table.fct_orders.table_id}"
}
