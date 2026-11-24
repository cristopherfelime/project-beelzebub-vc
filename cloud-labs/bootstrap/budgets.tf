data "google_project" "current" {
  depends_on = [google_project_service.required]

  project_id = var.project_id
}

resource "google_pubsub_topic" "budget_alerts" {
  depends_on = [google_project_service.required]

  name   = "beelzebub-budget-alerts"
  labels = local.common_labels
}

# Allow Google Cloud Billing Budget notifications to publish to our alert topic.
resource "google_pubsub_topic_iam_member" "billing_publisher" {
  project = var.project_id
  topic   = google_pubsub_topic.budget_alerts.name
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:billing-budget-alerts@system.gserviceaccount.com"
}

# Gross-spend budget against the $10/mo GDP credit.
# EXCLUDE_ALL_CREDITS is mandatory: otherwise GCP subtracts the $10 credit first
# and alerts remain silent until after your credit is completely exhausted.
resource "google_billing_budget" "gdp_monthly_cap" {
  depends_on = [google_project_service.required, google_pubsub_topic_iam_member.billing_publisher]

  billing_account = var.billing_account_id
  display_name    = "Beelzebub GDP $10 Monthly Cap (Gross Spend)"

  budget_filter {
    projects               = ["projects/${data.google_project.current.number}"]
    credit_types_treatment = "EXCLUDE_ALL_CREDITS"
    calendar_period        = "MONTH"
  }

  amount {
    specified_amount {
      currency_code = "USD"
      units         = var.monthly_budget_usd
    }
  }

  threshold_rules {
    threshold_percent = 0.20
    spend_basis       = "CURRENT_SPEND"
  }

  threshold_rules {
    threshold_percent = 0.50
    spend_basis       = "CURRENT_SPEND"
  }

  threshold_rules {
    threshold_percent = 0.80
    spend_basis       = "CURRENT_SPEND"
  }

  threshold_rules {
    threshold_percent = 0.95
    spend_basis       = "CURRENT_SPEND"
  }

  dynamic "threshold_rules" {
    for_each = var.enable_forecasted_budget_alert ? [1] : []
    content {
      threshold_percent = 1.0
      spend_basis       = "FORECASTED_SPEND"
    }
  }

  all_updates_rule {
    pubsub_topic                     = google_pubsub_topic.budget_alerts.id
    schema_version                   = "1.0"
    disable_default_iam_recipients   = false
  }
}
