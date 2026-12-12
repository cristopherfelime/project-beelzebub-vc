"""Exam case trees are fixtures, not part of the repo-wide pytest collection.

Starter workspaces and reference learner tests are only executed by
`exercises/exam_runner.py` inside disposable temp copies.
"""

collect_ignore_glob = ["*"]
