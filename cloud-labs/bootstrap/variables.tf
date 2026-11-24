variable "project_id" {
  description = "Dedicated sandbox GCP project ID (e.g., beelzebub-sandbox-01)."
  type        = string
}

variable "billing_account_id" {
  description = "GCP Billing Account ID receiving the $10/mo Google Developer Program credit."
  type        = string
}

variable "region" {
  description = "US Always Free primary region (defaults to us-central1; avoid Tier-2 asia-southeast1 for free-tier labs)."
  type        = string
  default     = "us-central1"

  validation {
    condition     = contains(["us-central1", "us-east1", "us-west1"], var.region)
    error_message = "Bootstrap region must be an Always Free US single-region (us-central1, us-east1, or us-west1)."
  }
}

variable "state_bucket_name" {
  description = "Globally unique GCS bucket name holding Terraform remote state."
  type        = string
}

variable "artifact_repo_id" {
  description = "Artifact Registry Docker repository ID."
  type        = string
  default     = "beelzebub-labs"
}

variable "monthly_budget_usd" {
  description = "Gross monthly billing budget ceiling in whole USD matching the $10/mo GDP credit."
  type        = string
  default     = "10"
}

variable "github_org" {
  description = "GitHub owner or organization allowed to federate via OIDC."
  type        = string
}

variable "github_repo" {
  description = "GitHub repository name allowed to federate via OIDC."
  type        = string
}

variable "github_ref" {
  description = "Exact Git ref allowed to deploy via OIDC WIF."
  type        = string
  default     = "refs/heads/main"
}

variable "enable_forecasted_budget_alert" {
  description = "Emit an early alert when forecasted monthly spend reaches 100% of the gross cap."
  type        = bool
  default     = true
}
