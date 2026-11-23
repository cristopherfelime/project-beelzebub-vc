package exercises

import (
	"context"
	"errors"
	"runtime"
	"sort"
	"strings"
	"testing"
	"time"
)

func TestRunWorkerPoolPreservesOrderAndHandlesErrors(t *testing.T) {
	t.Parallel()

	jobs := []Job{
		{ID: 10, Payload: "kafka"},
		{ID: 20, Payload: "bad"},
		{ID: 30, Payload: "rust"},
		{ID: 40, Payload: "go"},
	}

	sentinel := errors.New("poison pill")
	results, err := RunWorkerPool(context.Background(), 3, jobs, func(_ context.Context, j Job) (string, error) {
		if j.Payload == "bad" {
			return "", sentinel
		}
		return strings.ToUpper(j.Payload), nil
	})
	if err != nil {
		t.Fatalf("unexpected pool error: %v", err)
	}
	if len(results) != len(jobs) {
		t.Fatalf("expected %d results, got %d", len(jobs), len(results))
	}

	if results[0].JobID != 10 || results[0].Output != "KAFKA" || results[0].Err != nil {
		t.Fatalf("unexpected result[0]: %+v", results[0])
	}
	if results[1].JobID != 20 || !errors.Is(results[1].Err, sentinel) {
		t.Fatalf("expected sentinel error at result[1], got %+v", results[1])
	}
	if results[2].JobID != 30 || results[2].Output != "RUST" {
		t.Fatalf("unexpected result[2]: %+v", results[2])
	}
	if results[3].JobID != 40 || results[3].Output != "GO" {
		t.Fatalf("unexpected result[3]: %+v", results[3])
	}
}

func TestRunWorkerPoolCancellationStopsWithoutLeaks(t *testing.T) {
	beforeGoroutines := runtime.NumGoroutine()

	ctx, cancel := context.WithTimeout(context.Background(), 35*time.Millisecond)
	defer cancel()

	jobs := make([]Job, 20)
	for i := range jobs {
		jobs[i] = Job{ID: i, Payload: "slow"}
	}

	_, err := RunWorkerPool(ctx, 4, jobs, func(c context.Context, _ Job) (string, error) {
		select {
		case <-time.After(150 * time.Millisecond):
			return "done", nil
		case <-c.Done():
			return "", c.Err()
		}
	})

	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("expected context.DeadlineExceeded, got %v", err)
	}

	// Give scheduler a brief moment to unwind exited goroutines.
	time.Sleep(25 * time.Millisecond)
	afterGoroutines := runtime.NumGoroutine()
	if afterGoroutines > beforeGoroutines+2 {
		t.Fatalf("potential goroutine leak: before=%d after=%d", beforeGoroutines, afterGoroutines)
	}
}

func TestFanInMultiplexesAndClosesOnCancel(t *testing.T) {
	t.Parallel()

	chA := make(chan int, 2)
	chB := make(chan int, 2)
	chA <- 1
	chA <- 3
	chB <- 2
	chB <- 4
	close(chA)
	close(chB)

	merged := FanIn(context.Background(), chA, chB)
	var got []int
	for v := range merged {
		got = append(got, v)
	}
	sort.Ints(got)

	expected := []int{1, 2, 3, 4}
	if len(got) != len(expected) {
		t.Fatalf("expected %v, got %v", expected, got)
	}
	for i := range expected {
		if got[i] != expected[i] {
			t.Fatalf("expected %v, got %v", expected, got)
		}
	}

	// Verify FanIn closes cleanly when context cancels on open blocking channels.
	ctx, cancel := context.WithCancel(context.Background())
	neverCloses := make(chan int)
	out := FanIn(ctx, neverCloses)
	cancel()

	select {
	case _, ok := <-out:
		if ok {
			t.Fatal("expected closed FanIn channel after cancel")
		}
	case <-time.After(200 * time.Millisecond):
		t.Fatal("FanIn did not close within timeout after context cancellation")
	}
}
