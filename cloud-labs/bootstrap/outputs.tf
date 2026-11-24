output "state_bucket_name" {
  description = "Remote Terraform GCS state bucket."
  value       = google_storage_bucket.tf_state.name
}

output "artifact_registry_url" {
  description = "Artifact Registry Docker repository base URL."
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.lab_images.repository_id}"
}

output "budget_pubsub_topic" {
  description = "Pub/Sub topic receiving gross-spend GDP budget alerts."
  value       = google_pubsub_topic.budget_alerts.id
}

output "workload_identity_provider" {
  description = "Full resource name of the GitHub OIDC Workload Identity Provider."
  value       = google_iam_workload_identity_pool_provider.github_oidc.name
}

output "deployer_service_account_email" {
  description = "Keyless GitHub deployer service account email."
  value       = google_service_account.github_deployer.email
}
