use beelzebub_rust_exercises::traits_and_async::{
    block_on, dispatch_all, CountdownFuture, EventProcessor, EventSink, InMemoryEventSink,
};
use beelzebub_rust_exercises::{
    aggregate_counts, append_tag, longest_non_empty, parallel_chunk_reduce, parallel_square_sum,
    parse_ledger_line, LedgerEvent, ParseEventError, WorkerError,
};

#[test]
fn test_longest_non_empty_and_append_tag() {
    assert_eq!(longest_non_empty("  alpha ", "beta-two"), Some("beta-two"));
    assert_eq!(longest_non_empty("  ", "   "), None);

    let mut log = String::from("tx-ok");
    append_tag(&mut log, "de");
    append_tag(&mut log, "   ");
    assert_eq!(log, "tx-ok [de]");
}

#[test]
fn test_parse_ledger_line() {
    assert_eq!(
        parse_ledger_line("acct-7:2500"),
        Ok(LedgerEvent {
            account_id: "acct-7".to_string(),
            amount_cents: 2500,
        })
    );
    assert_eq!(
        parse_ledger_line("missing-colon"),
        Err(ParseEventError::InvalidFormat)
    );
    assert_eq!(
        parse_ledger_line(" :100"),
        Err(ParseEventError::EmptyAccount)
    );
    assert_eq!(
        parse_ledger_line("acct-1:-50"),
        Err(ParseEventError::InvalidAmount)
    );
    assert_eq!(
        parse_ledger_line("acct-1:abc"),
        Err(ParseEventError::InvalidAmount)
    );
}

#[test]
fn test_aggregate_counts_zero_copy() {
    let items = ["kafka", "postgres", "kafka", "rust", "kafka"];
    let counts = aggregate_counts(&items);
    assert_eq!(counts.get("kafka"), Some(&3));
    assert_eq!(counts.get("postgres"), Some(&1));
    assert_eq!(counts.get("rust"), Some(&1));
}

#[test]
fn test_parallel_square_sum_and_error_propagation() {
    let nums = [1, 2, 3, 4, 5, 6];
    assert_eq!(parallel_square_sum(&nums, 3), Ok(91));
    assert_eq!(parallel_square_sum(&[], 4), Ok(0));
    assert_eq!(parallel_square_sum(&[7], 0), Ok(49));
    assert_eq!(
        parallel_square_sum(&[i64::MAX], 2),
        Err(WorkerError::Overflow)
    );

    let panicked = parallel_chunk_reduce(&[1, 2, 3, 4], 2, |n| {
        if n == 3 {
            panic!("worker boom");
        }
        Some(n)
    });
    assert!(matches!(panicked, Err(WorkerError::WorkerPanicked(msg)) if msg.contains("worker boom")));
}

#[test]
fn test_traits_and_async_public_surface() {
    let mut proc = EventProcessor::new(InMemoryEventSink::default());
    assert_eq!(proc.publish_batch(&["evt-1", "evt-2"]), Ok(2));
    assert_eq!(proc.into_sink().count(), 2);

    let mut sinks: Vec<Box<dyn EventSink>> = vec![
        Box::new(InMemoryEventSink::default()),
        Box::new(InMemoryEventSink::default()),
    ];
    assert_eq!(dispatch_all(&mut sinks, "order.paid"), Ok(2));
    assert_eq!(sinks[0].count(), 1);
    assert_eq!(sinks[1].count(), 1);

    assert_eq!(block_on(CountdownFuture::new(2)), "ready");
}
