from service.watermark import advance, initial_state, is_stale


def test_initial_state_is_empty():
    assert initial_state() == {"watermark": -1, "boundary_ids": []}


def test_old_events_are_stale_and_new_events_are_not():
    assert is_stale(5, 10) is True
    assert is_stale(11, 10) is False


def test_advance_tracks_boundary_ids():
    state = advance(initial_state(), [{"id": "b", "ts": 7}, {"id": "a", "ts": 7}, {"id": "z", "ts": 3}])
    assert state == {"watermark": 7, "boundary_ids": ["a", "b"]}


def test_advance_does_not_mutate_input_state():
    state = {"watermark": 5, "boundary_ids": ["x"]}
    advance(state, [{"id": "y", "ts": 9}])
    assert state == {"watermark": 5, "boundary_ids": ["x"]}
