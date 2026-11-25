from __future__ import annotations

import ast
import json
from pathlib import Path
import re

import pytest

TOOLS_DIR = Path(__file__).resolve().parent
COLAB_LABS_DIR = TOOLS_DIR.parent
REPO_ROOT = COLAB_LABS_DIR.parent

EXPECTED_NOTEBOOKS: dict[str, tuple[str, ...]] = {
    "colab-01-gbdt-shap-onnx/lab.ipynb": ("ch-4-2", "ch-4-3", "ch-4-5", "ch-4-6", "cap-04"),
    "colab-02-pytorch-amp-profiler/lab.ipynb": ("ch-4-7",),
    "colab-03-vllm-kvcache-bench/lab.ipynb": ("ch-5-2", "ch-6-1", "cap-05"),
    "colab-04-qlora-sft-dpo-budget/lab.ipynb": ("ch-6-2", "ch-6-6"),
    "colab-05-hybrid-rag-rerank-docling/lab.ipynb": ("ch-6-3", "ch-6-5", "ch-6-6", "cap-06"),
}

NOTEBOOK_PARAMS = [
    pytest.param(rel_path, id=rel_path.split("/")[0])
    for rel_path in EXPECTED_NOTEBOOKS
]

SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("Google API key", re.compile(r"AIza[0-9A-Za-z_-]{20,}")),
    ("OpenAI/Sk key", re.compile(r"sk-[0-9A-Za-z]{20,}")),
    ("HuggingFace token", re.compile(r"hf_[0-9A-Za-z]{20,}")),
    ("GitHub token", re.compile(r"gh[po]_[0-9A-Za-z]{20,}")),
    ("Private key block", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
)

EMOJI_RE = re.compile(
    "["
    "\U0001F300-\U0001FAFF"
    "\U0001F1E6-\U0001F1FF"
    "\u2600-\u27BF"
    "\uFE0F"
    "\u200D"
    "]+"
)


def _cell_source(cell: dict) -> str:
    raw = cell.get("source", "")
    if isinstance(raw, list):
        return "".join(raw)
    return str(raw)


def _load_notebook(rel_path: str) -> dict:
    nb_path = COLAB_LABS_DIR / rel_path
    assert nb_path.is_file(), f"Missing notebook: {nb_path}"
    return json.loads(nb_path.read_text(encoding="utf-8"))


def _strip_magic_lines(source: str) -> str:
    kept_lines = [
        line
        for line in source.splitlines()
        if not line.lstrip().startswith(("%", "!"))
    ]
    return "\n".join(kept_lines)


def _assert_no_secrets_or_emojis(text: str, label: str) -> None:
    for secret_name, pat in SECRET_PATTERNS:
        assert not pat.search(text), f"Hardcoded {secret_name} detected in {label}"
    assert not EMOJI_RE.search(text), f"Unicode emoji detected in {label}"


def test_colab_readme_policy_and_zero_emojis() -> None:
    readme_path = COLAB_LABS_DIR / "README.md"
    assert readme_path.is_file(), f"Missing README: {readme_path}"
    text = readme_path.read_text(encoding="utf-8")
    lower = text.lower()

    assert "200" in text, "colab-labs/README.md must document the 200 monthly CU allowance"
    assert re.search(r"90[\s-]?day", text, re.IGNORECASE), "colab-labs/README.md must mention 90-day inactivity purge"
    assert "runtime.unassign()" in text, "colab-labs/README.md must mention runtime.unassign()"
    assert ("vs code" in lower or "vscode" in lower) and re.search(
        r"disconnect|unassign|terminate|delete\s+runtime|remove\s+server|stop",
        lower,
    ), "colab-labs/README.md must include VS Code Colab extension disconnect guidance"
    assert "secret" in lower and re.search(
        r"privacy|zero[\s-]?secret|never\s+upload|\.env|userdata",
        lower,
    ), "colab-labs/README.md must document privacy and Colab Secrets rules"
    _assert_no_secrets_or_emojis(text, "colab-labs/README.md")


@pytest.mark.parametrize("rel_path", NOTEBOOK_PARAMS)
def test_notebook_structure_and_clean_outputs(rel_path: str) -> None:
    nb = _load_notebook(rel_path)
    assert nb.get("nbformat") == 4, f"{rel_path}: nbformat must be 4"
    cells = nb.get("cells")
    assert isinstance(cells, list) and len(cells) >= 5, f"{rel_path}: expected >= 5 cells"

    for idx, cell in enumerate(cells):
        if cell.get("cell_type") == "code":
            assert cell.get("outputs") == [], f"{rel_path} cell[{idx}]: outputs must be empty []"
            assert cell.get("execution_count") is None, f"{rel_path} cell[{idx}]: execution_count must be None"


@pytest.mark.parametrize("rel_path", NOTEBOOK_PARAMS)
def test_notebook_header_cell_contract(rel_path: str) -> None:
    nb = _load_notebook(rel_path)
    cells = nb["cells"]
    assert cells[0].get("cell_type") == "markdown", f"{rel_path}: cells[0] must be markdown"
    header = _cell_source(cells[0])

    for expected_id in EXPECTED_NOTEBOOKS[rel_path]:
        assert expected_id in header, f"{rel_path} cells[0] missing mapped ID {expected_id!r}"

    assert re.search(r"\b(?:L4|A100)\b", header), f"{rel_path} cells[0] must mention CUDA GPU tier (L4 or A100)"
    assert re.search(r"\bCUs?\b|compute\s+units?", header, re.IGNORECASE), (
        f"{rel_path} cells[0] must mention CU estimate"
    )
    assert re.search(r"privacy|zero[\s-]?secret", header, re.IGNORECASE) and re.search(
        r"secret|\.env|key|userdata|never\s+upload",
        header,
        re.IGNORECASE,
    ), f"{rel_path} cells[0] must contain explicit privacy / zero-secrets warning"


