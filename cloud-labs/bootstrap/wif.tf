locals {
  github_repository = "${var.github_org}/${var.github_repo}"
}

resource "google_service_account" "github_deployer" {
  depends_on = [google_project_service.required]

  account_id   = "beelzebub-ci-deployer"
  display_name = "Keyless GitHub OIDC deployer for Beelzebub labs"
}

resource "google_iam_workload_identity_pool" "github" {
  depends_on = [google_project_service.required]

  workload_identity_pool_id = "beelzebub-github-pool"
  display_name              = "Beelzebub GitHub OIDC Pool"
  description               = "Keyless OIDC federation restricted strictly to ${local.github_repository}"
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

  # Strict repository + branch restriction prevents token exchange from forks or other repos.
  attribute_condition = "assertion.repository == '${local.github_repository}' && assertion.ref == '${var.github_ref}'"
}

resource "google_service_account_iam_member" "github_wif_user" {
  service_account_id = google_service_account.github_deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${local.github_repository}"
}

resource "google_project_iam_member" "deployer_roles" {
  for_each = toset([
    "roles/run.developer",
    "roles/artifactregistry.writer",
  ])

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.github_deployer.email}"
}

# Service-scoped roles/iam.serviceAccountUser (on lab03-ml-serving-rt) and
# roles/run.invoker (on lab03-ml-serving) are granted inside lab-03-ml-serving/main.tf
# rather than project-wide to preserve least privilege.
