variable "project_id" {
  description = "Target GCP project ID hosting Cloud Run and Workload Identity Federation."
  type        = string
}

variable "region" {
  description = "Primary GCP deployment region. Defaults to us-central1 (Tier-1 pricing and Always Free eligible for Cloud Run, GCS 5 GB single-region, and Pub/Sub). Tier-2 regions such as asia-southeast1 exclude Always Free quotas and incur ~1.4x compute pricing."
  type        = string
  default     = "us-central1"
}

variable "ingress" {
  description = "Cloud Run ingress setting. Defaults to INGRESS_TRAFFIC_ALL paired with IAM roles/run.invoker ($0/mo LB fee) instead of INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER (~$18/mo+ Cloud Load Balancer)."
  type        = string
  default     = "INGRESS_TRAFFIC_ALL"
}

variable "invoker_members" {
  description = "IAM members granted roles/run.invoker when using INGRESS_TRAFFIC_ALL without unauthenticated access."
  type        = list(string)
  default     = []
}

variable "service_name" {
  description = "Cloud Run v2 service name."
  type        = string
  default     = "beelzebub-ingest-api"
}

variable "container_image" {
  description = "Immutable Artifact Registry container image reference (digest-pinned recommended)."
  type        = string
}

variable "min_instance_count" {
  description = "Minimum warm Cloud Run instances (default 0 for scale-to-zero cost control)."
  type        = number
  default     = 0

  validation {
    condition     = var.min_instance_count >= 0 && var.min_instance_count <= 10
    error_message = "min_instance_count must stay between 0 and 10."
  }
}

variable "max_instance_count" {
  description = "Maximum horizontal Cloud Run instances."
  type        = number
  default     = 10
}

variable "github_org" {
  description = "GitHub organization or owner allowed to authenticate via OIDC WIF."
  type        = string
}

variable "github_repo" {
  description = "GitHub repository name allowed to assume the deployer service account."
  type        = string
}

variable "github_branch" {
  description = "Exact git ref allowed to deploy via OIDC WIF."
  type        = string
  default     = "refs/heads/main"
}

variable "deployer_roles" {
  description = "Least-privilege project-scoped roles granted to the keyless CI deployer SA."
  type        = list(string)
  default = [
    "roles/run.developer",
    "roles/artifactregistry.writer",
  ]
}
