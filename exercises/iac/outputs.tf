output "cloud_run_uri" {
  description = "Deployed Cloud Run v2 HTTPS service URL."
  value       = module.cloud_run_wif.cloud_run_uri
}

output "workload_identity_provider" {
  description = "Full resource name of the GitHub OIDC Workload Identity Provider."
  value       = module.cloud_run_wif.workload_identity_provider
}

output "deployer_service_account_email" {
  description = "Least-privilege CI/CD deployer service account email."
  value       = module.cloud_run_wif.deployer_service_account_email
}

output "runtime_service_account_email" {
  description = "Dedicated Cloud Run runtime service account email."
  value       = module.cloud_run_wif.runtime_service_account_email
}
