from service.dedupe import dedupe


def test_first_occurrence_wins_and_order_is_kept():
    events = [{"id": "a", "value": 1}, {"id": "b", "value": 2}, {"id": "a", "value": 3}]
    assert dedupe(events) == [{"id": "a", "value": 1}, {"id": "b", "value": 2}]


def test_previously_seen_ids_are_dropped():
    events = [{"id": "a"}, {"id": "b"}]
    assert [e["id"] for e in dedupe(events, seen_ids=["a"])] == ["b"]
