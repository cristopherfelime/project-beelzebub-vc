package exercises

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"runtime"
	"sort"
	"strings"
	"testing"
	"time"
)

func TestRunWorkerPoolTableDriven(t *testing.T) {
	t.Parallel()

	sentinel := errors.New("poison pill")

	makeJobs := func(n int) []Job {
		out := make([]Job, n)
		for i := range out {
			out[i] = Job{ID: i + 1, Payload: fmt.Sprintf("job-%d", i+1)}
		}
		return out
	}

	tests := []struct {
		name    string
		workers int
		jobs    []Job
		wantLen int
	}{
		{
			name:    "empty jobs slice",
			workers: 3,
			jobs:    nil,
			wantLen: 0,
		},
		{
			name:    "non-positive workers defaults safely to 1",
			workers: 0,
			jobs:    []Job{{ID: 1, Payload: "alpha"}, {ID: 2, Payload: "beta"}},
			wantLen: 2,
		},
		{
			name:    "bounded backpressure with 64 jobs on 2 workers",
			workers: 2,
			jobs:    makeJobs(64),
			wantLen: 64,
		},
		{
			name:    "preserves order with per-job errors",
			workers: 3,
			jobs: []Job{
				{ID: 10, Payload: "kafka"},
				{ID: 20, Payload: "bad"},
				{ID: 30, Payload: "rust"},
				{ID: 40, Payload: "go"},
			},
			wantLen: 4,
		},
	}

	for _, tc := range tests {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			results, err := RunWorkerPool(context.Background(), tc.workers, tc.jobs, func(_ context.Context, j Job) (string, error) {
				if j.Payload == "bad" {
					return "", sentinel
				}
				return strings.ToUpper(j.Payload), nil
			})
			if err != nil {
				t.Fatalf("unexpected pool error: %v", err)
			}
			if len(results) != tc.wantLen {
				t.Fatalf("expected %d results, got %d", tc.wantLen, len(results))
			}
			for i, res := range results {
				if res.JobID != tc.jobs[i].ID {
					t.Fatalf("result[%d] out of order: got JobID=%d want=%d", i, res.JobID, tc.jobs[i].ID)
				}
				if tc.jobs[i].Payload == "bad" {
					if !errors.Is(res.Err, sentinel) {
						t.Fatalf("expected sentinel error at idx %d, got %v", i, res.Err)
					}
				} else if res.Err != nil || res.Output != strings.ToUpper(tc.jobs[i].Payload) {
					t.Fatalf("unexpected result[%d]: %+v", i, res)
				}
			}
		})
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

func TestHTTPServerGracefulShutdown(t *testing.T) {
	t.Parallel()

	var logBuf bytes.Buffer
	logger := slog.New(slog.NewTextHandler(&logBuf, nil))

	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(w, "ok")
	})

	srv := NewHTTPServer(ServerConfig{
		ReadHeaderTimeout: 2 * time.Second,
		Logger:            logger,
	}, mux)
	if srv.ReadHeaderTimeout != 2*time.Second {
		t.Fatalf("expected ReadHeaderTimeout=2s, got %v", srv.ReadHeaderTimeout)
	}

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen failed: %v", err)
	}

	ctx, cancel := context.WithCancel(context.Background())
	errCh := make(chan error, 1)
	go func() {
		errCh <- ServeWithGracefulShutdown(ctx, srv, ln, logger, 2*time.Second)
	}()

	resp, err := http.Get("http://" + ln.Addr().String() + "/healthz")
	if err != nil {
		cancel()
		t.Fatalf("GET /healthz failed: %v", err)
	}
	body, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK || string(body) != "ok" {
		cancel()
		t.Fatalf("unexpected response: status=%d body=%q", resp.StatusCode, string(body))
	}

	cancel()
	if err := <-errCh; err != nil {
		t.Fatalf("expected clean graceful shutdown, got %v", err)
	}
	if !strings.Contains(logBuf.String(), "http_request") {
		t.Fatalf("expected structured slog request output, got %q", logBuf.String())
	}
}

func BenchmarkRunWorkerPool(b *testing.B) {
	jobs := make([]Job, 256)
	for i := range jobs {
		jobs[i] = Job{ID: i, Payload: "payload"}
	}
	ctx := context.Background()

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_, err := RunWorkerPool(ctx, 8, jobs, func(_ context.Context, j Job) (string, error) {
			return j.Payload, nil
		})
		if err != nil {
			b.Fatalf("benchmark pool failed: %v", err)
		}
	}
}