@pytest.mark.parametrize("rel_path", NOTEBOOK_PARAMS)
def test_notebook_telemetry_cell_contract(rel_path: str) -> None:
    nb = _load_notebook(rel_path)
    cells = nb["cells"]
    assert cells[1].get("cell_type") == "code", f"{rel_path}: cells[1] must be code"
    telemetry = _cell_source(cells[1])

    assert "torch.cuda.get_device_name" in telemetry, f"{rel_path} cells[1] must call torch.cuda.get_device_name"
    assert "torch.cuda.is_available" in telemetry, f"{rel_path} cells[1] must check torch.cuda.is_available"
    assert "bf16" in telemetry.lower(), f"{rel_path} cells[1] must check bf16 support"
    assert "cpu" in telemetry.lower() and re.search(
        r"fallback|no\s+cuda|without\s+gpu|cpu[-\s]only",
        telemetry,
        re.IGNORECASE,
    ), f"{rel_path} cells[1] must include a CPU fallback branch/message"


@pytest.mark.parametrize("rel_path", NOTEBOOK_PARAMS)
def test_notebook_final_code_cell_summary_and_unassign(rel_path: str) -> None:
    nb = _load_notebook(rel_path)
    code_cells = [c for c in nb["cells"] if c.get("cell_type") == "code"]
    assert code_cells, f"{rel_path}: expected at least one code cell"
    final_code = _cell_source(code_cells[-1])

    assert "COLAB_RUN_SUMMARY.json" in final_code, f"{rel_path} final code cell must write COLAB_RUN_SUMMARY.json"
    assert "json.dump" in final_code, f"{rel_path} final code cell must serialize summary via json.dump"
    assert re.search(r"AUTO_UNASSIGN\s*=\s*True", final_code), (
        f"{rel_path} final code cell must set AUTO_UNASSIGN = True"
    )
    assert "runtime.unassign()" in final_code, f"{rel_path} final code cell must call runtime.unassign()"


@pytest.mark.parametrize("rel_path", NOTEBOOK_PARAMS)
def test_notebook_code_cells_ast_parse(rel_path: str) -> None:
    nb = _load_notebook(rel_path)
    for idx, cell in enumerate(nb["cells"]):
        if cell.get("cell_type") != "code":
            continue
        source = _cell_source(cell)
        for line in source.splitlines():
            if line.lstrip().startswith("%pip"):
                assert not line.rstrip().endswith("\\"), (
                    f"{rel_path} cell[{idx}]: %pip magic must be single-line without trailing backslash"
                )
        cleaned = _strip_magic_lines(source)
        try:
            ast.parse(cleaned, mode="exec")
        except SyntaxError as exc:
            pytest.fail(f"{rel_path} cell[{idx}] failed ast.parse: {exc}")


@pytest.mark.parametrize("rel_path", NOTEBOOK_PARAMS)
def test_notebook_zero_secrets_and_zero_emojis(rel_path: str) -> None:
    nb = _load_notebook(rel_path)
    for idx, cell in enumerate(nb["cells"]):
        _assert_no_secrets_or_emojis(_cell_source(cell), f"{rel_path} cell[{idx}]")


def test_colab_04_qlora_sft_dpo_domain_contract() -> None:
    nb = _load_notebook("colab-04-qlora-sft-dpo-budget/lab.ipynb")
    full_src = "\n".join(_cell_source(c) for c in nb["cells"])

    for marker in (
        "BitsAndBytesConfig",
        "nf4",
        "bnb_4bit_use_double_quant",
        "prepare_model_for_kbit_training",
        "use_reentrant",
        "paged_adamw_8bit",
        "LoraConfig",
        "SFTTrainer",
        "DPOTrainer",
        "max_memory_allocated",
        "calculate_vram_budget",
    ):
        assert marker in full_src, f"colab-04 missing required QLoRA/VRAM contract marker {marker!r}"


def test_colab_05_hybrid_rag_rerank_docling_domain_contract() -> None:
    nb = _load_notebook("colab-05-hybrid-rag-rerank-docling/lab.ipynb")
    full_src = "\n".join(_cell_source(c) for c in nb["cells"])

    for marker in (
        "FPX-504",
        "DUITNOW-408",
        "TAC",
        "docling",
        "SentenceTransformer",
        "BAAI/bge-reranker-v2-m3",
        "reciprocal_rank_fusion",
        "TIE_POSITION_INCONSISTENT",
        "np.linalg.norm",
    ):
        assert marker in full_src, f"colab-05 missing required Hybrid RAG/Eval marker {marker!r}"

    assert "recall" in full_src.lower() and "mrr" in full_src.lower() and "ndcg" in full_src.lower()


def test_cloud_labs_readme_mentions_colab_and_zero_emojis() -> None:
    cloud_readme = REPO_ROOT / "cloud-labs/README.md"
    assert cloud_readme.is_file(), f"Missing {cloud_readme}"
    text = cloud_readme.read_text(encoding="utf-8")

    _assert_no_secrets_or_emojis(text, "cloud-labs/README.md")
    assert "Pay-per-token `gemini-2.5-flash` (`lab-04`) or CPU ONNX Cloud Run (`lab-03`)" in text
    assert "colab-labs/" in text
    assert "200 CUs/mo" in text
