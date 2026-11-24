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
  description = "GKE Autopilot burst region in US Tier-1 (defaults to us-central1)."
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
    lab         = "lab-05-ephemeral-burst"
  }
}

resource "google_project_service" "gke_apis" {
  for_each = toset([
    "compute.googleapis.com",
    "container.googleapis.com",
    "iam.googleapis.com",
  ])

  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

resource "google_service_account" "gke_nodes" {
  depends_on = [google_project_service.gke_apis]

  account_id   = "lab05-gke-nodes"
  display_name = "Least-privilege node SA for Lab 05 ephemeral GKE Autopilot"
}

resource "google_project_iam_member" "gke_node_roles" {
  for_each = toset([
    "roles/container.defaultNodeServiceAccount",
    "roles/artifactregistry.reader",
  ])

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.gke_nodes.email}"
}

# Ephemeral <2h GKE Autopilot cluster. Verify services via ClusterIP + kubectl port-forward;
# NEVER create type=LoadBalancer, Ingress, Cloud NAT, or VPC connectors here.
# Always run teardown_lab.sh before closing your terminal session.
resource "google_container_cluster" "autopilot_burst" {
  depends_on = [google_project_service.gke_apis, google_project_iam_member.gke_node_roles]

  name                = "lab05-autopilot-burst"
  location            = var.region
  enable_autopilot    = true
  deletion_protection = false
  resource_labels     = local.common_labels

  cluster_autoscaling {
    auto_provisioning_defaults {
      service_account = google_service_account.gke_nodes.email
      oauth_scopes    = ["https://www.googleapis.com/auth/cloud-platform"]
    }
  }
}

output "gke_cluster_name" {
  description = "Ephemeral GKE Autopilot cluster name (destroy within 2 hours)."
  value       = google_container_cluster.autopilot_burst.name
}

output "kubectl_port_forward_hint" {
  description = "Zero-LB verification command for ClusterIP services."
  value       = "kubectl port-forward svc/hello 8080:80"
}
