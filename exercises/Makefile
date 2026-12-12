.PHONY: doctor test-all test-all-python test-all-solutions test-python test-sql test-dsa test-iac test-genai test-data-platform test-privacy test-polars-duckdb test-dbt-duckdb test-analytics test-math test-go test-rust test-scala kata-reset timed-dsa

PYTHON := python/.venv/bin/python
TARGET ?= practice

doctor:
	$(PYTHON) kata.py doctor

test-all:
	$(PYTHON) kata.py test all --target $(TARGET)

test-all-python:
	$(PYTHON) kata.py test all --target $(TARGET) --python-only

test-all-solutions:
	$(PYTHON) kata.py test all --target solutions --python-only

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

test-dbt-duckdb:
	$(PYTHON) kata.py test dbt-duckdb --target $(TARGET)

test-analytics:
	$(PYTHON) kata.py test analytics --target $(TARGET)

test-math:
	$(PYTHON) kata.py test math --target $(TARGET)

test-go:
	$(PYTHON) kata.py test go --target $(TARGET)

test-rust:
	$(PYTHON) kata.py test rust --target $(TARGET)

test-scala:
	$(PYTHON) kata.py test scala --target $(TARGET)

kata-reset:
	$(PYTHON) kata.py reset all

timed-dsa:
	$(PYTHON) kata.py timed-dsa
