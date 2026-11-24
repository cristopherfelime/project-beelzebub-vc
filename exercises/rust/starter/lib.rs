pub mod traits_and_async;

use std::collections::HashMap;
use std::fmt;

pub fn longest_non_empty<'a>(_left: &'a str, _right: &'a str) -> Option<&'a str> {
    todo!("Exercise 1a: return longer trimmed non-empty slice without owning String")
}

pub fn append_tag(_target: &mut String, _tag: &str) {
    todo!("Exercise 1b: push [tag] onto target in-place")
}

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

pub fn parse_ledger_line(_line: &str) -> Result<LedgerEvent, ParseEventError> {
    todo!("Exercise 2: split on ':', validate account_id and positive i64 amount")
}

pub fn aggregate_counts<'a>(_keys: &'a [&'a str]) -> HashMap<&'a str, usize> {
    todo!("Exercise 3: zero-copy &str frequency map")
}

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

pub fn parallel_chunk_reduce<F>(
    _inputs: &[i64],
    _workers: usize,
    _map_fn: F,
) -> Result<i64, WorkerError>
where
    F: Fn(i64) -> Option<i64> + Sync,
{
    todo!("Exercise 4a: implement zero-copy std::thread::scope reducer propagating overflow & panics")
}

pub fn parallel_square_sum(_inputs: &[i64], _workers: usize) -> Result<i64, WorkerError> {
    todo!("Exercise 4b: implement using parallel_chunk_reduce / std::thread::scope without .to_vec()")
}
