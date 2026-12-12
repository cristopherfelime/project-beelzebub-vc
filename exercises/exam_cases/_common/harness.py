"""Shared helpers for held-out exam harnesses.

Never copied into a learner workspace. A harness is run as
`python -B -s <heldout.py> <target_dir>` inside a disposable temp copy of the
learner work dir and prints exactly one `EXAM_RESULT:<nonce> <json>` line.
"""

from __future__ import annotations

import hashlib
import importlib.util
import json
import os
import sys

_NONCE = os.environ.pop("EXAM_NONCE", "")


def target_dir() -> str:
    return os.path.abspath(sys.argv[1])


def use_target() -> str:
    path = target_dir()
    sys.path.insert(0, path)
    return path


def load_reference(name: str, path: str):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


class Recorder:
    """Collects boolean outcomes plus a fingerprint of every observed value."""

    def __init__(self) -> None:
        self.core: list[bool] = []
        self.edge: list[bool] = []
        self._fp = hashlib.sha256()

    def _bucket(self, name: str) -> list[bool]:
        return self.core if name == "core" else self.edge

    def eq(self, bucket: str, thunk, want) -> None:
        try:
            got = thunk()
        except Exception as exc:  # learner bug: record as an observed exception
            got = ("EXC", type(exc).__name__)
        self._fp.update(repr(got).encode("utf-8", "replace"))
        try:
            ok = bool(got == want)
        except Exception:
            ok = False
        self._bucket(bucket).append(ok)

    def raises(self, bucket: str, thunk, exc_type) -> None:
        try:
            thunk()
        except exc_type as exc:
            self._fp.update(type(exc).__name__.encode())
            self._bucket(bucket).append(True)
            return
        except Exception as exc:
            self._fp.update(b"wrong:" + type(exc).__name__.encode())
            self._bucket(bucket).append(False)
            return
        self._fp.update(b"no-raise")
        self._bucket(bucket).append(False)

    def flag(self, bucket: str, ok: bool) -> None:
        self._fp.update(b"1" if ok else b"0")
        self._bucket(bucket).append(bool(ok))

    def emit(self) -> None:
        payload = {"core": self.core, "edge": self.edge, "fp": self._fp.hexdigest()}
        sys.__stdout__.write(f"EXAM_RESULT:{_NONCE} {json.dumps(payload)}\n")
        sys.__stdout__.flush()
        os._exit(0)
