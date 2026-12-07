#!/usr/bin/env python3
"""Offline-testable GCP Zero-Billable-Idle Auditor for Beelzebub Tier-2 Cloud Labs.

Uses Python 3.12 standard library only and runs read-only `gcloud --format=json`
commands. Emits strict JSON directly compatible with `validateCloudAuditJson()`
in `src/state/progressStore.ts`.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import json
import re
import subprocess
import sys
import time
from typing import Any, Callable
import urllib.error
import urllib.parse
import urllib.request


ALWAYS_FREE_GCS_REGIONS = frozenset({"us-central1", "us-east1", "us-west1"})
ALWAYS_FREE_CLOUD_RUN_REGIONS = ALWAYS_FREE_GCS_REGIONS
ARTIFACT_REGISTRY_MAX_BYTES = 450 * 1024 * 1024  # 450 MiB safe ceiling under 0.5 GB free tier
GCS_MAX_BYTES = int(4.5 * 1024 * 1024 * 1024)  # 4.5 GiB safe ceiling under 5 GB free tier
SECRET_MANAGER_FREE_VERSION_LIMIT = 6
DEFAULT_LOCATIONS = ("us-central1", "us-east1", "us-west1", "asia-southeast1", "asia-southeast2")

API_DISABLED_MARKERS = (
    "service_not_activated",
    "service_disabled",
    "accessnotconfigured",
    "has not been used in project",
    "is not enabled",
    "not enabled on project",
    "api_not_enabled",
    "service is disabled",
)


@dataclass(frozen=True)
class CommandResult:
    returncode: int
    stdout: str
    stderr: str = ""


CommandRunner = Callable[[list[str]], CommandResult]


def default_gcloud_runner(cmd: list[str]) -> CommandResult:
    """Execute a read-only gcloud subprocess and capture stdout/stderr."""
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    except FileNotFoundError as exc:
        return CommandResult(returncode=127, stdout="", stderr=str(exc))
    return CommandResult(returncode=proc.returncode, stdout=proc.stdout, stderr=proc.stderr)


def _short_segment(resource_ref: str) -> str:
    if not resource_ref:
        return ""
    return resource_ref.rstrip("/").rsplit("/", 1)[-1]


def _is_api_disabled(stderr: str) -> bool:
    lowered = stderr.lower()
    return any(marker in lowered for marker in API_DISABLED_MARKERS)


def _run_json_list(
    runner: CommandRunner,
    cmd: list[str],
) -> tuple[list[dict[str, Any]], str]:
    """Run a gcloud --format=json command; return (items, status_note)."""
    res = runner(cmd)
    if res.returncode != 0:
        if _is_api_disabled(res.stderr):
            return [], "api-disabled"
        raise RuntimeError(
            f"Command failed ({res.returncode}): {' '.join(cmd)} :: {res.stderr.strip()}"
        )
    raw = res.stdout.strip()
    if not raw:
        return [], "ok"
    parsed = json.loads(raw)
    if isinstance(parsed, list):
        return [item for item in parsed if isinstance(item, dict)], "ok"
    if isinstance(parsed, dict):
        return [parsed], "ok"
    return [], "ok"


def _add_violation(
    violations: list[dict[str, Any]],
    seen_keys: set[tuple[str, str, str, str]],
    *,
    check_id: str,
    resource_type: str,
    resource: str,
    location: str,
    reason: str,
    remediation: str,
) -> None:
    dedupe_key = (check_id, resource_type, location, resource)
    if dedupe_key in seen_keys:
        return
    seen_keys.add(dedupe_key)
    violations.append(
        {
            "check": check_id,
            "resourceType": resource_type,
            "resource": resource,
            "location": location,
            "reason": reason,
            "remediation": remediation,
        }
    )


def _is_stopped_vm_ref(
    user_ref: str,
    disk_loc: str,
    stopped_self_links: set[str],
    stopped_zone_names: set[tuple[str, str]],
    stopped_names: set[str],
    active_names: set[str],
) -> bool:
    cleaned = user_ref.strip()
    if not cleaned:
        return False
    if cleaned in stopped_self_links:
        return True
    match = re.search(r"/zones/([^/]+)/instances/([^/]+)$", cleaned)
    if match:
        return (match.group(1), match.group(2)) in stopped_zone_names
    short_name = _short_segment(cleaned)
    if (disk_loc, short_name) in stopped_zone_names:
        return True
    return short_name in stopped_names and short_name not in active_names


def _resolve_stopped_vm_zone(
    user_ref: str,
    vm_name: str,
    disk_loc: str,
    is_regional_disk: bool,
    stopped_zone_names: set[tuple[str, str]],
) -> str:
    match = re.search(r"/zones/([^/]+)/instances/([^/]+)$", user_ref.strip())
    if match:
        return match.group(1)

    matching_zones = sorted(z for z, n in stopped_zone_names if n == vm_name and z)
    if is_regional_disk:
        regional_matches = [z for z in matching_zones if z.startswith(f"{disk_loc}-")]
        if regional_matches:
            return regional_matches[0]
        if matching_zones:
            return matching_zones[0]
        return "<VM_ZONE>"

    if (disk_loc, vm_name) in stopped_zone_names:
        return disk_loc
    if matching_zones:
        return matching_zones[0]
    return disk_loc


def _check_gce_vms_and_disks(
    project_id: str,
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    statuses: list[str] = []
    vms, st_vm = _run_json_list(
        runner,
        ["gcloud", "compute", "instances", "list", f"--project={project_id}", "--format=json"],
    )
    statuses.append(st_vm)
    stopped_self_links: set[str] = set()
    stopped_zone_names: set[tuple[str, str]] = set()
    stopped_names: set[str] = set()
    active_names: set[str] = set()

    for vm in vms:
        status = str(vm.get("status", "RUNNING")).upper()
        name = str(vm.get("name", "unknown-vm"))
        zone = _short_segment(str(vm.get("zone") or "us-central1-a"))
        self_link = str(vm.get("selfLink") or "").strip()
        if status in {"TERMINATED", "STOPPED"}:
            if self_link:
                stopped_self_links.add(self_link)
            stopped_zone_names.add((zone, name))
            stopped_names.add(name)
        else:
            active_names.add(name)
            _add_violation(
                violations,
                seen,
                check_id="01_gce_vms_and_disks",
                resource_type="compute.instance",
                resource=name,
                location=zone,
                reason=f"GCE VM '{name}' is in state {status} (incurs hourly compute billing).",
                remediation=f"gcloud compute instances delete {name} --zone={zone} --project={project_id} --quiet",
            )

    disks, st_disk = _run_json_list(
        runner,
        ["gcloud", "compute", "disks", "list", f"--project={project_id}", "--format=json"],
    )
    statuses.append(st_disk)
    for disk in disks:
        users = [str(u) for u in (disk.get("users") or []) if str(u).strip()]
        name = str(disk.get("name", "unknown-disk"))
        loc = _short_segment(str(disk.get("zone") or disk.get("region") or "us-central1-a"))
        is_regional_disk = bool(disk.get("region") and not disk.get("zone"))
        loc_flag = f"--region={loc}" if is_regional_disk else f"--zone={loc}"
        if not users:
            _add_violation(
                violations,
                seen,
                check_id="01_gce_vms_and_disks",
                resource_type="compute.disk",
                resource=name,
                location=loc,
                reason=f"Unattached persistent disk '{name}' incurs idle GB-month charges.",
                remediation=f"gcloud compute disks delete {name} {loc_flag} --project={project_id} --quiet",
            )
        elif all(
            _is_stopped_vm_ref(
                user_ref,
                loc,
                stopped_self_links,
                stopped_zone_names,
                stopped_names,
                active_names,
            )
            for user_ref in users
        ):
            vm_names = [_short_segment(u) for u in users]
            first_vm = vm_names[0]
            first_vm_zone = _resolve_stopped_vm_zone(
                users[0],
                first_vm,
                loc,
                is_regional_disk,
                stopped_zone_names,
            )
            _add_violation(
                violations,
                seen,
                check_id="01_gce_vms_and_disks",
                resource_type="compute.disk",
                resource=name,
                location=loc,
                reason=(
                    f"Persistent disk '{name}' is attached only to stopped/terminated VM(s) "
                    f"({', '.join(vm_names)}) and still incurs 24/7 GB-month charges."
                ),
                remediation=(
                    f"gcloud compute instances delete {first_vm} --zone={first_vm_zone} --project={project_id} --quiet && "
                    f"gcloud compute disks delete {name} {loc_flag} --project={project_id} --quiet"
                ),
            )
    return "api-disabled" if all(s == "api-disabled" for s in statuses) else "checked"


def _check_static_external_ips(
    project_id: str,
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    addrs, status = _run_json_list(
        runner,
        ["gcloud", "compute", "addresses", "list", f"--project={project_id}", "--format=json"],
    )
    for addr in addrs:
        addr_type = str(addr.get("addressType", "EXTERNAL")).upper()
        if addr_type == "EXTERNAL":
            name = str(addr.get("name", "unknown-ip"))
            region_url = str(addr.get("region", ""))
            if region_url:
                loc = _short_segment(region_url)
                scope_flag = f"--region={loc}"
            else:
                loc = "global"
                scope_flag = "--global"
            _add_violation(
                violations,
                seen,
                check_id="02_static_external_ips",
                resource_type="compute.address",
                resource=name,
                location=loc,
                reason=f"Static external IP '{name}' ({addr.get('status', 'RESERVED')}) incurs hourly IPv4 charges.",
                remediation=f"gcloud compute addresses delete {name} {scope_flag} --project={project_id} --quiet",
            )
    return status


def _check_gke_clusters(
    project_id: str,
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    clusters, status = _run_json_list(
        runner,
        ["gcloud", "container", "clusters", "list", f"--project={project_id}", "--format=json"],
    )
    for cluster in clusters:
        name = str(cluster.get("name", "unknown-cluster"))
        loc = str(cluster.get("location") or cluster.get("zone") or "us-central1")
        _add_violation(
            violations,
            seen,
            check_id="03_gke_clusters",
            resource_type="container.cluster",
            resource=name,
            location=loc,
            reason=f"Active GKE cluster '{name}' incurs hourly cluster/pod billing (~$70+/mo if left idle).",
            remediation=f"gcloud container clusters delete {name} --location={loc} --project={project_id} --quiet",
        )
    return status


def _check_managed_databases_and_caches(
    project_id: str,
    locations: tuple[str, ...],
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    statuses: list[str] = []

    sql_instances, st_sql = _run_json_list(
        runner,
        ["gcloud", "sql", "instances", "list", f"--project={project_id}", "--format=json"],
    )
    statuses.append(st_sql)
    for inst in sql_instances:
        name = str(inst.get("name", "unknown-sql"))
        region = str(inst.get("region", "us-central1"))
        _add_violation(
            violations,
            seen,
            check_id="04_managed_databases_and_caches",
            resource_type="sql.instance",
            resource=name,
            location=region,
            reason=f"Cloud SQL instance '{name}' bills hourly even at zero queries.",
            remediation=f"gcloud sql instances delete {name} --project={project_id} --quiet",
        )

    spanner_instances, st_spanner = _run_json_list(
        runner,
        ["gcloud", "spanner", "instances", "list", f"--project={project_id}", "--format=json"],
    )
    statuses.append(st_spanner)
    for sp in spanner_instances:
        name = _short_segment(str(sp.get("name", "unknown-spanner")))
        _add_violation(
            violations,
            seen,
            check_id="04_managed_databases_and_caches",
            resource_type="spanner.instance",
            resource=name,
            location=_short_segment(str(sp.get("config", "regional-us-central1"))),
            reason=f"Cloud Spanner instance '{name}' incurs high fixed hourly compute costs.",
            remediation=f"gcloud spanner instances delete {name} --project={project_id} --quiet",
        )

    for loc in locations:
        alloy_clusters, st_alloy = _run_json_list(
            runner,
            [
                "gcloud",
                "alloydb",
                "clusters",
                "list",
                f"--region={loc}",
                f"--project={project_id}",
                "--format=json",
            ],
        )
        statuses.append(st_alloy)
        for cluster in alloy_clusters:
            name = _short_segment(str(cluster.get("name", "unknown-alloydb")))
            _add_violation(
                violations,
                seen,
                check_id="04_managed_databases_and_caches",
                resource_type="alloydb.cluster",
                resource=name,
                location=loc,
                reason=f"AlloyDB cluster '{name}' costs $250+/mo while provisioned.",
                remediation=f"gcloud alloydb clusters delete {name} --region={loc} --force --project={project_id} --quiet",
            )

        redis_instances, st_redis = _run_json_list(
            runner,
            [
                "gcloud",
                "redis",
                "instances",
                "list",
                f"--region={loc}",
                f"--project={project_id}",
                "--format=json",
            ],
        )
        statuses.append(st_redis)
        for redis_inst in redis_instances:
            name = _short_segment(str(redis_inst.get("name", "unknown-redis")))
            inst_loc = str(redis_inst.get("locationId") or loc)
            _add_violation(
                violations,
                seen,
                check_id="04_managed_databases_and_caches",
                resource_type="redis.instance",
                resource=name,
                location=inst_loc,
                reason=f"Memorystore Redis instance '{name}' incurs continuous hourly uptime fees.",
                remediation=f"gcloud redis instances delete {name} --region={loc} --project={project_id} --quiet",
            )

    return "api-disabled" if all(s == "api-disabled" for s in statuses) else "checked"


def _check_composer_and_dataproc(
    project_id: str,
    locations: tuple[str, ...],
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    statuses: list[str] = []

    envs, st_comp = _run_json_list(
        runner,
        [
            "gcloud",
            "composer",
            "environments",
            "list",
            f"--locations={','.join(locations)}",
            f"--project={project_id}",
            "--format=json",
        ],
    )
    statuses.append(st_comp)
    for env in envs:
        full_name = str(env.get("name", "unknown-composer"))
        name = _short_segment(full_name)
        match = re.search(r"/locations/([^/]+)/", full_name)
        loc = match.group(1) if match else locations[0]
        _add_violation(
            violations,
            seen,
            check_id="05_composer_and_dataproc_clusters",
            resource_type="composer.environment",
            resource=name,
            location=loc,
            reason=f"Cloud Composer environment '{name}' costs $300-$450/mo even idle.",
            remediation=f"gcloud composer environments delete {name} --location={loc} --project={project_id} --quiet",
        )

    for loc in locations:
        dp_clusters, st_dp = _run_json_list(
            runner,
            [
                "gcloud",
                "dataproc",
                "clusters",
                "list",
                f"--region={loc}",
                f"--project={project_id}",
                "--format=json",
            ],
        )
        statuses.append(st_dp)
        for cluster in dp_clusters:
            name = str(cluster.get("clusterName") or _short_segment(str(cluster.get("name", "unknown-dataproc"))))
            _add_violation(
                violations,
                seen,
                check_id="05_composer_and_dataproc_clusters",
                resource_type="dataproc.cluster",
                resource=name,
                location=loc,
                reason=f"Persistent Dataproc cluster '{name}' keeps GCE master/worker VMs running 24/7.",
                remediation=f"gcloud dataproc clusters delete {name} --region={loc} --project={project_id} --quiet",
            )

    return "api-disabled" if all(s == "api-disabled" for s in statuses) else "checked"


def _check_dataflow_jobs(
    project_id: str,
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    jobs, status = _run_json_list(
        runner,
        [
            "gcloud",
            "dataflow",
            "jobs",
            "list",
            f"--project={project_id}",
            "--status=active",
            "--format=json",
        ],
    )
    terminal_states = {"JOB_STATE_DONE", "JOB_STATE_CANCELLED", "JOB_STATE_FAILED", "JOB_STATE_DRAINED"}
    for job in jobs:
        state = str(job.get("currentState", "JOB_STATE_RUNNING")).upper()
        if state not in terminal_states:
            job_id = str(job.get("id") or job.get("name") or "unknown-job")
            region = str(job.get("location") or "us-central1")
            _add_violation(
                violations,
                seen,
                check_id="06_dataflow_jobs",
                resource_type="dataflow.job",
                resource=job_id,
                location=region,
                reason=f"Active Dataflow job '{job_id}' ({state}) keeps worker VMs billed.",
                remediation=f"gcloud dataflow jobs cancel {job_id} --region={region} --project={project_id}",
            )
    return status


def _get_access_token(runner: CommandRunner) -> tuple[str | None, str]:
    res = runner(["gcloud", "auth", "print-access-token"])
    if res.returncode != 0:
        if _is_api_disabled(res.stderr):
            return None, "api-disabled"
        raise RuntimeError(
            f"Command failed ({res.returncode}): gcloud auth print-access-token :: {res.stderr.strip()}"
        )
    token = res.stdout.strip()
    if not token:
        raise RuntimeError("Empty access token from gcloud auth print-access-token.")
    return token, "ok"


def _vertex_rest_list(
    url: str,
    collection_key: str,
    access_token: str,
    project_id: str,
) -> tuple[list[dict[str, Any]], str]:
    items: list[dict[str, Any]] = []
    page_token: str | None = None
    while True:
        page_url = url
        if page_token:
            sep = "&" if "?" in url else "?"
            page_url = f"{url}{sep}pageToken={urllib.parse.quote(page_token, safe='')}"
        req = urllib.request.Request(
            page_url,
            headers={
                "Authorization": f"Bearer {access_token}",
                "X-Goog-User-Project": project_id,
                "Accept": "application/json",
            },
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw_body = resp.read()
        except urllib.error.HTTPError as exc:
            raw_err = exc.read() if hasattr(exc, "read") else b""
            err_body = raw_err.decode("utf-8", errors="replace") if isinstance(raw_err, bytes) else str(raw_err)
            if exc.code == 403 and _is_api_disabled(err_body):
                return [], "api-disabled"
            raise RuntimeError(f"Vertex AI REST GET failed ({exc.code}) for {page_url}: {err_body[:300]}") from exc

        text = raw_body.decode("utf-8") if isinstance(raw_body, bytes) else str(raw_body)
        data = json.loads(text) if text.strip() else {}
        if isinstance(data, dict):
            items.extend(item for item in (data.get(collection_key) or []) if isinstance(item, dict))
            next_tok = data.get("nextPageToken")
            page_token = str(next_tok) if next_tok else None
        else:
            page_token = None
        if not page_token:
            break
    return items, "ok"


def _check_vertex_online_serving(
    project_id: str,
    locations: tuple[str, ...],
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    statuses: list[str] = []
    cached_token: str | None = None
    token_status = "ok"
    token_checked = False

    for loc in locations:
        endpoints, st_ep = _run_json_list(
            runner,
            [
                "gcloud",
                "ai",
                "endpoints",
                "list",
                f"--region={loc}",
                f"--project={project_id}",
                "--format=json",
            ],
        )
        statuses.append(st_ep)
        for ep in endpoints:
            deployed = ep.get("deployedModels") or []
            if deployed:
                ep_id = _short_segment(str(ep.get("name", "unknown-endpoint")))
                _add_violation(
                    violations,
                    seen,
                    check_id="07_vertex_online_serving",
                    resource_type="aiplatform.endpoint",
                    resource=ep_id,
                    location=loc,
                    reason=f"Vertex AI Endpoint '{ep_id}' has {len(deployed)} deployed model(s) incurring 24/7 VM/GPU billing.",
                    remediation=f"gcloud ai endpoints undeploy-model {ep_id} --region={loc} --deployed-model-id={deployed[0].get('id', '<MODEL_ID>')} --project={project_id} && gcloud ai endpoints delete {ep_id} --region={loc} --project={project_id} --quiet",
                )

        idx_eps, st_idx = _run_json_list(
            runner,
            [
                "gcloud",
                "ai",
                "index-endpoints",
                "list",
                f"--region={loc}",
                f"--project={project_id}",
                "--format=json",
            ],
        )
        statuses.append(st_idx)
        for idx_ep in idx_eps:
            deployed_idx = idx_ep.get("deployedIndexes") or []
            if deployed_idx:
                idx_id = _short_segment(str(idx_ep.get("name", "unknown-index-endpoint")))
                _add_violation(
                    violations,
                    seen,
                    check_id="07_vertex_online_serving",
                    resource_type="aiplatform.indexEndpoint",
                    resource=idx_id,
                    location=loc,
                    reason=f"Vertex Vector Search Index Endpoint '{idx_id}' has {len(deployed_idx)} deployed index(es) billing hourly.",
                    remediation=f"gcloud ai index-endpoints undeploy-index {idx_id} --region={loc} --deployed-index-id={deployed_idx[0].get('id', '<DEPLOYED_INDEX_ID>')} --project={project_id}",
                )

        if st_ep == "api-disabled" and st_idx == "api-disabled":
            statuses.extend(["api-disabled", "api-disabled"])
            continue

        if not token_checked:
            cached_token, token_status = _get_access_token(runner)
            token_checked = True
        if cached_token is None:
            statuses.append(token_status)
            continue

        assert cached_token is not None
        fs_url = f"https://{loc}-aiplatform.googleapis.com/v1/projects/{project_id}/locations/{loc}/featurestores"
        featurestores, st_fs = _vertex_rest_list(fs_url, "featurestores", cached_token, project_id)
        statuses.append(st_fs)
        for fs in featurestores:
            osc = fs.get("onlineServingConfig") or {}
            fixed_nodes = int(osc.get("fixedNodeCount") or 0)
            min_nodes = int(((osc.get("scaling") or {}).get("minNodeCount")) or 0)
            if fixed_nodes > 0 or min_nodes > 0:
                fs_id = _short_segment(str(fs.get("name", "unknown-featurestore")))
                _add_violation(
                    violations,
                    seen,
                    check_id="07_vertex_online_serving",
                    resource_type="aiplatform.featurestore",
                    resource=fs_id,
                    location=loc,
                    reason=f"Vertex Featurestore '{fs_id}' has always-on online serving nodes ({max(fixed_nodes, min_nodes)}).",
                    remediation=(
                        f'curl -sf -X DELETE -H "Authorization: Bearer $(gcloud auth print-access-token)" '
                        f'-H "X-Goog-User-Project: {project_id}" '
                        f'"{fs_url}/{fs_id}?force=true" '
                        f"# Console: https://console.cloud.google.com/vertex-ai/feature-store?project={project_id}"
                    ),
                )

        fos_url = f"https://{loc}-aiplatform.googleapis.com/v1/projects/{project_id}/locations/{loc}/featureOnlineStores"
        fos_list, st_fos = _vertex_rest_list(fos_url, "featureOnlineStores", cached_token, project_id)
        statuses.append(st_fos)
        for fos in fos_list:
            fos_id = _short_segment(str(fos.get("name", "unknown-online-store")))
            _add_violation(
                violations,
                seen,
                check_id="07_vertex_online_serving",
                resource_type="aiplatform.featureOnlineStore",
                resource=fos_id,
                location=loc,
                reason=f"Vertex Feature Online Store '{fos_id}' provisions hourly Bigtable/Optimized nodes.",
                remediation=(
                    f'curl -sf -X DELETE -H "Authorization: Bearer $(gcloud auth print-access-token)" '
                    f'-H "X-Goog-User-Project: {project_id}" '
                    f'"{fos_url}/{fos_id}?force=true" '
                    f"# Console: https://console.cloud.google.com/vertex-ai/feature-store/online-stores?project={project_id}"
                ),
            )

    return "api-disabled" if all(s == "api-disabled" for s in statuses) else "checked"


def _extract_cloud_run_fields(svc: dict[str, Any]) -> tuple[str, str, int, int, bool, str]:
    metadata = svc.get("metadata") or {}
    name = _short_segment(str(svc.get("name") or metadata.get("name") or "unknown-run-service"))

    labels = metadata.get("labels") or {}
    loc = str(svc.get("location") or labels.get("cloud.googleapis.com/location") or "")
    if not loc and isinstance(svc.get("name"), str):
        m = re.search(r"/locations/([^/]+)/", svc["name"])
        if m:
            loc = m.group(1)
    if not loc:
        loc = "us-central1"

    # Support both Cloud Run v1 Knative JSON and Cloud Run v2 JSON shapes.
    spec = svc.get("spec") or {}
    v1_tmpl = spec.get("template") or {}
    v1_tmpl_anns = (v1_tmpl.get("metadata") or {}).get("annotations") or {}
    v1_svc_anns = metadata.get("annotations") or {}

    v2_tmpl = svc.get("template") or {}
    v2_tmpl_scaling = v2_tmpl.get("scaling") or {}
    v2_svc_scaling = svc.get("scaling") or {}

    min_candidates = [
        v1_tmpl_anns.get("autoscaling.knative.dev/minScale"),
        v1_svc_anns.get("run.googleapis.com/minScale"),
        v2_tmpl_scaling.get("minInstanceCount"),
        v2_svc_scaling.get("minInstanceCount"),
    ]
    min_scale = max((int(val) for val in min_candidates if val is not None and str(val).strip() != ""), default=0)

    v2_scaling_mode = str(v2_svc_scaling.get("scalingMode") or "").strip().upper()
    v2_manual_raw = v2_svc_scaling.get("manualInstanceCount")
    v2_manual = int(v2_manual_raw) if v2_manual_raw is not None and str(v2_manual_raw).strip() != "" else 0
    if v2_scaling_mode and v2_scaling_mode != "MANUAL":
        v2_manual = 0

    v1_scaling_mode = str(
        v1_svc_anns.get("run.googleapis.com/scalingMode")
        or v1_tmpl_anns.get("run.googleapis.com/scalingMode")
        or ""
    ).strip().lower()
    v1_manual_raw = v1_svc_anns.get("run.googleapis.com/manualInstanceCount")
    if v1_manual_raw is None or str(v1_manual_raw).strip() == "":
        v1_manual_raw = v1_tmpl_anns.get("run.googleapis.com/manualInstanceCount")
    v1_manual = int(v1_manual_raw) if v1_manual_raw is not None and str(v1_manual_raw).strip() != "" else 0
    if v1_scaling_mode and v1_scaling_mode != "manual":
        v1_manual = 0

    manual_scale = max(v2_manual, v1_manual)

    cpu_idle = True
    if str(v1_tmpl_anns.get("run.googleapis.com/cpu-throttling", "")).lower() == "false":
        cpu_idle = False
    for container in v2_tmpl.get("containers") or []:
        if (container.get("resources") or {}).get("cpuIdle") is False:
            cpu_idle = False

    ingress = str(
        svc.get("ingress")
        or v1_svc_anns.get("run.googleapis.com/ingress")
        or "INGRESS_TRAFFIC_ALL"
    )
    return name, loc, min_scale, manual_scale, cpu_idle, ingress


def _check_cloud_run(
    project_id: str,
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    services, status = _run_json_list(
        runner,
        [
            "gcloud",
            "run",
            "services",
            "list",
            "--platform=managed",
            f"--project={project_id}",
            "--format=json",
        ],
    )
    for svc in services:
        name, loc, min_scale, manual_scale, cpu_idle, ingress = _extract_cloud_run_fields(svc)
        problems: list[str] = []
        non_us_region = loc.lower() not in ALWAYS_FREE_CLOUD_RUN_REGIONS
        if min_scale > 0:
            problems.append(f"minScale={min_scale} (>0)")
        if manual_scale > 0:
            problems.append(f"manualInstanceCount={manual_scale} (>0)")
        if not cpu_idle:
            problems.append("cpu_idle=false (always-allocated CPU)")
        if ingress in {"INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER", "internal-and-cloud-load-balancing"}:
            problems.append(f"ingress={ingress} (requires $18+/mo LB)")
        if non_us_region:
            problems.append(f"region={loc} (non-US Tier-2 region has zero Always Free quota)")

        if problems:
            if non_us_region:
                remediation = (
                    f"gcloud run services delete {name} --region={loc} --project={project_id} --quiet"
                )
            else:
                scaling_flag = "--scaling=auto " if manual_scale > 0 else ""
                remediation = (
                    f"gcloud run services update {name} --region={loc} {scaling_flag}--min-instances=0 "
                    f"--cpu-throttling --ingress=all --project={project_id} --quiet"
                )
            _add_violation(
                violations,
                seen,
                check_id="08_cloud_run_idle_or_paid_ingress",
                resource_type="run.service",
                resource=name,
                location=loc,
                reason=f"Cloud Run service '{name}' violates scale-to-zero / Always Free / $0 ingress rules: {', '.join(problems)}.",
                remediation=remediation,
            )
    return status


def _check_paid_networking(
    project_id: str,
    locations: tuple[str, ...],
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    statuses: list[str] = []

    fwd_rules, st_fr = _run_json_list(
        runner,
        ["gcloud", "compute", "forwarding-rules", "list", f"--project={project_id}", "--format=json"],
    )
    statuses.append(st_fr)
    for rule in fwd_rules:
        name = str(rule.get("name", "unknown-forwarding-rule"))
        region_url = str(rule.get("region", ""))
        if region_url:
            loc = _short_segment(region_url)
            scope_flag = f"--region={loc}"
        else:
            loc = "global"
            scope_flag = "--global"
        _add_violation(
            violations,
            seen,
            check_id="09_paid_networking_lb_nat_vpc",
            resource_type="compute.forwardingRule",
            resource=name,
            location=loc,
            reason=f"Load Balancer forwarding rule '{name}' bills ~$18+/mo minimum.",
            remediation=f"gcloud compute forwarding-rules delete {name} {scope_flag} --project={project_id} --quiet",
        )

    routers, st_nat = _run_json_list(
        runner,
        ["gcloud", "compute", "routers", "list", f"--project={project_id}", "--format=json"],
    )
    statuses.append(st_nat)
    for router in routers:
        nats = router.get("nats") or []
        if nats:
            router_name = str(router.get("name", "unknown-router"))
            reg = _short_segment(str(router.get("region", "us-central1")))
            nat_names = ",".join(str(n.get("name", "nat")) for n in nats)
            _add_violation(
                violations,
                seen,
                check_id="09_paid_networking_lb_nat_vpc",
                resource_type="compute.routerNat",
                resource=f"{router_name}:{nat_names}",
                location=reg,
                reason=f"Cloud NAT ({nat_names}) on router '{router_name}' incurs fixed hourly gateway charges.",
                remediation=f"gcloud compute routers nats delete {nats[0].get('name', 'nat')} --router={router_name} --region={reg} --project={project_id} --quiet",
            )

    for loc in locations:
        connectors, st_vpc = _run_json_list(
            runner,
            [
                "gcloud",
                "compute",
                "networks",
                "vpc-access",
                "connectors",
                "list",
                f"--region={loc}",
                f"--project={project_id}",
                "--format=json",
            ],
        )
        statuses.append(st_vpc)
        for conn in connectors:
            conn_name = _short_segment(str(conn.get("name", "unknown-connector")))
            _add_violation(
                violations,
                seen,
                check_id="09_paid_networking_lb_nat_vpc",
                resource_type="vpcaccess.connector",
                resource=conn_name,
                location=loc,
                reason=f"Serverless VPC Connector '{conn_name}' bills 24/7 for minimum e2-micro instances (~$15+/mo).",
                remediation=f"gcloud compute networks vpc-access connectors delete {conn_name} --region={loc} --project={project_id} --quiet",
            )

    return "api-disabled" if all(s == "api-disabled" for s in statuses) else "checked"


def _has_delete_cleanup_policy(policies: Any) -> bool:
    if isinstance(policies, dict):
        items = list(policies.values())
    elif isinstance(policies, list):
        items = policies
    else:
        return False
    return any(
        isinstance(item, dict) and str(item.get("action", "")).upper() == "DELETE"
        for item in items
    )


def _check_artifact_registry(
    project_id: str,
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    repos, status = _run_json_list(
        runner,
        [
            "gcloud",
            "artifacts",
            "repositories",
            "list",
            "--location=all",
            f"--project={project_id}",
            "--format=json",
        ],
    )
    total_bytes = 0
    any_single_oversized = False
    first_repo_id = "<REPO>"
    first_loc = "us-central1"

    for repo in repos:
        full_name = str(repo.get("name", "unknown-repo"))
        repo_id = _short_segment(full_name)
        m = re.search(r"/locations/([^/]+)/", full_name)
        loc = m.group(1) if m else "us-central1"
        if first_repo_id == "<REPO>":
            first_repo_id = repo_id
            first_loc = loc
        policies = repo.get("cleanupPolicies") or {}
        dry_run = bool(repo.get("cleanupPolicyDryRun", False))
        size_bytes = int(repo.get("sizeBytes") or 0)
        total_bytes += size_bytes

        issues: list[str] = []
        if not policies:
            issues.append("missing cleanupPolicies")
        else:
            if dry_run:
                issues.append("cleanupPolicyDryRun=true (policies not enforced)")
            if not _has_delete_cleanup_policy(policies):
                issues.append("missing DELETE cleanup policy (KEEP-only rules never delete old tagged images)")
        if size_bytes > ARTIFACT_REGISTRY_MAX_BYTES:
            any_single_oversized = True
            mib = size_bytes / (1024 * 1024)
            issues.append(f"size={mib:.1f} MiB (>450 MiB free-tier cap)")

        if issues:
            _add_violation(
                violations,
                seen,
                check_id="10_artifact_registry_hygiene",
                resource_type="artifactregistry.repository",
                resource=repo_id,
                location=loc,
                reason=f"Artifact Registry '{repo_id}' risk: {', '.join(issues)}.",
                remediation=f"gcloud artifacts repositories set-cleanup-policies {repo_id} --location={loc} --project={project_id} --policy=cleanup-policy.json --no-dry-run",
            )

    if total_bytes > ARTIFACT_REGISTRY_MAX_BYTES and not any_single_oversized:
        total_mib = total_bytes / (1024 * 1024)
        _add_violation(
            violations,
            seen,
            check_id="10_artifact_registry_hygiene",
            resource_type="artifactregistry.projectTotal",
            resource=f"{project_id}:artifact-registry-total",
            location="global",
            reason=f"Project-wide Artifact Registry storage is {total_mib:.1f} MiB across {len(repos)} repo(s) (>450 MiB Always Free cap).",
            remediation=f"gcloud artifacts repositories set-cleanup-policies {first_repo_id} --location={first_loc} --project={project_id} --policy=cleanup-policy.json --no-dry-run",
        )
    return status


def _parse_bucket_size_bytes(bucket: dict[str, Any], runner: CommandRunner) -> tuple[int | None, str | None]:
    if bucket.get("sizeBytes") is not None:
        return int(bucket["sizeBytes"]), None
    name = str(bucket.get("name") or "")
    if not name:
        return 0, None
    res = runner(["gcloud", "storage", "du", "-s", "-a", f"gs://{name}"])
    if res.returncode != 0:
        err_lower = res.stderr.lower()
        if "matched no objects" in err_lower:
            return 0, None
        return None, (
            f"failed to measure bucket size via gcloud storage du -s -a "
            f"(exit {res.returncode}): {res.stderr.strip() or 'unknown error'}"
        )
    if not res.stdout.strip():
        return 0, None
    match = re.match(r"^\s*(\d+)\b", res.stdout.strip())
    if not match:
        return None, f"unable to parse gcloud storage du output: {res.stdout.strip()[:80]}"
    return int(match.group(1)), None


def _check_gcs_buckets(
    project_id: str,
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    buckets, status = _run_json_list(
        runner,
        ["gcloud", "storage", "buckets", "list", f"--project={project_id}", "--format=json"],
    )
    total_bytes = 0
    any_single_oversized = False
    first_bucket = "<BUCKET>"

    for bucket in buckets:
        name = str(bucket.get("name") or bucket.get("id") or "unknown-bucket")
        if first_bucket == "<BUCKET>":
            first_bucket = name
        location = str(bucket.get("location") or "").lower()
        storage_class = str(bucket.get("storageClass") or bucket.get("default_storage_class") or "STANDARD").upper()
        size_bytes, size_err = _parse_bucket_size_bytes(bucket, runner)
        issues: list[str] = []
        if location not in ALWAYS_FREE_GCS_REGIONS:
            issues.append(
                f"location '{location or 'unknown'}' is not a US Always Free single-region ({'/'.join(sorted(ALWAYS_FREE_GCS_REGIONS))})"
            )
        if storage_class != "STANDARD":
            issues.append(
                f"storageClass='{storage_class}' is not STANDARD (NEARLINE/COLDLINE/ARCHIVE incur early-deletion/retrieval fees and no Always Free tier)"
            )
        if size_err:
            issues.append(size_err)
        elif size_bytes is not None:
            total_bytes += size_bytes
            if size_bytes > GCS_MAX_BYTES:
                any_single_oversized = True
                gib = size_bytes / (1024**3)
                issues.append(f"size={gib:.2f} GiB (>4.5 GiB cap)")

        if issues:
            _add_violation(
                violations,
                seen,
                check_id="11_gcs_bucket_region_and_size",
                resource_type="storage.bucket",
                resource=name,
                location=location or "unknown",
                reason=f"GCS bucket '{name}' risk: {'; '.join(issues)}.",
                remediation=f"gcloud storage rm -r gs://{name}/tmp/ && gcloud storage buckets describe gs://{name}",
            )

    if total_bytes > GCS_MAX_BYTES and not any_single_oversized:
        total_gib = total_bytes / (1024**3)
        _add_violation(
            violations,
            seen,
            check_id="11_gcs_bucket_region_and_size",
            resource_type="storage.projectTotal",
            resource=f"{project_id}:gcs-storage-total",
            location="global",
            reason=f"Project-wide GCS storage is {total_gib:.2f} GiB across {len(buckets)} bucket(s) (>4.5 GiB Always Free cap).",
            remediation=f"gcloud storage rm -r gs://{first_bucket}/tmp/ && gcloud storage du -s -a gs://{first_bucket}",
        )
    return status


def _check_secret_manager(
    project_id: str,
    runner: CommandRunner,
    violations: list[dict[str, Any]],
    seen: set[tuple[str, str, str, str]],
) -> str:
    secrets, status = _run_json_list(
        runner,
        ["gcloud", "secrets", "list", f"--project={project_id}", "--format=json"],
    )
    total_active = 0
    secret_ids: list[str] = []
    for sec in secrets:
        sec_id = _short_segment(str(sec.get("name", "")))
        if not sec_id:
            continue
        secret_ids.append(sec_id)
        versions, _ = _run_json_list(
            runner,
            [
                "gcloud",
                "secrets",
                "versions",
                "list",
                sec_id,
                f"--project={project_id}",
                "--filter=state!=DESTROYED",
                "--format=json",
            ],
        )
        billable = [v for v in versions if str(v.get("state", "ENABLED")).upper() != "DESTROYED"]
        total_active += len(billable)

    if total_active > SECRET_MANAGER_FREE_VERSION_LIMIT:
        first_secret = secret_ids[0] if secret_ids else "<SECRET_ID>"
        _add_violation(
            violations,
            seen,
            check_id="12_secret_manager_active_versions",
            resource_type="secretmanager.projectTotal",
            resource=f"{project_id}:enabled-secret-versions",
            location="global",
            reason=(
                f"Project has {total_active} non-DESTROYED (ENABLED/DISABLED) secret versions "
                f"(Always Free cap is {SECRET_MANAGER_FREE_VERSION_LIMIT})."
            ),
            remediation=f"gcloud secrets versions destroy <OLD_VERSION> --secret={first_secret} --project={project_id} --quiet",
        )
    return status


def audit_gcp_project(
    project_id: str,
    *,
    lab_id: str = "sandbox",
    locations: tuple[str, ...] = DEFAULT_LOCATIONS,
    runner: CommandRunner = default_gcloud_runner,
    audited_at_ms: int | None = None,
) -> dict[str, Any]:
    """Run all 12 read-only zero-billable-idle checks and return deterministic audit JSON."""
    if not project_id.strip():
        raise ValueError("project_id must be a non-empty string.")
    if not lab_id.strip():
        raise ValueError("lab_id must be a non-empty string.")

    violations: list[dict[str, Any]] = []
    seen_keys: set[tuple[str, str, str, str]] = set()
    checks: dict[str, str] = {}

    checks["01_gce_vms_and_disks"] = _check_gce_vms_and_disks(project_id, runner, violations, seen_keys)
    checks["02_static_external_ips"] = _check_static_external_ips(project_id, runner, violations, seen_keys)
    checks["03_gke_clusters"] = _check_gke_clusters(project_id, runner, violations, seen_keys)
    checks["04_managed_databases_and_caches"] = _check_managed_databases_and_caches(
        project_id, locations, runner, violations, seen_keys
    )
    checks["05_composer_and_dataproc_clusters"] = _check_composer_and_dataproc(
        project_id, locations, runner, violations, seen_keys
    )
    checks["06_dataflow_jobs"] = _check_dataflow_jobs(project_id, runner, violations, seen_keys)
    checks["07_vertex_online_serving"] = _check_vertex_online_serving(
        project_id, locations, runner, violations, seen_keys
    )
    checks["08_cloud_run_idle_or_paid_ingress"] = _check_cloud_run(
        project_id, runner, violations, seen_keys
    )
    checks["09_paid_networking_lb_nat_vpc"] = _check_paid_networking(
        project_id, locations, runner, violations, seen_keys
    )
    checks["10_artifact_registry_hygiene"] = _check_artifact_registry(
        project_id, runner, violations, seen_keys
    )
    checks["11_gcs_bucket_region_and_size"] = _check_gcs_buckets(
        project_id, runner, violations, seen_keys
    )
    checks["12_secret_manager_active_versions"] = _check_secret_manager(
        project_id, runner, violations, seen_keys
    )

    sorted_violations = sorted(
        violations,
        key=lambda v: (v["check"], v["resourceType"], v["resource"], v["location"]),
    )
    remediation_commands = sorted({v["remediation"] for v in sorted_violations})
    zero_idle = len(sorted_violations) == 0

    canonical_payload = {
        "labId": lab_id.strip(),
        "projectId": project_id.strip(),
        "zeroBillableIdle": zero_idle,
        "violationsCount": len(sorted_violations),
        "violations": sorted_violations,
        "remediationCommands": remediation_commands,
        "checks": checks,
    }
    audit_digest = hashlib.sha256(
        json.dumps(canonical_payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()

    ts_ms = audited_at_ms if audited_at_ms is not None else int(time.time() * 1000)
    ts_iso = datetime.fromtimestamp(ts_ms / 1000.0, tz=timezone.utc).isoformat()

    return {
        **canonical_payload,
        "auditDigest": audit_digest,
        "auditedAt": ts_ms,
        "auditedAtIso": ts_iso,
    }


def _format_human_report(report: dict[str, Any]) -> str:
    lines = [
        "Beelzebub Tier-2 GCP Zero-Billable-Idle Audit",
        f"Lab ID          : {report['labId']}",
        f"Project ID      : {report['projectId']}",
        f"Zero Idle Cost  : {'PASS' if report['zeroBillableIdle'] else 'FAIL'}",
        f"Violations      : {report['violationsCount']}",
        f"Audit Digest    : {report['auditDigest']}",
        f"Audited At (UTC): {report['auditedAtIso']}",
        "",
        "Checks (12/12):",
    ]
    for check_name, check_state in report["checks"].items():
        lines.append(f"  - {check_name}: {check_state}")

    if report["violations"]:
        lines.append("")
        lines.append("Violations:")
        for v in report["violations"]:
            lines.append(
                f"  [FAIL] [{v['check']}] {v['resourceType']} {v['resource']} ({v['location']}): {v['reason']}"
            )
            lines.append(f"         Fix: {v['remediation']}")

    return "\n".join(lines)


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Read-only 12-check GCP zero-billable-idle teardown auditor."
    )
    parser.add_argument("--project", required=True, help="Target GCP sandbox project ID.")
    parser.add_argument("--lab-id", default="sandbox", help="Lab identifier recorded in CLOUD_AUDIT.json.")
    parser.add_argument(
        "--locations",
        default=",".join(DEFAULT_LOCATIONS),
        help="Comma-separated regions for regional GCP checks.",
    )
    parser.add_argument("--json", action="store_true", help="Emit strict JSON output.")
    parser.add_argument(
        "--strict-exit",
        action="store_true",
        help="Exit with code 2 when any billable idle violation is detected.",
    )
    return parser


def main(
    argv: list[str] | None = None,
    *,
    runner: CommandRunner = default_gcloud_runner,
) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)
    locations = tuple(loc.strip() for loc in args.locations.split(",") if loc.strip())
    if not locations:
        locations = DEFAULT_LOCATIONS

    try:
        report = audit_gcp_project(
            args.project,
            lab_id=args.lab_id,
            locations=locations,
            runner=runner,
        )
    except Exception as exc:
        print(f"[ERROR] Cloud audit aborted: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print(_format_human_report(report))

    if args.strict_exit and not report["zeroBillableIdle"]:
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
