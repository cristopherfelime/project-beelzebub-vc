"""Tests for D1 flagship portfolio lifecycle & sanitized reviewer packet tooling."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

import portfolio_packet as pp  # noqa: E402


def _make_valid_workspace(tmp_path: Path, project: str = "cap-01") -> Path:
    ws = tmp_path / f"ws-{project}"
    (ws / "docs").mkdir(parents=True)
    for rel in pp.REQUIRED_PACKET_FILES:
        if rel == "PACKET_INPUTS.json":
            continue
        (ws / rel).write_text(
            f"# {project} {rel}\n\nClean workspace-relative documentation for {project}.\n",
            encoding="utf-8",
        )
    bench = pp.run_local_benchmark(project, "small", runs=3, seed=202602)
    inputs = {
        "project": project,
        "fixture_version": pp.FIXTURE_VERSION,
        "baseline_submission_digest": "sha256:" + "1" * 64,
        "release_v2_submission_digest": "sha256:" + "2" * 64,
        "regression_test": {
            "test_file": "tests/test_release_v2_regression.py",
            "failed_on_baseline": True,
            "passed_on_release_v2": True,
            "intentional_output_change": True,
        },
        "benchmark": bench,
        "limitations": [
            "Measured locally on synthetic offline fixtures (small preset); not a cloud warehouse throughput claim."
        ],
    }
    (ws / "PACKET_INPUTS.json").write_text(json.dumps(inputs, indent=2), encoding="utf-8")
    return ws


@pytest.mark.parametrize("project", ["cap-01", "cap-05", "cap-06"])
def test_deterministic_dataset_and_benchmark_across_flagships(tmp_path: Path, project: str) -> None:
    d1 = pp.generate_synthetic_dataset(project, "small", seed=202602, out_dir=tmp_path / "run1")
    d2 = pp.generate_synthetic_dataset(project, "small", seed=202602, out_dir=tmp_path / "run2")
    d_alt = pp.generate_synthetic_dataset(project, "small", seed=202699, out_dir=tmp_path / "run3")
    assert d1["dataset_digest"] == d2["dataset_digest"]
    assert d1["dataset_digest"] != d_alt["dataset_digest"]
    assert d1["synthetic"] is True

    bench = pp.run_local_benchmark(project, "small", runs=3, seed=202602)
    assert bench["deterministic_output_verified"] is True
    assert len(bench["elapsed_ms"]["samples"]) == 3
    assert bench["execution_mode"] == "offline-fixture"


@pytest.mark.parametrize("project", ["cap-01", "cap-05", "cap-06"])
def test_build_sanitized_reviewer_packet_succeeds(tmp_path: Path, project: str) -> None:
    ws = _make_valid_workspace(tmp_path, project)
    out = tmp_path / f"out-{project}"
    md_path, json_path, manifest = pp.build_reviewer_packet(
        project, ws, out, reviewer_type="human-offline"
    )
    assert md_path.is_file()
    assert json_path.is_file()
    assert manifest["schema_version"] == "beelzebub.portfolio_packet.v1"
    assert manifest["status"] == "passed"
    assert manifest["follow_up_change_verified"] is True
    assert manifest["benchmark_reproduced"] is True
    assert manifest["reviewed_by_type"] == "human-offline"
    # Verify zero absolute paths leaked
    md_text = md_path.read_text(encoding="utf-8")
    json_text = json_path.read_text(encoding="utf-8")
    assert str(tmp_path) not in md_text
    assert str(tmp_path) not in json_text


def test_negative_missing_artifact_rejected(tmp_path: Path) -> None:
    ws = _make_valid_workspace(tmp_path, "cap-01")
    (ws / "docs/INCIDENT_TIMELINE.md").unlink()
    with pytest.raises(ValueError, match="Missing required packet artifacts.*INCIDENT_TIMELINE"):
        pp.build_reviewer_packet("cap-01", ws, tmp_path / "out")


def test_negative_unreproduced_benchmark_rejected(tmp_path: Path) -> None:
    ws = _make_valid_workspace(tmp_path, "cap-05")
    inputs = json.loads((ws / "PACKET_INPUTS.json").read_text(encoding="utf-8"))
    inputs["benchmark"]["deterministic_output_verified"] = False
    (ws / "PACKET_INPUTS.json").write_text(json.dumps(inputs), encoding="utf-8")
    with pytest.raises(ValueError, match="unreproduced"):
        pp.build_reviewer_packet("cap-05", ws, tmp_path / "out")


def test_negative_stale_baseline_and_missing_regression_proof_rejected(tmp_path: Path) -> None:
    ws = _make_valid_workspace(tmp_path, "cap-06")
    inputs = json.loads((ws / "PACKET_INPUTS.json").read_text(encoding="utf-8"))
    inputs["release_v2_submission_digest"] = inputs["baseline_submission_digest"]
    inputs["regression_test"]["failed_on_baseline"] = False
    (ws / "PACKET_INPUTS.json").write_text(json.dumps(inputs), encoding="utf-8")
    with pytest.raises(ValueError, match="Stale baseline[\\s\\S]*failed_on_baseline"):
        pp.build_reviewer_packet("cap-06", ws, tmp_path / "out")


@pytest.mark.parametrize(
    "leak_text,expected_kind",
    [
        ("Stored locally at /home/alice/secrets/data.csv", "absolute_posix_path"),
        ("Contact alice.smith@example-corp.org for keys", "email_address"),
        ("API token sk-1234567890abcdef12345678", "secret_token"),
        ("Copy from _reference/heldout.py", "answer_key_leak"),
    ],
)
def test_negative_private_content_blocked(
    tmp_path: Path, leak_text: str, expected_kind: str
) -> None:
    ws = _make_valid_workspace(tmp_path, "cap-01")
    (ws / "docs/PR_AND_REVIEW.md").write_text(leak_text, encoding="utf-8")
    with pytest.raises(ValueError, match=expected_kind):
        pp.build_reviewer_packet("cap-01", ws, tmp_path / "out")


def test_sample_portfolio_packet_fixture_matches_schema() -> None:
    sample = (
        Path(__file__).resolve().parent.parent
        / "portfolio-packet-starter"
        / "sample_portfolio_packet_v1.json"
    )
    assert sample.is_file()
    raw = sample.read_text(encoding="utf-8")
    assert pp.scan_for_private_content(raw, sample.name) == []
    data = json.loads(raw)
    assert data["schema_version"] == "beelzebub.portfolio_packet.v1"
    assert data["project_id"] == "cap-01-lifecycle"
    assert data["follow_up_change_verified"] is True
    assert data["benchmark_reproduced"] is True
