from service.pipeline import process
from service.watermark import initial_state


def test_same_timestamp_events_split_across_batches_are_both_loaded():
    first, state = process([{"id": "a", "ts": 100}], initial_state())
    second, state = process([{"id": "b", "ts": 100}], state)
    assert [e["id"] for e in first] == ["a"]
    assert [e["id"] for e in second] == ["b"]
    assert state["boundary_ids"] == ["a", "b"]


def test_replaying_a_batch_does_not_duplicate_boundary_events():
    batch = [{"id": "a", "ts": 100}, {"id": "b", "ts": 100}]
    _, state = process(batch, initial_state())
    replayed, _ = process(batch, state)
    assert replayed == []
