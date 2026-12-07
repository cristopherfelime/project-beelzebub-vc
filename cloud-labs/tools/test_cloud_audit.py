from __future__ import annotations

import importlib.util
import io
import json
from pathlib import Path
import re
import subprocess
import sys
import urllib.error
import urllib.request

import pytest

TOOLS_DIR = Path(__file__).resolve().parent
CLOUD_LABS_DIR = TOOLS_DIR.parent
sys.path.insert(0, str(TOOLS_DIR))

import cloud_audit  # noqa: E402


EMOJI_RE = re.compile(
    "["
    "\U0001F300-\U0001FAFF"
    "\U00002700-\U000027BF"
    "\U0001F1E6-\U0001F1FF"
    "\u2600-\u26FF"
    "]+"
)


class _MockHttpResponse:
    def __init__(self, payload: dict) -> None:
        self._raw = json.dumps(payload).encode("utf-8")

    def read(self) -> bytes:
        return self._raw

    def __enter__(self) -> "_MockHttpResponse":
        return self

    def __exit__(self, *_args: object) -> None:
        return None


@pytest.fixture(autouse=True)
def _mock_vertex_http(monkeypatch: pytest.MonkeyPatch) -> None:
    def _default_urlopen(_req: urllib.request.Request, timeout: int = 20) -> _MockHttpResponse:  # noqa: ARG001
        return _MockHttpResponse({})

    monkeypatch.setattr(urllib.request, "urlopen", _default_urlopen)


class MockGcloud:
    """Deterministic fake gcloud subprocess responder keyed on command patterns."""

    def __init__(self, responses: dict[str, cloud_audit.CommandResult | list[dict] | dict] | None = None) -> None:
        self.responses = responses or {}
        self.calls: list[list[str]] = []

    def __call__(self, cmd: list[str]) -> cloud_audit.CommandResult:
        self.calls.append(cmd)
        joined = " ".join(cmd)
        for pattern, value in self.responses.items():
            if pattern in joined:
                if isinstance(value, cloud_audit.CommandResult):
                    return value
                return cloud_audit.CommandResult(returncode=0, stdout=json.dumps(value))
        if "auth print-access-token" in joined:
            return cloud_audit.CommandResult(returncode=0, stdout="mock-oauth-token\n")
        if "storage du" in joined:
            return cloud_audit.CommandResult(returncode=0, stdout="1024  gs://mock\n")
        return cloud_audit.CommandResult(returncode=0, stdout="[]")


def test_clean_project_passes_and_matches_frontend_contract() -> None:
    runner = MockGcloud(
        {
            "artifacts repositories list": [
                {
                    "name": "projects/p/locations/us-central1/repositories/beelzebub-labs",
                    "cleanupPolicyDryRun": False,
                    "cleanupPolicies": {
                        "keep-minimum-2-versions": {"action": "KEEP"},
                        "delete-older-versions-after-1d": {"action": "DELETE"},
                    },
                    "sizeBytes": "10485760",
                }
            ],
            "storage buckets list": [
                {
                    "name": "beelzebub-sandbox-01-tf-state",
                    "location": "US-CENTRAL1",
                    "storageClass": "STANDARD",
                    "sizeBytes": "524288",
                }
            ],
            "secrets list": [{"name": "projects/123/secrets/lab03-model-api-salt"}],
            "secrets versions list": [{"name": "projects/123/secrets/lab03-model-api-salt/versions/1", "state": "ENABLED"}],
        }
    )

    report = cloud_audit.audit_gcp_project(
        "beelzebub-sandbox-01",
        lab_id="lab-03-ml-serving",
        locations=("us-central1",),
        runner=runner,
        audited_at_ms=1763956731000,
    )

    assert report["labId"] == "lab-03-ml-serving"
    assert report["projectId"] == "beelzebub-sandbox-01"
    assert report["zeroBillableIdle"] is True
    assert report["violationsCount"] == 0
    assert report["violations"] == []
    assert report["remediationCommands"] == []
    assert len(report["checks"]) == 12
    assert len(report["auditDigest"]) == 64
    assert isinstance(report["auditedAt"], int)
    assert report["auditedAt"] == 1763956731000


