.PHONY: doctor test-all test-python test-sql test-dsa test-iac test-genai test-data-platform test-privacy test-polars-duckdb kata-reset timed-dsa

PYTHON := python/.venv/bin/python
TARGET ?= solutions

doctor:
	$(PYTHON) kata.py doctor

test-all:
	$(PYTHON) kata.py test all --target $(TARGET)

test-python:
	$(PYTHON) kata.py test python --target $(TARGET)

test-sql:
	$(PYTHON) kata.py test sql-de --target $(TARGET)

test-dsa:
	$(PYTHON) kata.py test dsa --target $(TARGET)

test-iac:
	$(PYTHON) kata.py test iac --target $(TARGET)

test-genai:
	$(PYTHON) kata.py test genai --target $(TARGET)

test-data-platform:
	$(PYTHON) kata.py test data-platform --target $(TARGET)

test-privacy:
	$(PYTHON) kata.py test privacy --target $(TARGET)

test-polars-duckdb:
	$(PYTHON) kata.py test polars-duckdb --target $(TARGET)

kata-reset:
	$(PYTHON) kata.py reset all

timed-dsa:
	$(PYTHON) kata.py timed-dsa
