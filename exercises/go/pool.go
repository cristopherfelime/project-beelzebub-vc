package exercises

import (
	"context"
	"sync"
)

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

type indexedResult struct {
	idx int
	res Result
}

// RunWorkerPool executes jobs across a bounded pool of `workers` goroutines,
// respecting `ctx` cancellation cleanly with zero goroutine leaks and preserving input order.
func RunWorkerPool(
	ctx context.Context,
	workers int,
	jobs []Job,
	fn func(context.Context, Job) (string, error),
) ([]Result, error) {
	// STUDY CHALLENGE: clear this body and implement bounded workers + context select + WaitGroup.
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if len(jobs) == 0 {
		return []Result{}, nil
	}
	if workers <= 0 {
		workers = 1
	}
	if workers > len(jobs) {
		workers = len(jobs)
	}

	type indexedJob struct {
		idx int
		job Job
	}

	bufSize := workers * 2
	jobsCh := make(chan indexedJob, bufSize)
	resultsCh := make(chan indexedResult, bufSize)

	var workerWG sync.WaitGroup
	for i := 0; i < workers; i++ {
		workerWG.Add(1)
		go func() {
			defer workerWG.Done()
			for {
				select {
				case <-ctx.Done():
					return
				case item, ok := <-jobsCh:
					if !ok {
						return
					}
					out, err := fn(ctx, item.job)
					res := Result{
						JobID:  item.job.ID,
						Output: out,
						Err:    err,
					}
					select {
					case resultsCh <- indexedResult{idx: item.idx, res: res}:
					case <-ctx.Done():
						return
					}
				}
			}
		}()
	}

	var producerWG sync.WaitGroup
	producerWG.Add(1)
	go func() {
		defer producerWG.Done()
		defer close(jobsCh)
		for idx, job := range jobs {
			select {
			case <-ctx.Done():
				return
			case jobsCh <- indexedJob{idx: idx, job: job}:
			}
		}
	}()

	go func() {
		workerWG.Wait()
		close(resultsCh)
	}()

	ordered := make([]Result, len(jobs))
	completed := make([]bool, len(jobs))
	received := 0
	for item := range resultsCh {
		ordered[item.idx] = item.res
		completed[item.idx] = true
		received++
	}

	producerWG.Wait()

	if err := ctx.Err(); err != nil {
		partial := make([]Result, 0, received)
		for idx, ok := range completed {
			if ok {
				partial = append(partial, ordered[idx])
			}
		}
		return partial, err
	}
	return ordered, nil
}

// FanIn multiplexes multiple input channels onto a single output channel until
// all inputs close or `ctx` is cancelled.
func FanIn[T any](ctx context.Context, channels ...<-chan T) <-chan T {
	// STUDY CHALLENGE: launch one forwarding goroutine per channel guarded by `<-ctx.Done()`.
	out := make(chan T)
	var wg sync.WaitGroup

	forward := func(ch <-chan T) {
		defer wg.Done()
		for {
			select {
			case <-ctx.Done():
				return
			case v, ok := <-ch:
				if !ok {
					return
				}
				select {
				case out <- v:
				case <-ctx.Done():
					return
				}
			}
		}
	}

	wg.Add(len(channels))
	for _, ch := range channels {
		go forward(ch)
	}

	go func() {
		wg.Wait()
		close(out)
	}()

	return out
}
