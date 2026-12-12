use std::future::Future;
use std::pin::Pin;
use std::task::{Context, Poll, RawWaker, RawWakerVTable, Waker};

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
    fn emit(&mut self, event: &str) -> Result<(), String> {
        let cleaned = event.trim();
        if cleaned.is_empty() {
            return Err("event cannot be empty".to_string());
        }
        self.events.push(cleaned.to_string());
        Ok(())
    }

    fn count(&self) -> usize {
        self.events.len()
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

    pub fn publish_batch(&mut self, events: &[&str]) -> Result<usize, String> {
        let mut accepted = 0usize;
        for &ev in events {
            self.sink.emit(ev)?;
            accepted += 1;
        }
        Ok(accepted)
    }

    pub fn into_sink(self) -> S {
        self.sink
    }
}

/// Dynamic dispatch fan-out across heterogeneous `Box<dyn EventSink>` implementations.
pub fn dispatch_all(sinks: &mut [Box<dyn EventSink>], event: &str) -> Result<usize, String> {
    for sink in sinks.iter_mut() {
        sink.emit(event)?;
    }
    Ok(sinks.len())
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

    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        if self.remaining_polls == 0 {
            Poll::Ready("ready")
        } else {
            self.remaining_polls -= 1;
            cx.waker().wake_by_ref();
            Poll::Pending
        }
    }
}

unsafe fn noop_clone(ptr: *const ()) -> RawWaker {
    RawWaker::new(ptr, &NOOP_VTABLE)
}

unsafe fn noop(_ptr: *const ()) {}

static NOOP_VTABLE: RawWakerVTable = RawWakerVTable::new(noop_clone, noop, noop, noop);

/// Minimal zero-dependency single-threaded `Future` executor using `Box::pin`.
pub fn block_on<F: Future>(future: F) -> F::Output {
    let mut pinned = Box::pin(future);
    // SAFETY: NOOP_VTABLE performs no dereferences and lives for `'static`.
    let waker = unsafe { Waker::from_raw(RawWaker::new(std::ptr::null(), &NOOP_VTABLE)) };
    let mut cx = Context::from_waker(&waker);

    loop {
        match pinned.as_mut().poll(&mut cx) {
            Poll::Ready(val) => return val,
            Poll::Pending => std::thread::yield_now(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_static_and_dynamic_trait_dispatch() {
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
    }

    #[test]
    fn test_block_on_countdown_future() {
        let out = block_on(CountdownFuture::new(3));
        assert_eq!(out, "ready");
    }
}
