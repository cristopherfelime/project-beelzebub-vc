from service.loader import normalize, normalize_all, parse_ts


def test_parse_ts_accepts_int_and_iso_strings():
    assert parse_ts(100) == 100
    assert parse_ts("1970-01-01T00:01:40Z") == 100


def test_parse_ts_rejects_bad_values():
    assert parse_ts(True) is None
    assert parse_ts(-1) is None
    assert parse_ts("not-a-date") is None
    assert parse_ts(None) is None


def test_normalize_defaults_value_and_rejects_malformed_rows():
    assert normalize({"id": "a", "ts": 5}) == {"id": "a", "ts": 5, "value": 0}
    assert normalize({"id": "", "ts": 5}) is None
    assert normalize("junk") is None


def test_normalize_all_skips_malformed():
    rows = [{"id": "a", "ts": 1}, {"ts": 2}, {"id": "b", "ts": "x"}]
    assert [e["id"] for e in normalize_all(rows)] == ["a"]
