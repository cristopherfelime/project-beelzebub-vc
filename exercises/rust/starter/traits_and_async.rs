use std::future::Future;
use std::pin::Pin;
use std::task::{Context, Poll};

/// Trait demonstrating static generics (`<S: EventSink>`) vs dynamic dispatch (`Box<dyn EventSink>`).
pub trait EventSink {
    fn emit(&mut self, event: &str) -> Result<(), String>;
    fn count(&self) -> usize;
}

#[derive(Debug, Default)]
pub struct InMemoryEventSink {
    pub events: Vec<String>,
}

impl EventSink for InMemoryEventSink {
    fn emit(&mut self, _event: &str) -> Result<(), String> {
        todo!("Exercise 5a: trim event, reject empty string with Err, push into self.events")
    }

    fn count(&self) -> usize {
        todo!("Exercise 5a: return self.events.len()")
    }
}

/// Static dispatch processor avoiding vtable indirection on hot paths.
pub struct EventProcessor<S: EventSink> {
    sink: S,
}

impl<S: EventSink> EventProcessor<S> {
    pub fn new(sink: S) -> Self {
        Self { sink }
    }

    pub fn publish_batch(&mut self, _events: &[&str]) -> Result<usize, String> {
        todo!("Exercise 5b: emit each event through self.sink and return accepted count")
    }

    pub fn into_sink(self) -> S {
        self.sink
    }
}

/// Dynamic dispatch fan-out across heterogeneous `Box<dyn EventSink>` implementations.
pub fn dispatch_all(_sinks: &mut [Box<dyn EventSink>], _event: &str) -> Result<usize, String> {
    todo!("Exercise 5c: emit event to every boxed sink and return sink count")
}

/// Zero-dependency state-machine `Future` illustrating Poll::Pending -> Poll::Ready.
pub struct CountdownFuture {
    remaining_polls: u32,
}

impl CountdownFuture {
    pub fn new(remaining_polls: u32) -> Self {
        Self { remaining_polls }
    }
}

impl Future for CountdownFuture {
    type Output = &'static str;

    fn poll(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<Self::Output> {
        let _ = self.remaining_polls;
        todo!("Exercise 5d: return Poll::Ready(\"ready\") at 0, otherwise decrement, wake, and return Poll::Pending")
    }
}

/// Minimal zero-dependency single-threaded `Future` executor using `Box::pin`.
pub fn block_on<F: Future>(_future: F) -> F::Output {
    todo!("Exercise 5e: pin future, create a no-op Waker/Context, and poll until Poll::Ready")
}
