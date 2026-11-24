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

module "cloud_run_wif" {
  source = "./modules/cloud_run_wif"

  project_id         = var.project_id
  region             = var.region
  service_name       = var.service_name
  container_image    = var.container_image
  min_instance_count = var.min_instance_count
  max_instance_count = var.max_instance_count
  github_org         = var.github_org
  github_repo        = var.github_repo
  github_branch      = var.github_branch
  deployer_roles     = var.deployer_roles
  ingress            = var.ingress
  invoker_members    = var.invoker_members
}
