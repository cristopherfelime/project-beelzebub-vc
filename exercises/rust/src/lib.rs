pub mod traits_and_async;

use std::collections::HashMap;
use std::fmt;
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

/// Typed worker execution error for `parallel_chunk_reduce` and `parallel_square_sum`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum WorkerError {
    Overflow,
    WorkerPanicked(String),
}

impl fmt::Display for WorkerError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            WorkerError::Overflow => write!(f, "arithmetic overflow while reducing worker chunk"),
            WorkerError::WorkerPanicked(msg) => write!(f, "worker thread panicked: {msg}"),
        }
    }
}

impl std::error::Error for WorkerError {}

fn panic_payload_to_string(payload: Box<dyn std::any::Any + Send>) -> String {
    if let Some(msg) = payload.downcast_ref::<&str>() {
        (*msg).to_string()
    } else if let Some(msg) = payload.downcast_ref::<String>() {
        msg.clone()
    } else {
        "unknown panic payload".to_string()
    }
}

/// Exercise 4a: Scoped Zero-Copy Chunk Reduction with Panic & Overflow Propagation.
/// Borrows `&[i64]` directly across `std::thread::scope` without `.to_vec()` heap copies.
pub fn parallel_chunk_reduce<F>(
    inputs: &[i64],
    workers: usize,
    map_fn: F,
) -> Result<i64, WorkerError>
where
    F: Fn(i64) -> Option<i64> + Sync,
{
    if inputs.is_empty() {
        return Ok(0);
    }
    let worker_count = workers.max(1).min(inputs.len());
    let chunk_size = inputs.len().div_ceil(worker_count);
    let map_ref = &map_fn;

    thread::scope(|s| {
        let mut handles = Vec::with_capacity(worker_count);
        for chunk in inputs.chunks(chunk_size) {
            handles.push(s.spawn(move || -> Result<i64, WorkerError> {
                let mut partial: i64 = 0;
                for &val in chunk {
                    let mapped = map_ref(val).ok_or(WorkerError::Overflow)?;
                    partial = partial.checked_add(mapped).ok_or(WorkerError::Overflow)?;
                }
                Ok(partial)
            }));
        }

        let mut total: i64 = 0;
        for handle in handles {
            let chunk_result = handle
                .join()
                .map_err(|payload| WorkerError::WorkerPanicked(panic_payload_to_string(payload)))?;
            total = total
                .checked_add(chunk_result?)
                .ok_or(WorkerError::Overflow)?;
        }
        Ok(total)
    })
}

/// Exercise 4b: Scoped Zero-Copy Parallel Sum of Squares.
pub fn parallel_square_sum(inputs: &[i64], workers: usize) -> Result<i64, WorkerError> {
    // STUDY CHALLENGE: clear this body and implement using `std::thread::scope` (no `.to_vec()`).
    parallel_chunk_reduce(inputs, workers, |n| n.checked_mul(n))
}
