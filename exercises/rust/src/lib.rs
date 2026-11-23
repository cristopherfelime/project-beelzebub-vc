use std::collections::HashMap;
use std::fmt;
use std::sync::mpsc;
use std::thread;

/// Exercise 1a: Borrowing & Explicit Lifetimes.
/// Returns the longer trimmed non-empty slice, or `None` if both are blank.
pub fn longest_non_empty<'a>(left: &'a str, right: &'a str) -> Option<&'a str> {
    // STUDY CHALLENGE: clear this body and implement using borrowed `&'a str` slices.
    let l = left.trim();
    let r = right.trim();
    match (l.is_empty(), r.is_empty()) {
        (true, true) => None,
        (false, true) => Some(l),
        (true, false) => Some(r),
        (false, false) => {
            if l.len() >= r.len() {
                Some(l)
            } else {
                Some(r)
            }
        }
    }
}

/// Exercise 1b: Mutable Borrow In-Place Mutation.
/// Appends `[tag]` in-place without reallocating a brand-new caller buffer.
pub fn append_tag(target: &mut String, tag: &str) {
    // STUDY CHALLENGE: push formatted `[tag]` in-place onto `target`.
    let clean = tag.trim();
    if clean.is_empty() {
        return;
    }
    if !target.is_empty() {
        target.push(' ');
    }
    target.push('[');
    target.push_str(clean);
    target.push(']');
}

/// Exercise 2: Result / Option Typed Error Handling.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ParseEventError {
    InvalidFormat,
    EmptyAccount,
    InvalidAmount,
}

impl fmt::Display for ParseEventError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ParseEventError::InvalidFormat => write!(f, "expected account_id:cents format"),
            ParseEventError::EmptyAccount => write!(f, "account_id cannot be empty"),
            ParseEventError::InvalidAmount => write!(f, "amount must be a valid positive i64"),
        }
    }
}

impl std::error::Error for ParseEventError {}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LedgerEvent {
    pub account_id: String,
    pub amount_cents: i64,
}

/// Parses `"acct-42:1500"` into `LedgerEvent` without panicking on malformed lines.
pub fn parse_ledger_line(line: &str) -> Result<LedgerEvent, ParseEventError> {
    // STUDY CHALLENGE: split on `:`, validate non-empty account, parse positive `i64`.
    let (raw_acct, raw_amt) = line.split_once(':').ok_or(ParseEventError::InvalidFormat)?;
    let acct = raw_acct.trim();
    if acct.is_empty() {
        return Err(ParseEventError::EmptyAccount);
    }
    let amount_cents: i64 = raw_amt
        .trim()
        .parse()
        .map_err(|_| ParseEventError::InvalidAmount)?;
    if amount_cents <= 0 {
        return Err(ParseEventError::InvalidAmount);
    }
    Ok(LedgerEvent {
        account_id: acct.to_string(),
        amount_cents,
    })
}

/// Exercise 3: Zero-Copy `&str` Frequency Aggregation.
/// Counts frequencies without allocating owned `String` keys.
pub fn aggregate_counts<'a>(keys: &'a [&'a str]) -> HashMap<&'a str, usize> {
    // STUDY CHALLENGE: populate `HashMap<&'a str, usize>` using `entry(...).or_insert(0)`.
    let mut counts: HashMap<&'a str, usize> = HashMap::new();
    for &key in keys {
        *counts.entry(key).or_insert(0) += 1;
    }
    counts
}

/// Exercise 4: Thread Pool & `mpsc` Channel Fan-In.
/// Computes sum of squares across `workers` OS threads and aggregates via `mpsc`.
pub fn parallel_square_sum(inputs: &[i64], workers: usize) -> i64 {
    // STUDY CHALLENGE: partition `inputs`, spawn worker threads, collect partial sums via mpsc.
    if inputs.is_empty() {
        return 0;
    }
    let worker_count = workers.max(1).min(inputs.len());
    let chunk_size = inputs.len().div_ceil(worker_count);
    let (tx, rx) = mpsc::channel::<i64>();
    let mut handles = Vec::with_capacity(worker_count);

    for chunk in inputs.chunks(chunk_size) {
        let owned_chunk = chunk.to_vec();
        let tx_worker = tx.clone();
        handles.push(thread::spawn(move || {
            let partial: i64 = owned_chunk.into_iter().map(|n| n * n).sum();
            let _ = tx_worker.send(partial);
        }));
    }
    drop(tx);

    let total: i64 = rx.iter().sum();
    for handle in handles {
        let _ = handle.join();
    }
    total
}

#[cfg(test)]
mod tests {
    use super::*;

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
        assert_eq!(parse_ledger_line("missing-colon"), Err(ParseEventError::InvalidFormat));
        assert_eq!(parse_ledger_line(" :100"), Err(ParseEventError::EmptyAccount));
        assert_eq!(parse_ledger_line("acct-1:-50"), Err(ParseEventError::InvalidAmount));
        assert_eq!(parse_ledger_line("acct-1:abc"), Err(ParseEventError::InvalidAmount));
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
    fn test_parallel_square_sum() {
        let nums = [1, 2, 3, 4, 5, 6];
        assert_eq!(parallel_square_sum(&nums, 3), 91);
        assert_eq!(parallel_square_sum(&[], 4), 0);
        assert_eq!(parallel_square_sum(&[7], 0), 49);
    }
}
