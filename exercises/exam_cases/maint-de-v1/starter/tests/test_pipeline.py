from service.pipeline import process
from service.watermark import initial_state


def ids(events):
    return [e["id"] for e in events]


def test_single_batch_is_loaded_and_deduplicated():
    accepted, state = process([{"id": "a", "ts": 1}, {"id": "b", "ts": 2}, {"id": "a", "ts": 1}])
    assert ids(accepted) == ["a", "b"]
    assert state["watermark"] == 2


def test_newer_batch_advances_the_watermark():
    _, state = process([{"id": "a", "ts": 1}])
    accepted, state = process([{"id": "b", "ts": 5}], state)
    assert ids(accepted) == ["b"]
    assert state == {"watermark": 5, "boundary_ids": ["b"]}


def test_events_older_than_the_watermark_are_dropped():
    _, state = process([{"id": "a", "ts": 10}])
    accepted, _ = process([{"id": "late", "ts": 3}], state)
    assert accepted == []


def test_empty_batch_keeps_state():
    state = {"watermark": 4, "boundary_ids": ["q"]}
    accepted, new_state = process([], state)
    assert accepted == [] and new_state == state


def test_malformed_rows_are_skipped():
    accepted, _ = process([{"id": "a", "ts": 1}, {"id": "b"}, None], initial_state())
    assert ids(accepted) == ["a"]
