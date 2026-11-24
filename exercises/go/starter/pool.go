package exercises

import "context"

// Job represents one unit of work processed by RunWorkerPool.
type Job struct {
	ID      int
	Payload string
}

// Result captures either the transformed value or processing error for a Job.
type Result struct {
	JobID  int
	Output string
	Err    error
}

// RunWorkerPool executes jobs across a bounded pool of `workers` goroutines,
// using bounded channel backpressure (workers * 2) and joining all goroutines cleanly.
func RunWorkerPool(
	ctx context.Context,
	workers int,
	jobs []Job,
	fn func(context.Context, Job) (string, error),
) ([]Result, error) {
	panic("TODO: implement RunWorkerPool with bounded workers*2 channels and joined producer")
}

// FanIn multiplexes multiple input channels onto a single output channel until
// all inputs close or `ctx` is cancelled.
func FanIn[T any](ctx context.Context, channels ...<-chan T) <-chan T {
	panic("TODO: implement FanIn")
}