def test_check_01_detects_running_vm_and_unattached_disk() -> None:
    runner = MockGcloud(
        {
            "compute instances list": [
                {"name": "rogue-vm", "status": "RUNNING", "zone": "https://.../zones/us-central1-a"},
                {"name": "stopped-vm", "status": "TERMINATED", "zone": "https://.../zones/us-central1-a"},
            ],
            "compute disks list": [
                {"name": "orphan-disk", "zone": "https://.../zones/us-central1-a", "users": []},
                {"name": "attached-disk", "zone": "https://.../zones/us-central1-a", "users": ["vm1"]},
            ],
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["zeroBillableIdle"] is False
    assert report["violationsCount"] == 2
    resources = {v["resource"] for v in report["violations"]}
    assert resources == {"rogue-vm", "orphan-disk"}
    assert all(v["check"] == "01_gce_vms_and_disks" for v in report["violations"])


def test_check_02_detects_static_external_ip() -> None:
    runner = MockGcloud(
        {
            "compute addresses list": [
                {"name": "idle-ext-ip", "addressType": "EXTERNAL", "status": "RESERVED", "region": "https://.../regions/us-central1"},
                {"name": "internal-ip", "addressType": "INTERNAL", "status": "RESERVED", "region": "https://.../regions/us-central1"},
            ]
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["violationsCount"] == 1
    assert report["violations"][0]["check"] == "02_static_external_ips"
    assert report["violations"][0]["resource"] == "idle-ext-ip"


def test_check_03_detects_gke_cluster() -> None:
    runner = MockGcloud(
        {
            "container clusters list": [
                {"name": "lab05-autopilot-burst", "location": "us-central1"}
            ]
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["violationsCount"] == 1
    assert report["violations"][0]["check"] == "03_gke_clusters"
    assert "clusters delete lab05-autopilot-burst" in report["violations"][0]["remediation"]


def test_check_04_detects_sql_alloydb_redis_and_spanner() -> None:
    runner = MockGcloud(
        {
            "sql instances list": [{"name": "pg-overnight", "region": "us-central1"}],
            "alloydb clusters list": [{"name": "projects/p1/locations/us-central1/clusters/alloy-1"}],
            "redis instances list": [{"name": "projects/p1/locations/us-central1/instances/cache-1", "locationId": "us-central1-a"}],
            "spanner instances list": [{"name": "projects/p1/instances/span-1", "config": "regional-us-central1"}],
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["violationsCount"] == 4
    types = {v["resourceType"] for v in report["violations"]}
    assert types == {"sql.instance", "alloydb.cluster", "redis.instance", "spanner.instance"}


def test_check_05_detects_composer_and_dataproc() -> None:
    runner = MockGcloud(
        {
            "composer environments list": [{"name": "projects/p1/locations/us-central1/environments/airflow-nuke"}],
            "dataproc clusters list": [{"clusterName": "spark-persistent"}],
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["violationsCount"] == 2
    assert all(v["check"] == "05_composer_and_dataproc_clusters" for v in report["violations"])


def test_check_06_detects_active_or_draining_dataflow_job() -> None:
    runner = MockGcloud(
        {
            "dataflow jobs list": [
                {"id": "df-stream-01", "currentState": "JOB_STATE_DRAINING", "location": "us-central1"},
                {"id": "df-done-02", "currentState": "JOB_STATE_DONE", "location": "us-central1"},
            ]
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["violationsCount"] == 1
    assert report["violations"][0]["check"] == "06_dataflow_jobs"
    assert report["violations"][0]["resource"] == "df-stream-01"


def test_check_07_detects_vertex_endpoints_vector_search_and_featurestore(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen_urls: list[str] = []

    def _fake_urlopen(req: urllib.request.Request, timeout: int = 20) -> _MockHttpResponse:  # noqa: ARG001
        url = req.full_url
        seen_urls.append(url)
        assert req.headers.get("Authorization") == "Bearer mock-oauth-token"
        assert req.headers.get("X-goog-user-project") == "p1"
        if url.endswith("/featurestores"):
            return _MockHttpResponse(
                {
                    "featurestores": [
                        {
                            "name": "projects/p1/locations/us-central1/featurestores/fs-1",
                            "onlineServingConfig": {"fixedNodeCount": 2},
                        }
                    ]
                }
            )
        if url.endswith("/featureOnlineStores"):
            return _MockHttpResponse(
                {
                    "featureOnlineStores": [
                        {"name": "projects/p1/locations/us-central1/featureOnlineStores/fos-1"}
                    ]
                }
            )
        return _MockHttpResponse({})

    monkeypatch.setattr(urllib.request, "urlopen", _fake_urlopen)

    runner = MockGcloud(
        {
            "ai endpoints list": [
                {"name": "projects/p1/locations/us-central1/endpoints/ep-l4", "deployedModels": [{"id": "dm-1"}]},
                {"name": "projects/p1/locations/us-central1/endpoints/ep-empty", "deployedModels": []},
            ],
            "ai index-endpoints list": [
                {"name": "projects/p1/locations/us-central1/indexEndpoints/vec-1", "deployedIndexes": [{"id": "di-1"}]},
            ],
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["violationsCount"] == 4
    assert all(v["check"] == "07_vertex_online_serving" for v in report["violations"])
    assert any(u.endswith("/locations/us-central1/featurestores") for u in seen_urls)
    assert any(u.endswith("/locations/us-central1/featureOnlineStores") for u in seen_urls)
    assert not any("ai featurestores list" in " ".join(c) or "ai feature-online-stores list" in " ".join(c) for c in runner.calls)

    remediations = {v["resourceType"]: v["remediation"] for v in report["violations"]}
    assert "curl -sf -X DELETE" in remediations["aiplatform.featurestore"]
    assert "console.cloud.google.com/vertex-ai/feature-store" in remediations["aiplatform.featurestore"]
    assert "curl -sf -X DELETE" in remediations["aiplatform.featureOnlineStore"]
    assert "gcloud ai featurestores" not in remediations["aiplatform.featurestore"]
    assert "gcloud ai feature-online-stores" not in remediations["aiplatform.featureOnlineStore"]


def test_check_08_detects_cloud_run_min_scale_cpu_idle_and_paid_lb_ingress() -> None:
    runner = MockGcloud(
        {
            "run services list": [
                {
                    "name": "projects/p1/locations/us-central1/services/warm-svc",
                    "ingress": "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER",
                    "template": {
                        "scaling": {"minInstanceCount": 1},
                        "containers": [{"resources": {"cpuIdle": False}}],
                    },
                },
                {
                    "metadata": {
                        "name": "v1-warm-svc",
                        "labels": {"cloud.googleapis.com/location": "us-central1"},
                        "annotations": {"run.googleapis.com/ingress": "all"},
                    },
                    "spec": {
                        "template": {
                            "metadata": {
                                "annotations": {
                                    "autoscaling.knative.dev/minScale": "2",
                                    "run.googleapis.com/cpu-throttling": "false",
                                }
                            }
                        }
                    },
                },
                {
                    "name": "projects/p1/locations/us-central1/services/clean-svc",
                    "ingress": "INGRESS_TRAFFIC_ALL",
                    "template": {
                        "scaling": {"minInstanceCount": 0},
                        "containers": [{"resources": {"cpuIdle": True}}],
                    },
                },
            ]
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["violationsCount"] == 2
    flagged = {v["resource"]: v["reason"] for v in report["violations"]}
    assert "warm-svc" in flagged
    assert "minScale=1" in flagged["warm-svc"]
    assert "cpu_idle=false" in flagged["warm-svc"]
    assert "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER" in flagged["warm-svc"]
    assert "v1-warm-svc" in flagged
    assert "clean-svc" not in flagged


def test_check_09_detects_forwarding_rules_cloud_nat_and_vpc_connector() -> None:
    runner = MockGcloud(
        {
            "compute forwarding-rules list": [{"name": "paid-lb-fwd", "region": "https://.../regions/us-central1"}],
            "compute routers list": [{"name": "r1", "region": "https://.../regions/us-central1", "nats": [{"name": "nat-gw"}]}],
            "vpc-access connectors list": [{"name": "projects/p1/locations/us-central1/connectors/vpc-conn-1"}],
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["violationsCount"] == 3
    assert all(v["check"] == "09_paid_networking_lb_nat_vpc" for v in report["violations"])


def test_check_10_detects_artifact_registry_missing_policy_or_oversize() -> None:
    runner = MockGcloud(
        {
            "artifacts repositories list": [
                {
                    "name": "projects/p1/locations/us-central1/repositories/no-policy",
                    "cleanupPolicies": {},
                    "sizeBytes": "1000",
                },
                {
                    "name": "projects/p1/locations/us-central1/repositories/oversized",
                    "cleanupPolicyDryRun": True,
                    "cleanupPolicies": {"keep2": {"action": "KEEP"}},
                    "sizeBytes": str(460 * 1024 * 1024),
                },
            ]
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["violationsCount"] == 2
    assert all(v["check"] == "10_artifact_registry_hygiene" for v in report["violations"])


def test_check_11_detects_non_us_bucket_and_oversize_bucket() -> None:
    runner = MockGcloud(
        {
            "storage buckets list": [
                {"name": "tier2-bucket", "location": "ASIA-SOUTHEAST1", "sizeBytes": "100"},
                {"name": "huge-us-bucket", "location": "US-CENTRAL1", "sizeBytes": str(5 * 1024**3)},
                {"name": "free-us-bucket", "location": "US-CENTRAL1", "sizeBytes": "2048"},
            ]
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["violationsCount"] == 2
    flagged = {v["resource"] for v in report["violations"]}
    assert flagged == {"tier2-bucket", "huge-us-bucket"}


def test_check_12_detects_secret_manager_over_6_active_versions() -> None:
    runner_ok = MockGcloud(
        {
            "secrets list": [{"name": "projects/1/secrets/s1"}],
            "secrets versions list": [{"state": "ENABLED"} for _ in range(6)],
        }
    )
    ok_report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner_ok)
    assert ok_report["zeroBillableIdle"] is True

    runner_fail = MockGcloud(
        {
            "secrets list": [{"name": "projects/1/secrets/s1"}],
            "secrets versions list": [{"state": "ENABLED"} for _ in range(7)],
        }
    )
    fail_report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner_fail)
    assert fail_report["violationsCount"] == 1
    assert fail_report["violations"][0]["check"] == "12_secret_manager_active_versions"


def test_disabled_api_is_handled_gracefully() -> None:
    runner = MockGcloud(
        {
            "gcloud ai ": cloud_audit.CommandResult(
                returncode=1,
                stdout="",
                stderr="ERROR: API [aiplatform.googleapis.com] not enabled on project [p1].",
            ),
            "composer environments list": cloud_audit.CommandResult(
                returncode=1,
                stdout="",
                stderr="SERVICE_NOT_ACTIVATED: Cloud Composer API has not been used in project p1.",
            ),
        }
    )
    report = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner)
    assert report["zeroBillableIdle"] is True
    assert report["checks"]["07_vertex_online_serving"] == "api-disabled"


def test_audit_digest_is_deterministic_across_timestamps_and_strict_exit_returns_2(
    capsys: pytest.CaptureFixture[str],
) -> None:
    runner = MockGcloud(
        {"container clusters list": [{"name": "gke-1", "location": "us-central1"}]}
    )
    r1 = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner, audited_at_ms=1000)
    r2 = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=runner, audited_at_ms=9999999)
    assert r1["auditDigest"] == r2["auditDigest"]

    exit_code = cloud_audit.main(
        ["--project", "p1", "--lab-id", "lab-05-ephemeral-burst", "--locations", "us-central1", "--json", "--strict-exit"],
        runner=runner,
    )
    assert exit_code == 2
    out = json.loads(capsys.readouterr().out)
    assert out["zeroBillableIdle"] is False
    assert out["violationsCount"] == 1

    clean_exit = cloud_audit.main(
        ["--project", "p1", "--locations", "us-central1", "--json", "--strict-exit"],
        runner=MockGcloud(),
    )
    assert clean_exit == 0


def test_cloud_labs_required_files_and_balanced_hcl_braces() -> None:
    expected = [
        "README.md",
        "bootstrap/README.md",
        "bootstrap/main.tf",
        "bootstrap/variables.tf",
        "bootstrap/budgets.tf",
        "bootstrap/wif.tf",
        "bootstrap/outputs.tf",
        "lab-01-lakehouse-bq/README.md",
        "lab-01-lakehouse-bq/main.tf",
        "lab-01-lakehouse-bq/sql/01_partitioned_tables.sql",
        "lab-01-lakehouse-bq/dbt_profile_example.yml",
        "lab-02-pubsub-run/README.md",
        "lab-02-pubsub-run/main.tf",
        "lab-03-ml-serving/README.md",
        "lab-03-ml-serving/main.tf",
        "lab-03-ml-serving/deploy-canary.yml",
        "lab-04-genai-eval/README.md",
        "lab-04-genai-eval/main.tf",
        "lab-04-genai-eval/run_bounded_eval.py",
        "lab-05-ephemeral-burst/README.md",
        "lab-05-ephemeral-burst/gke/main.tf",
        "lab-05-ephemeral-burst/dataproc/submit_batch.sh",
        "lab-05-ephemeral-burst/vertex-kfp/run_cpu_pipeline.py",
        "tools/cloud_audit.py",
        "tools/teardown_lab.sh",
        "tools/test_cloud_audit.py",
    ]
    for rel in expected:
        assert (CLOUD_LABS_DIR / rel).is_file(), f"Missing cloud-labs file: {rel}"

    tf_files = sorted(CLOUD_LABS_DIR.rglob("*.tf"))
    assert len(tf_files) >= 9
    for path in tf_files:
        text = path.read_text(encoding="utf-8")
        depth = 0
        in_string = False
        escaped = False
        for ch in text:
            if escaped:
                escaped = False
                continue
            if ch == "\\" and in_string:
                escaped = True
                continue
            if ch == '"':
                in_string = not in_string
                continue
            if in_string:
                continue
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                assert depth >= 0, f"Unexpected closing brace in {path}"
        assert not in_string, f"Unterminated string literal in {path}"
        assert depth == 0, f"Unbalanced braces in {path} (depth={depth})"


def test_cloud_labs_static_finops_and_security_policies() -> None:
    forbidden = (
        "google_service_account_key",
        "credentials_json",
        "GOOGLE_CREDENTIALS",
        "roles/owner",
        "roles/editor",
        "roles/iam.securityAdmin",
        "roles/resourcemanager.projectIamAdmin",
        "google_composer_environment",
        "google_alloydb_cluster",
        "google_compute_router_nat",
        "google_vpc_access_connector",
        "google_compute_forwarding_rule",
        "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER",
    )

    tf_files = sorted(CLOUD_LABS_DIR.rglob("*.tf"))
    for path in tf_files:
        text = path.read_text(encoding="utf-8")
        for pat in forbidden:
            assert pat not in text, f"Forbidden policy pattern {pat!r} in {path}"
        if 'variable "region"' in text:
            assert re.search(r'variable\s+"region"[\s\S]*?default\s*=\s*"us-central1"', text), path
        if "google_cloud_run_v2_service" in text:
            assert "min_instance_count = 0" in text, path
            assert "cpu_idle = true" in text, path
            assert re.search(r'\bingress\s*=\s*"INGRESS_TRAFFIC_ALL"', text), path
            assert "roles/run.invoker" in text, path
        if "common_labels =" in text:
            assert 'budget_tier = "gdp-10-monthly"' in text, path

    budgets_tf = (CLOUD_LABS_DIR / "bootstrap/budgets.tf").read_text(encoding="utf-8")
    assert 'credit_types_treatment = "EXCLUDE_ALL_CREDITS"' in budgets_tf
    for thresh in ("0.20", "0.50", "0.80", "0.95"):
        assert thresh in budgets_tf

    bootstrap_main = (CLOUD_LABS_DIR / "bootstrap/main.tf").read_text(encoding="utf-8")
    assert "num_newer_versions = 5" in bootstrap_main
    assert "keep_count = 2" in bootstrap_main
    assert 'older_than = "86400s"' in bootstrap_main

    wif_tf = (CLOUD_LABS_DIR / "bootstrap/wif.tf").read_text(encoding="utf-8")
    assert "assertion.repository" in wif_tf
    assert "assertion.ref" in wif_tf

    bq_tf = (CLOUD_LABS_DIR / "lab-01-lakehouse-bq/main.tf").read_text(encoding="utf-8")
    assert "require_partition_filter = true" in bq_tf

    canary_yml = (CLOUD_LABS_DIR / "lab-03-ml-serving/deploy-canary.yml").read_text(encoding="utf-8")
    assert "id-token: write" in canary_yml
    assert "steps.build_push.outputs.digest" in canary_yml
    assert "@${{ github.sha }}" not in canary_yml
    assert "^sha256:[0-9a-f]{64}$" in canary_yml


def test_bounded_eval_and_shell_scripts_offline() -> None:
    eval_path = CLOUD_LABS_DIR / "lab-04-genai-eval/run_bounded_eval.py"
    spec = importlib.util.spec_from_file_location("run_bounded_eval", eval_path)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    sys.modules["run_bounded_eval"] = mod
    spec.loader.exec_module(mod)

    assert mod.main(["--dry-run", "--max-queries", "20", "--include-embeddings"]) == 0
    assert mod.main(["--dry-run", "--max-queries", "21"]) == 2
    assert mod.main(["--dry-run", "--max-output-tokens", "1024"]) == 2
    assert mod.main(["--dry-run", "--max-cost-usd", "0.0001"]) == 2
    assert mod.main(["--dry-run", "--model", "gemini-2.5-pro"]) == 2
    assert mod.main(["--dry-run", "--model", "gemini-2.5-flash-lite", "--max-queries", "5"]) == 0

    eval_src = eval_path.read_text(encoding="utf-8")
    assert '"thinkingConfig": {"thinkingBudget": 0}' in eval_src
    assert "thoughtsTokenCount" in eval_src
    assert '"X-Goog-User-Project": project_id' in eval_src

    kfp_path = CLOUD_LABS_DIR / "lab-05-ephemeral-burst/vertex-kfp/run_cpu_pipeline.py"
    kfp_proc = subprocess.run(
        [sys.executable, str(kfp_path), "--dry-run"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert kfp_proc.returncode == 0
    kfp_data = json.loads(kfp_proc.stdout)
    assert kfp_data["enableCaching"] is True
    assert kfp_data["deploysOnlineEndpoint"] is False
    assert kfp_data["acceleratorCount"] == 0
    kfp_src = kfp_path.read_text(encoding="utf-8")
    for step_fn in ("prepare_parquet_features", "train_lightweight_sklearn_cpu", "evaluate_offline_metrics"):
        assert f"def {step_fn}" in kfp_src
    assert "tempfile.gettempdir()" in kfp_src

    for sh_rel in ("tools/teardown_lab.sh", "lab-05-ephemeral-burst/dataproc/submit_batch.sh"):
        sh_proc = subprocess.run(
            ["bash", "-n", str(CLOUD_LABS_DIR / sh_rel)],
            capture_output=True,
            text=True,
            check=False,
        )
        assert sh_proc.returncode == 0, f"bash -n failed for {sh_rel}: {sh_proc.stderr}"


def test_cloud_audit_phase6_hardened_detectors_and_location_dedupe(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # 1. Check 01: disks attached ONLY to TERMINATED/STOPPED VMs are flagged (by selfLink and by name).
    r01 = cloud_audit.audit_gcp_project(
        "p1",
        locations=("us-central1",),
        runner=MockGcloud(
            {
                "compute instances list": [
                    {
                        "name": "stopped-vm-1",
                        "status": "TERMINATED",
                        "zone": "https://.../zones/us-central1-a",
                        "selfLink": "https://www.googleapis.com/compute/v1/projects/p1/zones/us-central1-a/instances/stopped-vm-1",
                    },
                    {
                        "name": "running-vm-2",
                        "status": "RUNNING",
                        "zone": "https://.../zones/us-central1-a",
                        "selfLink": "https://www.googleapis.com/compute/v1/projects/p1/zones/us-central1-a/instances/running-vm-2",
                    },
                ],
                "compute disks list": [
                    {
                        "name": "stopped-vm-boot-disk",
                        "zone": "https://.../zones/us-central1-a",
                        "users": [
                            "https://www.googleapis.com/compute/v1/projects/p1/zones/us-central1-a/instances/stopped-vm-1"
                        ],
                    },
                    {
                        "name": "stopped-vm-bare-ref-disk",
                        "zone": "https://.../zones/us-central1-a",
                        "users": ["stopped-vm-1"],
                    },
                    {
                        "name": "active-vm-disk",
                        "zone": "https://.../zones/us-central1-a",
                        "users": [
                            "https://www.googleapis.com/compute/v1/projects/p1/zones/us-central1-a/instances/running-vm-2"
                        ],
                    },
                ],
            }
        ),
    )
    flagged_01 = {(v["resourceType"], v["resource"]) for v in r01["violations"]}
    assert ("compute.disk", "stopped-vm-boot-disk") in flagged_01
    assert ("compute.disk", "stopped-vm-bare-ref-disk") in flagged_01
    assert ("compute.instance", "running-vm-2") in flagged_01
    assert ("compute.disk", "active-vm-disk") not in flagged_01

    # 2. Check 07: REST HTTP 403 SERVICE_DISABLED is handled cleanly as api-disabled without raising.
    seen_403_urls: list[str] = []

    def _403_urlopen(req: urllib.request.Request, timeout: int = 20) -> _MockHttpResponse:  # noqa: ARG001
        seen_403_urls.append(req.full_url)
        raise urllib.error.HTTPError(
            req.full_url,
            403,
            "Forbidden",
            hdrs=None,  # type: ignore[arg-type]
            fp=io.BytesIO(b'{"error":{"status":"PERMISSION_DENIED","details":[{"reason":"SERVICE_DISABLED"}]}}'),
        )

    monkeypatch.setattr(urllib.request, "urlopen", _403_urlopen)
    r07_disabled = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=MockGcloud())
    assert len(seen_403_urls) == 2
    assert r07_disabled["zeroBillableIdle"] is True
    assert not any(v["check"] == "07_vertex_online_serving" for v in r07_disabled["violations"])

    # 3. Check 08: top-level v2 scaling (minInstanceCount & manualInstanceCount), non-US Tier-2 region,
    #    and location-aware dedupe for same service name in two regions.
    r08 = cloud_audit.audit_gcp_project(
        "p1",
        locations=("us-central1",),
        runner=MockGcloud(
            {
                "run services list": [
                    {
                        "name": "projects/p1/locations/us-central1/services/shared-svc",
                        "ingress": "INGRESS_TRAFFIC_ALL",
                        "scaling": {"manualInstanceCount": 1},
                        "template": {"containers": [{"resources": {"cpuIdle": True}}]},
                    },
                    {
                        "name": "projects/p1/locations/asia-southeast1/services/shared-svc",
                        "ingress": "INGRESS_TRAFFIC_ALL",
                        "scaling": {"minInstanceCount": 1},
                        "template": {"containers": [{"resources": {"cpuIdle": True}}]},
                    },
                ]
            }
        ),
    )
    assert r08["violationsCount"] == 2
    assert {(v["resource"], v["location"]) for v in r08["violations"]} == {
        ("shared-svc", "us-central1"),
        ("shared-svc", "asia-southeast1"),
    }
    asia_reason = next(v["reason"] for v in r08["violations"] if v["location"] == "asia-southeast1")
    assert "asia-southeast1" in asia_reason and "Always Free" in asia_reason

    # 4. Check 10: --location=all passed, KEEP-only AR policy fails, project-wide aggregate > 450 MiB fails.
    ar_runner = MockGcloud(
        {
            "artifacts repositories list": [
                {
                    "name": "projects/p1/locations/us-central1/repositories/repo-a",
                    "cleanupPolicyDryRun": False,
                    "cleanupPolicies": {"keep2": {"action": "KEEP"}},
                    "sizeBytes": str(250 * 1024 * 1024),
                },
                {
                    "name": "projects/p1/locations/us-east1/repositories/repo-b",
                    "cleanupPolicyDryRun": False,
                    "cleanupPolicies": {"keep2": {"action": "KEEP"}, "del": {"action": "DELETE"}},
                    "sizeBytes": str(250 * 1024 * 1024),
                },
            ]
        }
    )
    r10 = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=ar_runner)
    assert any("--location=all" in c for c in ar_runner.calls if "artifacts" in c)
    assert not any("--location=-" in c for c in ar_runner.calls if "artifacts" in c)
    types_10 = {v["resourceType"]: v for v in r10["violations"] if v["check"] == "10_artifact_registry_hygiene"}
    assert "artifactregistry.repository" in types_10
    assert "missing DELETE cleanup policy" in types_10["artifactregistry.repository"]["reason"]
    assert "artifactregistry.projectTotal" in types_10

    # 5. Check 11: -a passed to du, non-STANDARD storage class fails, aggregate > 4.5 GiB fails, du errors fail.
    gcs_agg_runner = MockGcloud(
        {
            "storage buckets list": [
                {
                    "name": "us-b1",
                    "location": "US-CENTRAL1",
                    "storageClass": "STANDARD",
                    "sizeBytes": str(3 * 1024**3),
                },
                {
                    "name": "us-b2",
                    "location": "US-EAST1",
                    "storageClass": "NEARLINE",
                    "sizeBytes": str(2 * 1024**3),
                },
            ]
        }
    )
    r11 = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=gcs_agg_runner)
    v11 = {v["resourceType"]: v for v in r11["violations"] if v["check"] == "11_gcs_bucket_region_and_size"}
    assert "storage.bucket" in v11 and "NEARLINE" in v11["storage.bucket"]["reason"]
    assert "storage.projectTotal" in v11

    gcs_du_runner = MockGcloud(
        {
            "storage buckets list": [{"name": "du-fail-b", "location": "US-CENTRAL1", "storageClass": "STANDARD"}],
            "storage du": cloud_audit.CommandResult(returncode=1, stdout="", stderr="AccessDeniedException"),
        }
    )
    r11_du = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=gcs_du_runner)
    du_cmds = [c for c in gcs_du_runner.calls if "du" in c]
    assert du_cmds and "-a" in du_cmds[0]
    assert r11_du["violationsCount"] == 1
    assert "AccessDeniedException" in r11_du["violations"][0]["reason"]

    # 6. Check 12: --filter=state!=DESTROYED, DISABLED versions counted, DESTROYED excluded.
    sec_runner_fail = MockGcloud(
        {
            "secrets list": [{"name": "projects/1/secrets/s1"}],
            "secrets versions list": (
                [{"state": "ENABLED"} for _ in range(4)] + [{"state": "DISABLED"} for _ in range(3)]
            ),
        }
    )
    r12_fail = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=sec_runner_fail)
    assert any("--filter=state!=DESTROYED" in c for c in sec_runner_fail.calls if "secrets" in c and "versions" in c)
    assert r12_fail["violationsCount"] == 1
    assert "7 non-DESTROYED" in r12_fail["violations"][0]["reason"]

    sec_runner_ok = MockGcloud(
        {
            "secrets list": [{"name": "projects/1/secrets/s1"}],
            "secrets versions list": (
                [{"state": "ENABLED"} for _ in range(4)]
                + [{"state": "DISABLED"} for _ in range(2)]
                + [{"state": "DESTROYED"} for _ in range(5)]
            ),
        }
    )
    r12_ok = cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=sec_runner_ok)
    assert r12_ok["zeroBillableIdle"] is True


def test_cloud_labs_phase6_terraform_ci_and_teardown_hardening(tmp_path: Path) -> None:
    bootstrap_main = (CLOUD_LABS_DIR / "bootstrap/main.tf").read_text(encoding="utf-8")
    assert '"storage.googleapis.com"' in bootstrap_main
    assert '"cloudbilling.googleapis.com"' in bootstrap_main
    assert 'tag_state  = "ANY"' in bootstrap_main
    assert "retention_duration_seconds = 0" in bootstrap_main

    budgets_tf = (CLOUD_LABS_DIR / "bootstrap/budgets.tf").read_text(encoding="utf-8")
    assert "FORECASTED_SPEND" in budgets_tf

    for tf_rel in (
        "lab-02-pubsub-run/main.tf",
        "lab-03-ml-serving/main.tf",
        "lab-04-genai-eval/main.tf",
        "lab-05-ephemeral-burst/gke/main.tf",
    ):
        txt = (CLOUD_LABS_DIR / tf_rel).read_text(encoding="utf-8")
        assert 'contains(["us-central1", "us-east1", "us-west1"], var.region)' in txt, tf_rel

    for cr_rel in ("lab-02-pubsub-run/main.tf", "lab-03-ml-serving/main.tf"):
        assert "deletion_protection = false" in (CLOUD_LABS_DIR / cr_rel).read_text(encoding="utf-8")

    lab02_tf = (CLOUD_LABS_DIR / "lab-02-pubsub-run/main.tf").read_text(encoding="utf-8")
    assert '"cloudresourcemanager.googleapis.com"' in lab02_tf
    assert "google_project_service_identity" in lab02_tf

    lab03_tf = (CLOUD_LABS_DIR / "lab-03-ml-serving/main.tf").read_text(encoding="utf-8")
    assert "stable_revision_name" in lab03_tf
    assert "roles/iam.serviceAccountUser" in lab03_tf
    assert "roles/run.invoker" in lab03_tf
    assert "ignore_changes" in lab03_tf

    canary_yml = (CLOUD_LABS_DIR / "lab-03-ml-serving/deploy-canary.yml").read_text(encoding="utf-8")
    assert '--to-tags "stable=100"' in canary_yml
    assert "--to-latest" not in canary_yml
    assert "--format=json" in canary_yml
    assert "--filter" not in canary_yml
    assert "--flatten" not in canary_yml
    assert "latestRevision" in canary_yml
    assert '--audiences="${CANARY_URL}"' in canary_yml

    canary_readme = (CLOUD_LABS_DIR / "lab-03-ml-serving/README.md").read_text(encoding="utf-8")
    assert "--format=json" in canary_readme
    assert "--filter" not in canary_readme
    assert "--flatten" not in canary_readme

    gke_tf = (CLOUD_LABS_DIR / "lab-05-ephemeral-burst/gke/main.tf").read_text(encoding="utf-8")
    assert '"compute.googleapis.com"' in gke_tf
    assert '"roles/container.defaultNodeServiceAccount"' in gke_tf
    assert '"roles/artifactregistry.reader"' in gke_tf
    assert "oauth_scopes" in gke_tf

    # Teardown script must refuse destroying bootstrap/
    teardown = CLOUD_LABS_DIR / "tools/teardown_lab.sh"
    res = subprocess.run(
        ["bash", str(teardown), str(CLOUD_LABS_DIR / "bootstrap"), "p1", "bootstrap"],
        cwd=str(tmp_path),
        capture_output=True,
        text=True,
        check=False,
    )
    assert res.returncode != 0
    assert "bootstrap" in res.stderr.lower()


def test_phase7_cloud_audit_teardown_canary_and_eval_regressions(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import os
    import textwrap

    # 1. Check 01: regional disk attached to stopped VM extracts VM's zone (never emits region as --zone).
    r01_reg = cloud_audit.audit_gcp_project(
        "p1",
        locations=("us-central1",),
        runner=MockGcloud(
            {
                "compute instances list": [
                    {
                        "name": "stopped-vm-b",
                        "status": "TERMINATED",
                        "zone": "https://.../zones/us-central1-b",
                        "selfLink": "https://www.googleapis.com/compute/v1/projects/p1/zones/us-central1-b/instances/stopped-vm-b",
                    },
                    {
                        "name": "stopped-vm-c",
                        "status": "STOPPED",
                        "zone": "https://.../zones/us-central1-c",
                        "selfLink": "https://www.googleapis.com/compute/v1/projects/p1/zones/us-central1-c/instances/stopped-vm-c",
                    },
                ],
                "compute disks list": [
                    {
                        "name": "reg-disk-url",
                        "region": "https://.../regions/us-central1",
                        "users": [
                            "https://www.googleapis.com/compute/v1/projects/p1/zones/us-central1-b/instances/stopped-vm-b"
                        ],
                    },
                    {
                        "name": "reg-disk-bare",
                        "region": "https://.../regions/us-central1",
                        "users": ["stopped-vm-c"],
                    },
                ],
            }
        ),
    )
    rems_01 = {v["resource"]: v["remediation"] for v in r01_reg["violations"] if v["check"] == "01_gce_vms_and_disks"}
    assert "reg-disk-url" in rems_01 and "reg-disk-bare" in rems_01
    assert "--zone=us-central1-b " in rems_01["reg-disk-url"]
    assert "--region=us-central1 " in rems_01["reg-disk-url"]
    assert "--zone=us-central1 " not in rems_01["reg-disk-url"]
    assert "--zone=us-central1-c " in rems_01["reg-disk-bare"]
    assert "--region=us-central1 " in rems_01["reg-disk-bare"]
    assert "--zone=us-central1 " not in rems_01["reg-disk-bare"]

    # 2. Check 07: HTTP 403 PERMISSION_DENIED / USER_PROJECT_DENIED mentioning aiplatform.googleapis.com raises RuntimeError.
    for iam_payload in (
        b'{"error":{"code":403,"status":"PERMISSION_DENIED","message":"Caller lacks aiplatform.googleapis.com permission"}}',
        b'{"error":{"code":403,"status":"USER_PROJECT_DENIED","message":"Quota project denied for aiplatform.googleapis.com"}}',
    ):
        with monkeypatch.context() as mp:
            def _403_iam(req: urllib.request.Request, timeout: int = 20, _body: bytes = iam_payload) -> _MockHttpResponse:  # noqa: ARG001
                raise urllib.error.HTTPError(
                    req.full_url,
                    403,
                    "Forbidden",
                    hdrs=None,  # type: ignore[arg-type]
                    fp=io.BytesIO(_body),
                )

            mp.setattr(urllib.request, "urlopen", _403_iam)
            with pytest.raises(RuntimeError, match=r"Vertex AI REST GET failed \(403\)"):
                cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=MockGcloud())

    # 3. Check 08: Knative v1 manualInstanceCount + scalingMode + --scaling=auto remediation.
    r08_manual = cloud_audit.audit_gcp_project(
        "p1",
        locations=("us-central1",),
        runner=MockGcloud(
            {
                "run services list": [
                    {
                        "metadata": {
                            "name": "v1-manual-svc",
                            "labels": {"cloud.googleapis.com/location": "us-central1"},
                            "annotations": {
                                "run.googleapis.com/ingress": "all",
                                "run.googleapis.com/scalingMode": "manual",
                                "run.googleapis.com/manualInstanceCount": "2",
                            },
                        },
                        "spec": {"template": {"metadata": {"annotations": {"autoscaling.knative.dev/minScale": "0"}}}},
                    },
                    {
                        "metadata": {
                            "name": "v1-auto-stale-svc",
                            "labels": {"cloud.googleapis.com/location": "us-central1"},
                            "annotations": {
                                "run.googleapis.com/ingress": "all",
                                "run.googleapis.com/scalingMode": "automatic",
                                "run.googleapis.com/manualInstanceCount": "3",
                            },
                        },
                        "spec": {"template": {"metadata": {"annotations": {"autoscaling.knative.dev/minScale": "0"}}}},
                    },
                    {
                        "name": "projects/p1/locations/us-central1/services/v2-manual-svc",
                        "ingress": "INGRESS_TRAFFIC_ALL",
                        "scaling": {"scalingMode": "MANUAL", "manualInstanceCount": 1},
                        "template": {"containers": [{"resources": {"cpuIdle": True}}]},
                    },
                    {
                        "name": "projects/p1/locations/us-central1/services/v2-min-only-svc",
                        "ingress": "INGRESS_TRAFFIC_ALL",
                        "template": {
                            "scaling": {"minInstanceCount": 1},
                            "containers": [{"resources": {"cpuIdle": True}}],
                        },
                    },
                ]
            }
        ),
    )
    v08 = {v["resource"]: v for v in r08_manual["violations"] if v["check"] == "08_cloud_run_idle_or_paid_ingress"}
    assert set(v08) == {"v1-manual-svc", "v2-manual-svc", "v2-min-only-svc"}
    assert "manualInstanceCount=2" in v08["v1-manual-svc"]["reason"]
    assert "--scaling=auto" in v08["v1-manual-svc"]["remediation"]
    assert "--min-instances=0" in v08["v1-manual-svc"]["remediation"]
    assert "--scaling=auto" in v08["v2-manual-svc"]["remediation"]
    assert "--min-instances=0" in v08["v2-manual-svc"]["remediation"]
    assert "--scaling=auto" not in v08["v2-min-only-svc"]["remediation"]
    assert "--min-instances=0" in v08["v2-min-only-svc"]["remediation"]

    # 4. Check 10: --location=all passed and --location=- never passed.
    ar_runner_all = MockGcloud()
    cloud_audit.audit_gcp_project("p1", locations=("us-central1",), runner=ar_runner_all)
    ar_calls = [c for c in ar_runner_all.calls if "artifacts" in c]
    assert ar_calls and all("--location=all" in c and "--location=-" not in c for c in ar_calls)

    # 5. teardown_lab.sh refuses canonicalized bootstrap paths (bootstrap/. and parent cloud-labs/).
    fake_bin = tmp_path / "fake-bin"
    fake_bin.mkdir()
    tf_marker = tmp_path / "terraform_was_invoked"
    fake_tf = fake_bin / "terraform"
    fake_tf.write_text(f"#!/usr/bin/env bash\ntouch '{tf_marker}'\nexit 99\n", encoding="utf-8")
    os.chmod(fake_tf, 0o755)
    teardown_sh = CLOUD_LABS_DIR / "tools/teardown_lab.sh"
    env_with_fake_tf = {**os.environ, "PATH": f"{fake_bin}:{os.environ.get('PATH', '')}"}

    for target_dir, alias in (
        (str(CLOUD_LABS_DIR / "bootstrap" / "."), "sneaky-alias"),
        (str(CLOUD_LABS_DIR), "all-labs"),
    ):
        td_res = subprocess.run(
            ["bash", str(teardown_sh), target_dir, "p1", alias],
            cwd=str(tmp_path),
            env=env_with_fake_tf,
            capture_output=True,
            text=True,
            check=False,
        )
        assert td_res.returncode != 0
        assert "bootstrap" in td_res.stderr.lower()
        assert not tf_marker.exists(), f"terraform should never run for {target_dir}"

    # 6. lab-03-ml-serving/deploy-canary.yml keeps ${{ ... }} out of run: blocks and safely resolves stable & canary.
    canary_yml = (CLOUD_LABS_DIR / "lab-03-ml-serving/deploy-canary.yml").read_text(encoding="utf-8")
    in_run_block = False
    run_indent = 0
    for line in canary_yml.splitlines():
        stripped = line.lstrip(" ")
        indent = len(line) - len(stripped)
        if in_run_block and stripped and indent <= run_indent:
            in_run_block = False
        if re.match(r"^(?:-\s+)?run:\s*\|", stripped):
            in_run_block = True
            run_indent = indent
            continue
        if in_run_block:
            assert "${{" not in line, f"Untrusted GitHub expression in run block: {line}"

    stable_match = re.search(
        r"STABLE_REV=\"\$\(python3 -c '\n([\s\S]*?)\n\s*' <<<",
        canary_yml,
    )
    assert stable_match is not None
    stable_script = textwrap.dedent(stable_match.group(1))

    canary_match = re.search(
        r"CANARY_URL=\"\$\(python3 -c '\n([\s\S]*?)\n\s*' <<<",
        canary_yml,
    )
    assert canary_match is not None
    canary_script = textwrap.dedent(canary_match.group(1))

    def _run_py(script: str, payload: dict) -> str:
        proc = subprocess.run(
            [sys.executable, "-c", script],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            check=True,
        )
        return proc.stdout.strip()

    assert _run_py(
        stable_script,
        {
            "status": {
                "latestReadyRevisionName": "rev-canary-2",
                "traffic": [
                    {"tag": "stable", "revisionName": "rev-1", "percent": 90, "latestRevision": False},
                    {"tag": "canary", "revisionName": "rev-canary-2", "percent": 10},
                ],
            }
        },
    ) == ""
    assert _run_py(
        stable_script,
        {
            "status": {
                "latestReadyRevisionName": "rev-3",
                "traffic": [
                    {"tag": "stable", "revisionName": "rev-3", "percent": 100, "latestRevision": True},
                    {"revisionName": "rev-1", "percent": 80, "latestRevision": False},
                    {"revisionName": "rev-2", "percent": 20, "latestRevision": False},
                ],
            }
        },
    ) == "rev-1"
    assert _run_py(
        stable_script,
        {
            "status": {
                "latestReadyRevisionName": "rev-0",
                "traffic": [],
            }
        },
    ) == "rev-0"
    assert _run_py(
        canary_script,
        {
            "status": {
                "traffic": [
                    {"tag": "stable", "url": "https://stable---svc.run.app"},
                    {"tag": "canary", "url": "https://canary---svc.run.app"},
                ]
            }
        },
    ) == "https://canary---svc.run.app"

    # 7. lab-04-genai-eval: conditional thinkingConfig and gemini-embedding-001 default/allowlist.
    eval_path = CLOUD_LABS_DIR / "lab-04-genai-eval/run_bounded_eval.py"
    eval_readme = (CLOUD_LABS_DIR / "lab-04-genai-eval/README.md").read_text(encoding="utf-8")
    eval_src = eval_path.read_text(encoding="utf-8")
    assert "text-embedding-004" not in eval_src
    assert "text-embedding-004" not in eval_readme
    assert "gemini-embedding-001" in eval_src
    assert "gemini-embedding-001" in eval_readme

    spec = importlib.util.spec_from_file_location("run_bounded_eval", eval_path)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    sys.modules["run_bounded_eval"] = mod
    spec.loader.exec_module(mod)

    assert mod.main(["--dry-run", "--embedding-model", "text-embedding-004", "--include-embeddings"]) == 2
    assert mod.main(["--dry-run", "--embedding-model", "text-embedding-005", "--include-embeddings"]) == 0

    sent_payloads: list[tuple[str, dict]] = []
    with monkeypatch.context() as mp:
        mp.setattr(mod, "_get_gcloud_access_token", lambda: "mock-token")

        def _fake_post(url: str, _token: str, payload: dict, *, project_id: str) -> dict:  # noqa: ARG001
            sent_payloads.append((url, payload))
            if url.endswith(":predict"):
                return {"predictions": [{"embeddings": {"values": [0.1, 0.2]}}]}
            return {
                "candidates": [{"content": {"parts": [{"text": "Credit alert verified."}]}}],
                "usageMetadata": {"promptTokenCount": 10, "candidatesTokenCount": 8},
            }

        mp.setattr(mod, "_post_vertex_json", _fake_post)

        r_25 = mod.run_eval(
            project_id="p1",
            region="us-central1",
            model="gemini-2.5-flash",
            embedding_model="gemini-embedding-001",
            max_queries=1,
            max_output_tokens=64,
            max_cost_usd=0.25,
            include_embeddings=True,
            live=True,
        )
        assert r_25["embeddingModel"] == "gemini-embedding-001"
        gen_25_cfg = sent_payloads[0][1]["generationConfig"]
        assert gen_25_cfg["thinkingConfig"] == {"thinkingBudget": 0}
        assert sent_payloads[1][0].endswith("/models/gemini-embedding-001:predict")

        sent_payloads.clear()
        mod.run_eval(
            project_id="p1",
            region="us-central1",
            model="gemini-2.0-flash",
            embedding_model="gemini-embedding-001",
            max_queries=1,
            max_output_tokens=64,
            max_cost_usd=0.25,
            include_embeddings=False,
            live=True,
        )
        gen_20_cfg = sent_payloads[0][1]["generationConfig"]
        assert "thinkingConfig" not in gen_20_cfg

    # 8. Multi-region Check 07 cleanly handles access-token unavailable without AssertionError.
    with monkeypatch.context() as mp:
        tok_calls = 0

        def _fake_tok(_runner):
            nonlocal tok_calls
            tok_calls += 1
            return (None, "api-disabled")

        mp.setattr(cloud_audit, "_get_access_token", _fake_tok)
        ml_violations: list[dict] = []
        ml_seen: set[tuple[str, str, str, str]] = set()
        status_out = cloud_audit._check_vertex_online_serving(
            "p1", ["us-central1", "us-east1"], MockGcloud(), ml_violations, ml_seen
        )
        assert tok_calls == 1
        assert status_out == "checked"
        assert ml_violations == []

    # 9. teardown_lab.sh pre-validates ALL discovered dirs against bootstrap/ before destroying any stack.
    pre_root = tmp_path / "cloud-labs-ordered"
    a_lab = pre_root / "a-ephemeral-lab"
    b_strap = pre_root / "bootstrap"
    a_lab.mkdir(parents=True)
    b_strap.mkdir(parents=True)
    (a_lab / "main.tf").write_text('variable "project_id" { type = string }\n', encoding="utf-8")
    (b_strap / "main.tf").write_text('variable "project_id" { type = string }\n', encoding="utf-8")
    tf_marker.unlink(missing_ok=True)
    pre_res = subprocess.run(
        ["bash", str(teardown_sh), str(pre_root), "p1"],
        cwd=str(tmp_path),
        env=env_with_fake_tf,
        capture_output=True,
        text=True,
        check=False,
    )
    assert pre_res.returncode != 0
    assert "bootstrap" in pre_res.stderr.lower()
    assert not tf_marker.exists(), "a-ephemeral-lab must NOT be destroyed when bootstrap/ is also under target"


def test_cloud_labs_residency_audit_locations_and_terraform_polish() -> None:
    assert "asia-southeast2" in cloud_audit.DEFAULT_LOCATIONS

    teardown_src = (CLOUD_LABS_DIR / "tools/teardown_lab.sh").read_text(encoding="utf-8")
    assert "asia-southeast2" in teardown_src

    readme_src = (CLOUD_LABS_DIR / "README.md").read_text(encoding="utf-8")
    for marker in (
        "Synthetic Zero-PII Sandbox",
        "asia-southeast2",
        "europe-west1",
        "constraints/gcp.resourceLocations",
    ):
        assert marker in readme_src, f"cloud-labs/README.md missing residency marker {marker!r}"

    lab02_tf = (CLOUD_LABS_DIR / "lab-02-pubsub-run/main.tf").read_text(encoding="utf-8")
    assert 'data "google_project" "current"' not in lab02_tf

    lab03_tf = (CLOUD_LABS_DIR / "lab-03-ml-serving/main.tf").read_text(encoding="utf-8")
    assert "google_secret_manager_secret_iam_member.runtime_secret_access" in lab03_tf


def test_zero_emojis_across_cloud_labs_directory() -> None:
    for path in sorted(CLOUD_LABS_DIR.rglob("*")):
        if path.is_file() and path.suffix in {".tf", ".yml", ".yaml", ".md", ".py", ".sh", ".sql"}:
            text = path.read_text(encoding="utf-8")
            assert not EMOJI_RE.search(text), f"Emoji detected in {path}"
