import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_3: ActDefinition = {
  id: 'act-3',
  number: 3,
  title: 'Go & Rust Systems Engineering for Data & AI Infrastructure',
  subtitle:
    'Bypassing Python GIL & GC tail latency with Go GMP worker pools, Rust ownership/NLL, Tokio & zero-copy Arrow/PyO3',
  accent: '#f59e0b',
  professions: ['systems', 'de', 'mlops'],
  summary:
    'Understand why modern data engines (Polars, DataFusion, Tokenizers) run on Rust while cloud control planes (Kubernetes, Docker, Terraform, Prometheus) run on Go, then master cancellation-safe Go concurrency, Rust borrow checking, and async Tokio + PyO3 GIL release.',
  prerequisites: [
    'Act 0: Engineering Foundations & Linux/CLI',
    'Act 2: Distributed Systems, Streaming & Concurrency Trade-offs',
  ],
  capstoneId: 'cap-03',
  chapters: [
    {
      id: 'ch-3-1',
      actId: 'act-3',
      number: '3.1',
      title: 'Why Go & Rust Power Modern DE, MLOps & AI Infrastructure',
      subtitle:
        'CPython GIL ceilings, PyObject memory bloat, GC stop-the-world tail latency & why engines choose Rust while control planes choose Go',
      estimatedMinutes: 25,
      professions: ['systems', 'de', 'mlops'],
      painFirst: {
        headline: 'Pure-Python Log & Token Pipeline Saturates 1 Core at 100% CPU While 15 Cores Sit Idle',
        scenario:
          'An ingestion service parses 2M JSON/token rows in Python threads expecting 16x speedup. Instead, CPython Global Interpreter Lock serializes execution to ~1.1 cores, each boxed Python dict consumes >240 bytes, and multiprocessing pickling + GC pauses blow up p99 latency.',
        failureCost:
          'Cloud container bills quadruple for single-core throughput, GC pauses trigger Kubernetes readiness probe failures, and high-fanout RPC loops bottleneck inference pipelines.',
      },
      sections: [
        {
          heading: '1. CPython GIL Limits & Per-Object Heap Overhead',
          paragraphs: [
            'CPython uses a Global Interpreter Lock (GIL) so reference counting stays thread-safe without atomic lock contention on every single object increment. While pure C/Rust extensions can release the GIL explicitly and blocking sockets yield it, CPU-bound Python bytecode loops run on ONE OS thread per process.',
            'Memory layout hurts just as badly: a Python `float` is a 24-byte heap-allocated `PyObject` accessed via an 8-byte pointer inside a `list`. Processing 10M floats incurs millions of pointer-chasing cache misses and heap allocations, whereas contiguous native arrays in Rust/C/Arrow pack 8 bytes per `f64` sequentially inside L1/L2 CPU cache lines and execute SIMD vector lanes.',
          ],
          bullets: [
            'Python `multiprocessing` escapes the GIL only by spawning separate OS processes and serializing/copying data over pipes or shared memory.',
            'Python excels as the ergonomic orchestration and modeling control layer—not the inner tight row-parsing or SIMD kernel loop.',
          ],
          takeaway:
            'Keep Python at the orchestration and API boundary; push CPU-heavy parsing, tokenization, and columnar transforms into native contiguous memory.',
        },
        {
          heading: '2. Why Data/AI Kernels Pick Rust (Polars, DataFusion, Pydantic-core, Tokenizers)',
          paragraphs: [
            'Modern data and AI tooling—Polars, Apache Arrow DataFusion, `pydantic-core`, HuggingFace `tokenizers`, `safetensors`, and `ruff`—increasingly standardizes on Rust.',
            'Rust compiles to native machine code via LLVM with zero garbage collector (no Stop-The-World tail-latency pauses), deterministic RAII `Drop` resource cleanup, fearless data-race-free multithreading enforced at compile time (`Send`/`Sync`), and seamless FFI integration into Python via PyO3 and the Apache Arrow C Data Interface.',
          ],
          bullets: [
            'Zero-cost abstractions: iterator chains compile down to tight loops comparable to hand-written C without runtime reflection overhead.',
            'Deterministic memory release means predictable p999 latency under multi-GB streaming buffers.',
          ],
          takeaway:
            'Rust owns the hot data plane where zero GC pauses, cache-friendly SIMD buffers, and compile-time thread safety decide p99 latency.',
        },
        {
          heading: '3. Why Cloud Control Planes Pick Go (Kubernetes, Docker, Prometheus, Terraform)',
          paragraphs: [
            'By contrast, Kubernetes, Docker/containerd, Prometheus, Terraform, etcd, and Jaeger run on Go. Infrastructure control planes spend their time orchestrating thousands of concurrent network RPCs, watch loops, health probes, and CLI tooling rather than crunching SIMD matrix kernels.',
            'Go trades manual lifetime annotations for fast compilation (~seconds), a single static binary with zero runtime dependencies, cheap CSP-style goroutines + channels managed by an M:N scheduler, explicit `(val, err)` control flow, and a low-latency tri-color concurrent garbage collector targeting sub-millisecond pauses.',
          ],
          bullets: [
            'Choose Go for networked microservices, ingestion proxies, K8s operators, and CLI infrastructure tools.',
            'Choose Rust for columnar engines, tokenizers, storage engines, high-frequency FFI extensions, and strict zero-GC latency SLAs.',
          ],
          takeaway:
            'Go and Rust are complementary engineering tools: Go dominates concurrent cloud control planes; Rust dominates zero-GC data kernels and Python native extensions.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-3-1-polyglot-stack',
          title: 'Modern Polyglot AI & Data Stack: Go Control Plane + Python API + Rust Data Plane',
          subtitle:
            'See how Kubernetes/Go proxies, Python APIs, Arrow FFI, and Rust SIMD engines divide responsibility cleanly',
          nodes: [
            {
              id: 'go-cp',
              label: 'Go Control Plane',
              sublabel: 'K8s / Envoy / Ingest Proxy',
              lane: 0,
              badge: 'NETWORK & RPC',
              accent: 'blue',
              detail:
                'Handles thousands of concurrent HTTP/gRPC streams with goroutines, context cancellation, and single-binary deployment.',
            },
            {
              id: 'py-api',
              label: 'Python API / ML Shell',
              sublabel: 'FastAPI + Orchestration',
              lane: 1,
              badge: 'CPYTHON GIL',
              accent: 'yellow',
              detail:
                'Ergonomic ML/DE glue layer; avoids pure-Python row loops by delegating heavy buffers to native Rust extensions.',
            },
            {
              id: 'arrow-ffi',
              label: 'Arrow C Data Interface',
              sublabel: 'Zero-Copy Pointer Share',
              lane: 1,
              badge: 'FFI BOUNDARY',
              accent: 'purple',
              detail:
                'Transfers columnar buffer descriptors across Python <-> Rust memory with zero serialization or element copying.',
            },
            {
              id: 'rust-kernel',
              label: 'Rust SIMD Engine',
              sublabel: 'Polars / Tokenizers / Core',
              lane: 1,
              badge: 'ZERO GC + GIL FREE',
              accent: 'orange',
              detail:
                'Releases Python GIL (`py.allow_threads`), executes parallel Rayon/LLVM SIMD kernels, and drops buffers deterministically.',
            },
            {
              id: 'storage',
              label: 'Parquet / Arrow IPC',
              sublabel: 'Contiguous Columnar I/O',
              lane: 2,
              badge: 'SHARED FORMAT',
              accent: 'green',
              detail:
                'Unified on-disk and in-memory columnar standard shared across Spark, DuckDB, Polars, BigQuery, and Rust/Go workers.',
            },
          ],
          edges: [
            { from: 'go-cp', to: 'py-api', label: 'Balanced gRPC / HTTP', animated: true },
            { from: 'py-api', to: 'arrow-ffi', label: 'Pass Arrow descriptor', animated: true },
            { from: 'arrow-ffi', to: 'rust-kernel', label: 'Detach GIL -> SIMD', animated: true },
            { from: 'rust-kernel', to: 'storage', label: 'Write Parquet/IPC', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Go Control Plane Terminates High-Concurrency Traffic',
              activeNodeIds: ['go-cp', 'py-api'],
              activeEdgeIndices: [0],
              caption:
                'Go proxies/operators manage timeouts, rate limits, and routing across thousands of lightweight goroutines.',
            },
            {
              title: 'Step 2: Python Hands Off Columnar Pointer via Arrow C FFI',
              activeNodeIds: ['py-api', 'arrow-ffi'],
              activeEdgeIndices: [1],
              caption:
                'Instead of pickling or iterating PyObjects, Python shares raw contiguous memory descriptors zero-copy.',
            },
            {
              title: 'Step 3: Rust Releases GIL & Runs Multi-Core SIMD Work',
              activeNodeIds: ['arrow-ffi', 'rust-kernel'],
              activeEdgeIndices: [2],
              caption:
                'Rust runs unlocked across all 16 CPU cores without GC stalls while Python remains free for other async tasks.',
            },
            {
              title: 'Step 4: Shared Columnar Storage Completes End-to-End Flow',
              activeNodeIds: ['rust-kernel', 'storage'],
              activeEdgeIndices: [3],
              caption:
                'Deterministic Drop frees scratch buffers instantly as Parquet/Arrow outputs flush to storage.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Python Boxed Loop Under GIL vs Vectorized Rust / Polars Native Path',
          language: 'python',
          badLabel: 'Pure Python row-by-row loop hits GIL + PyObject boxing',
          badCode: `def sum_valid_cents(rows: list[dict]) -> int:
    total = 0
    for row in rows:  # 10M PyObject dict lookups on 1 GIL thread
        if row["status"] == "PAID":
            total += int(row["amount_cents"])
    return total`,
          goodLabel: 'Zero-copy Rust-backed Polars expression executing SIMD outside GIL',
          goodCode: `import polars as pl

def sum_valid_cents(df: pl.LazyFrame) -> int:
    # Runs multi-threaded Rust SIMD over contiguous Arrow buffers (GIL released):
    out = (
        df.filter(pl.col("status") == "PAID")
        .select(pl.col("amount_cents").sum())
        .collect()
    )
    return int(out.item())`,
          explanation:
            'Polars plans lazily and delegates execution to compiled Rust SIMD kernels over Arrow arrays with the GIL released—delivering 10x-50x speedup and far lower RAM than boxed Python dicts.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Memory Footprint & Tail Latency: CPython vs Go vs Rust',
          summary: 'Why language runtime memory models dictate systems architecture boundaries.',
          formula: '10M int64 values:\n  Python list[int] ~= 360+ MB (8B ptrs + 28B PyLong objects)\n  Go []int64       ~= 80 MB (contiguous, 0 GC pointer scan on scalar slice)\n  Rust Vec<i64>    ~= 80 MB (contiguous, deterministic Drop, 0 GC)',
          deepDive: [
            'Go GC skips scanning slices of non-pointer scalars (`[]int64`, `[]byte`), making buffer-heavy Go code fast when pointers are avoided.',
            'Rust guarantees zero runtime GC scanning even on complex nested structs (`Vec<Record>`), freeing memory deterministically at scope exit.',
            'CFFI/PyO3 calls only pay off when batch work amortizes the microsecond FFI boundary crossing—never call Rust per single scalar row inside a Python `for` loop.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-3-1-1',
          question: 'Why does spawning 16 Python `threading.Thread` workers fail to speed up CPU-bound JSON/numeric parsing?',
          options: [
            {
              id: 'a',
              label: 'The CPython GIL allows only one thread to execute Python bytecode at a time.',
              explanation:
                'Correct! CPython threads interleave on one core for CPU-bound Python bytecode unless a native C/Rust extension explicitly releases the GIL.',
            },
            {
              id: 'b',
              label: 'Linux limits Python processes to 1 thread.',
              explanation: 'Incorrect: Linux spawns real pthreads; the GIL inside CPython serializes bytecode execution.',
            },
            {
              id: 'c',
              label: 'JSON strings cannot cross CPU caches.',
              explanation: 'Incorrect: CPU caches share memory natively; the GIL is the bottleneck.',
            },
            {
              id: 'd',
              label: 'Python threads do not share process memory.',
              explanation: 'Incorrect: threads share address space, which is why the GIL protects reference counts.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-1-2',
          question: 'What primary runtime advantage makes Rust preferred over Go for embedded Python extensions like `pydantic-core` and Polars?',
          options: [
            {
              id: 'a',
              label: 'Zero garbage collector pauses, deterministic RAII cleanup, and frictionless PyO3 / Arrow C FFI without embedding a secondary GC runtime.',
              explanation:
                'Correct! Embedding a Go GC runtime inside a Python/C process creates complex FFI pinning and GC overhead, whereas Rust drops deterministically with C-like ABI.',
            },
            {
              id: 'b',
              label: 'Rust compiles strictly faster than Go.',
              explanation: 'Incorrect: Go typically compiles significantly faster than Rust.',
            },
            {
              id: 'c',
              label: 'Go lacks support for arrays or structs.',
              explanation: 'Incorrect: Go has contiguous arrays, slices, and structs.',
            },
            {
              id: 'd',
              label: 'Rust runs inside the JVM.',
              explanation: 'Incorrect: Rust compiles directly to native machine code via LLVM.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-1-3',
          question: 'Which class of infrastructure problems best plays to Go strengths?',
          options: [
            {
              id: 'a',
              label: 'Kubernetes controllers, network proxies, telemetry collectors, and static cloud CLI binaries.',
              explanation:
                'Correct! Fast builds, single static binaries, lightweight goroutines, and context cancellation make Go ideal for cloud control planes.',
            },
            {
              id: 'b',
              label: 'In-process zero-copy CPython DataFrame UDF kernels.',
              explanation: 'Incorrect: Rust/PyO3 + Arrow excels for in-process CPython extensions.',
            },
            {
              id: 'c',
              label: 'Hard real-time microsecond audio DSP interrupts forbidding any GC.',
              explanation: 'Incorrect: hard real-time zero-GC workloads favor Rust/C++.',
            },
            {
              id: 'd',
              label: 'Writing dynamic SQL queries without static typing.',
              explanation: 'Incorrect: Go is statically typed.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-go-10', 'fc-rust-10'],
      relatedDrillIds: ['go-unbuffered-deadlock', 'rust-use-after-move-loop'],
      relatedExercisePath: 'exercises/rust',
      relatedLabTrack: 'rust-go',
    },
    {
      id: 'ch-3-2',
      actId: 'act-3',
      number: '3.2',
      title: 'Go Cloud-Native Engineering — Interfaces, Explicit Errors & Context Cancellation',
      subtitle:
        'Implicit structural interfaces, %w error chains with errors.Is/As, typed-nil interface traps, table-driven tests & graceful shutdown',
      estimatedMinutes: 30,
      professions: ['systems', 'de'],
      painFirst: {
        headline: 'API Server Ignores SIGTERM Drops 1,200 In-Flight Writes & `if err != nil` Trips on a Nil Pointer',
        scenario:
          'A Go ingestion microservice crashes during Kubernetes rolling deploys because `http.Server` exits abruptly without calling `Shutdown(ctx)`. Meanwhile a helper returns a typed `var customErr *DbError = nil` as `error`—making `if err != nil` evaluate TRUE and masking a real `%v`-broken error check.',
        failureCost:
          'Rolling K8s deploys trigger 502 errors and partial database writes, error telemetry loses root causes, and unexpected non-nil typed interfaces trigger production panics.',
      },
      sections: [
        {
          heading: '1. Implicit Structural Interfaces & Accepting Interfaces / Returning Structs',
          paragraphs: [
            'Go interfaces are satisfied implicitly without `implements` keywords. Any struct implementing the exact method signatures automatically satisfies the interface.',
            'Define small 1-3 method interfaces on the **consumer** side ("Accept interfaces, return structs"). That keeps concrete adapters decoupled from external packages and makes offline unit testing trivial using tiny mock structs without reflection frameworks.',
          ],
          bullets: [
            'Example consumer contract: `type EventSink interface { WriteBatch(ctx context.Context, rows []Event) error }`.',
            'Avoid bloated 15-method "Java-style" interfaces defined up front in producer packages.',
          ],
          takeaway:
            'Keep Go interfaces small and consumer-owned so production Postgres/PubSub adapters swap cleanly for fast in-memory fakes in tests.',
        },
        {
          heading: '2. Explicit Error Chains (`%w`), `errors.Is` / `errors.As` & Typed-Nil Trap',
          paragraphs: [
            'Go treats errors as ordinary values rather than thrown exceptions. Wrap errors with `fmt.Errorf("flush batch %d: %w", id, err)` using `%w` (NOT `%v`, which flattens to plain text and breaks unwrapping!). Callers inspect sentinel values via `errors.Is(err, ErrRateLimited)` and extract structured errors via `errors.As(err, &pgErr)`.',
            'Watch out for two classic traps: (1) Returning a typed `nil` pointer (`var e *MyErr = nil; return e`) into an `error` interface creates a `(type=*MyErr, val=nil)` fat pointer—so `err != nil` evaluates TRUE! Always `return nil` explicitly. (2) Calling `append()` on a sub-slice with spare capacity mutates the parent slice backing array unless capped with full slice syntax `a[0:2:2]`.',
          ],
          bullets: [
            'Deferred cleanup (`defer f.Close()`) evaluates arguments immediately and executes LIFO when the enclosing function returns—extract loop-body I/O into helper functions so `defer` does not hoard open file descriptors across 10,000 iterations.',
            'Write table-driven tests using `[]struct{ name string; ... }` + `t.Run(tc.name, ...)` so edge cases scale cleanly.',
          ],
          takeaway:
            'Wrap errors with `%w`, match with `errors.Is`/`errors.As`, always return untyped `nil` on success, and cap sub-slices with `s[lo:hi:hi]`.',
        },
        {
          heading: '3. Propagating `context.Context` & Graceful `net/http` Shutdown',
          paragraphs: [
            'Every I/O boundary in Go accepts `ctx context.Context` as its first parameter (`func(ctx context.Context, ...)`). Derive request deadlines via `ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second); defer cancel()` so canceled client HTTP requests immediately tear down downstream SQL queries and RPCs.',
            'On process exit (`signal.NotifyContext(context.Background(), syscall.SIGTERM, os.Interrupt)`), call `srv.Shutdown(shutdownCtx)` with a bounded timeout instead of `os.Exit(1)` so active requests finish draining before the Kubernetes pod terminates.',
          ],
          bullets: [
            'Always `defer cancel()` right after `context.WithTimeout` / `WithCancel` to release internal timer goroutines immediately.',
            'Never store `context.Context` inside long-lived structs; pass it explicitly down call stacks.',
          ],
          takeaway:
            'Propagate `ctx` into every DB/HTTP/channel call and wrap `net/http` with `signal.NotifyContext` + `srv.Shutdown(ctx)` for zero-drop K8s rolling deploys.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-3-2-go-ctx-errors',
          title: 'Go Context Cancellation, Consumer Interface & %w Error Wrapping Flow',
          subtitle:
            'Trace how SIGTERM/HTTP deadlines cancel downstream adapters cleanly while %w errors preserve sentinel matching',
          nodes: [
            {
              id: 'http-req',
              label: 'HTTP Server + Signal',
              sublabel: 'WithTimeout + SIGTERM',
              lane: 1,
              badge: 'CTX ROOT',
              accent: 'blue',
              detail:
                'Derives bounded request context and listens for OS termination signals to invoke srv.Shutdown(shutdownCtx).',
            },
            {
              id: 'iface',
              label: 'Consumer Interface',
              sublabel: 'type Sink interface',
              lane: 1,
              badge: 'STRUCTURAL',
              accent: 'purple',
              detail:
                'Small consumer-defined contract decoupling handler logic from concrete Postgres or mock implementations.',
            },
            {
              id: 'adapter',
              label: 'Postgres / HTTP Adapter',
              sublabel: 'Honors <-ctx.Done()',
              lane: 0,
              badge: 'CONCRETE IMPL',
              accent: 'orange',
              detail:
                'Executes bounded I/O and aborts cleanly if parent context cancels; returns untyped `nil` on success.',
            },
            {
              id: 'err-wrap',
              label: '%w Error Wrapper',
              sublabel: 'errors.Is / errors.As',
              lane: 2,
              badge: 'UNWRAP CHAIN',
              accent: 'red',
              detail:
                'Wraps root error with context using fmt.Errorf("...: %w", err) so handlers still match context.DeadlineExceeded or ErrConflict.',
            },
            {
              id: 'shutdown',
              label: 'Graceful Drain',
              sublabel: 'srv.Shutdown(ctx)',
              lane: 1,
              badge: 'ZERO DROP',
              accent: 'green',
              detail:
                'Stops accepting new sockets while letting active in-flight handlers finish cleanly inside terminationGracePeriodSeconds.',
            },
          ],
          edges: [
            { from: 'http-req', to: 'iface', label: 'Pass ctx + payload', animated: true },
            { from: 'iface', to: 'adapter', label: 'Dispatch impl', animated: true },
            { from: 'adapter', to: 'err-wrap', label: 'Fail -> wrap %w', dashed: true },
            { from: 'adapter', to: 'shutdown', label: 'Finish in-flight', animated: true },
            { from: 'http-req', to: 'shutdown', label: 'SIGTERM -> drain', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Request Context Enters Consumer Interface',
              activeNodeIds: ['http-req', 'iface'],
              activeEdgeIndices: [0],
              caption:
                'HTTP handler creates `WithTimeout` ctx (defer cancel()) and calls a small consumer-owned interface.',
            },
            {
              title: 'Step 2: Adapter Executes Context-Aware Work',
              activeNodeIds: ['iface', 'adapter'],
              activeEdgeIndices: [1],
              caption:
                'Concrete storage adapter watches `<-ctx.Done()` so dropped client connections stop DB work immediately.',
            },
            {
              title: 'Step 3: Failures Preserve Unwrap Chain via %w',
              activeNodeIds: ['adapter', 'err-wrap'],
              activeEdgeIndices: [2],
              caption:
                'Calling layers add context using `%w`, allowing top-level middleware to distinguish timeouts (`errors.Is`) from bad input.',
            },
            {
              title: 'Step 4: Rolling Deploy Triggers Graceful srv.Shutdown',
              activeNodeIds: ['http-req', 'adapter', 'shutdown'],
              activeEdgeIndices: [3, 4],
              caption:
                'On SIGTERM, server closes listeners and waits up to drain deadline for active requests before exiting.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Typed-Nil Error Trap & `%v` Loss vs Clean `%w` + Graceful HTTP Shutdown',
          language: 'go',
          badLabel: 'Typed-nil bug + %v breaks errors.Is + abrupt Exit drops HTTP writes',
          badCode: `func writeRow(ctx context.Context, id string) error {
    var dbErr *DbError = nil
    if id == "" {
        return fmt.Errorf("bad id: %v", ErrInvalid) // %v breaks errors.Is!
    }
    return dbErr // BUG: non-nil interface wrapping (*DbError)(nil)!
}

// In main():
log.Fatal(srv.ListenAndServe()) // Ignores SIGTERM graceful drain!`,
          goodLabel: 'Explicit nil return, %w wrapping & signal.NotifyContext shutdown',
          goodCode: `func writeRow(ctx context.Context, id string) error {
    if id == "" {
        return fmt.Errorf("validate row: %w", ErrInvalid) // Preserves unwrap chain
    }
    if err := ctx.Err(); err != nil {
        return fmt.Errorf("writeRow aborted: %w", err)
    }
    return nil // Untyped nil -> err == nil is guaranteed true
}

func serve(ctx context.Context, srv *http.Server) error {
    errCh := make(chan error, 1)
    go func() { errCh <- srv.ListenAndServe() }()
    select {
    case <-ctx.Done():
        shutCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
        defer cancel()
        return srv.Shutdown(shutCtx)
    case err := <-errCh:
        return err
    }
}`,
          explanation:
            'Returning explicit `nil`, wrapping with `%w`, and selecting on `<-ctx.Done()` to call `srv.Shutdown` prevents typed-nil panics, preserves typed error matching, and drains live traffic gracefully.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Go Interface Fat Pointers & Slice Backing Arrays',
          summary: 'Understanding Go 2-word interface headers `(itab, data)` and 3-word slice headers `(ptr, len, cap)`.',
          formula: 'interface error = (type_ptr, value_ptr) -> nil iff BOTH are nil\nslice []T       = (data_ptr, len, cap)   -> sub := s[0:2:2] caps cap=2!',
          deepDive: [
            'Assigning a nil `*MyError` pointer to `error` sets `type_ptr = *MyError` and `value_ptr = nil`, so `err != nil` evaluates true.',
            'Sub-slicing `b := a[0:2]` leaves `cap(b) == cap(a)`; calling `append(b, x)` silently overwrites `a[2]` unless you write `a[0:2:2]`.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-3-2-1',
          question: 'Why does returning `var myErr *StorageErr = nil; return myErr` from a `func() error` evaluate `err != nil` as true?',
          options: [
            {
              id: 'a',
              label: 'A Go interface is nil ONLY when both its dynamic type AND dynamic value are nil; here the dynamic type is `*StorageErr`.',
              explanation:
                'Correct! The `(type, value)` interface pair holds `(*StorageErr, nil)`, which is not a nil interface.',
            },
            {
              id: 'b',
              label: 'Go pointers default to address 0x1 when nil.',
              explanation: 'Incorrect: nil pointers are zero; the non-nil type descriptor causes the trap.',
            },
            {
              id: 'c',
              label: 'Pointers cannot implement interfaces.',
              explanation: 'Incorrect: pointer receivers routinely implement `error`.',
            },
            {
              id: 'd',
              label: 'Go garbage collector allocates a new error automatically.',
              explanation: 'Incorrect: no allocation of StorageErr occurred.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-2-2',
          question: 'What happens if you wrap an error with `fmt.Errorf("save: %v", ErrTimeout)` instead of `%w`?',
          options: [
            {
              id: 'a',
              label: '`errors.Is(err, ErrTimeout)` returns false because `%v` converts the error to text without implementing `Unwrap()`.',
              explanation:
                'Correct! Only `%w` attaches the inner error to the unwrap chain inspected by `errors.Is` and `errors.As`.',
            },
            {
              id: 'b',
              label: 'It triggers a compile error in Go 1.22+.',
              explanation: 'Incorrect: `%v` compiles silently, which makes the bug subtle.',
            },
            {
              id: 'c',
              label: 'It automatically panics at runtime.',
              explanation: 'Incorrect: `%v` simply formats a string.',
            },
            {
              id: 'd',
              label: 'It exposes secrets over HTTP headers.',
              explanation: 'Incorrect: it breaks structured error unwrapping.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-2-3',
          question: 'What happens if you run `defer file.Close()` inside a `for` loop opening 5,000 files in one function?',
          options: [
            {
              id: 'a',
              label: 'Files stay open until the enclosing function returns, risking `too many open files` (EMFILE) errors.',
              explanation:
                'Correct! `defer` runs at function return, not block exit. Extract loop body work into a helper function.',
            },
            {
              id: 'b',
              label: 'Files close at the end of every loop iteration.',
              explanation: 'Incorrect: `defer` is function-scoped, not block-scoped.',
            },
            {
              id: 'c',
              label: 'Go closes files immediately before `defer` runs.',
              explanation: 'Incorrect: only arguments to the deferred call evaluate immediately.',
            },
            {
              id: 'd',
              label: 'The compiler rejects `defer` inside loops.',
              explanation: 'Incorrect: Go permits `defer` inside loops.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-go-04', 'fc-go-05', 'fc-go-06', 'fc-go-09'],
      relatedDrillIds: ['go-missing-ctx-done-leak'],
      relatedExercisePath: 'exercises/go',
      relatedLabTrack: 'rust-go',
    },
    {
      id: 'ch-3-3',
      actId: 'act-3',
      number: '3.3',
      title: 'Go Concurrency — GMP Scheduler, Buffered Channels, Worker Pools & `-race`',
      subtitle:
        'Work-stealing M:N scheduling, unbuffered deadlocks, ctx.Done leak prevention, errgroup fan-out & race detection',
      estimatedMinutes: 35,
      professions: ['systems', 'de'],
      painFirst: {
        headline: 'All Goroutines Are Asleep Deadlock at Startup — Followed by 14,000 Leaked Workers in Prod',
        scenario:
          'A team writes `jobs := make(chan Task); jobs <- t; go worker(jobs)`, panicking immediately in dev. After fixing ordering, they omit `<-ctx.Done()` inside a fan-out `select`—so every client timeout parks abandoned goroutines in memory forever until OOM, while an unprotected map write corrupts results intermittently.',
        failureCost:
          'Unbounded goroutines exhaust pod RSS over hours, unsynchronized shared maps crash with fatal concurrent map write panics, and unbuffered channel ordering bugs halt batch tools.',
      },
      sections: [
        {
          heading: '1. The GMP Scheduler: Why Goroutines Cost ~2 KB Instead of 1-8 MB OS Threads',
          paragraphs: [
            'Go multiplexes M:N lightweight user-space **G**oroutines onto **M** OS threads managed by **P** logical processors (default `P = runtime.GOMAXPROCS(0)`, matching CPU cores or Linux container cgroup quota).',
            'Each `G` starts with a dynamically growable ~2 KB stack. Whenever a `G` blocks on network I/O (`netpoller`) or a channel, the Go runtime parks only that `G` in user space and schedules another `G` from `P`s local run queue (or steals work from peer `P`s) without an expensive OS thread context switch. Blocking cgo/syscalls temporarily park `M` and hand `P` to another OS thread so CPU cores remain utilized.',
          ],
          bullets: [
            'Cheap goroutines do NOT mean spawn 500,000 unconstrained goroutines at once—unbounded spawning exhausts memory and downstream connection pools.',
            'Always bound concurrency with a fixed worker pool or `errgroup.SetLimit(N)`.',
          ],
          takeaway:
            'Go GMP lets thousands of I/O tasks share `GOMAXPROCS` cores cleanly, provided you bound active pool concurrency.',
        },
        {
          heading: '2. Channel Semantics, Producer-Only Close & Preventing Deadlocks/Leaks',
          paragraphs: [
            'An unbuffered channel (`make(chan T)`) performs a **synchronous rendezvous**: sender and receiver block until both meet simultaneously. Sending onto an unbuffered channel before starting a receiver goroutine immediately triggers `fatal error: all goroutines are asleep - deadlock!`. Buffered channels (`make(chan T, N)`) decouple bursty producers up to `N` slots, applying natural backpressure once full.',
            'Follow three strict channel laws: (1) **Only senders close channels**, never receivers (sending on a closed channel PANICS; reading from a closed channel returns zero-value with `ok=false`); (2) Wrap **every** blocking channel send/receive inside `select { case ch <- val: case <-ctx.Done(): return ctx.Err() }` so canceled contexts never leave goroutines parked forever; (3) Call `wg.Add(1)` BEFORE `go func()`, never inside the spawned goroutine.',
          ],
          bullets: [
            'To close a shared fan-in `results` channel safely with multiple workers, wait on `wg.Wait()` in a coordinator goroutine and close `results` once after all workers exit.',
            'Prefer `errgroup.WithContext(ctx)` when any worker error should cancel sibling workers automatically via the derived `gctx`.',
          ],
          takeaway:
            'Only producers close channels, `wg.Add` precedes `go func()`, and every blocking channel op pairs with `<-ctx.Done()` in `select`.',
        },
        {
          heading: '3. Bounded Worker Pools, `errgroup` & Mandatory `go test -race ./...`',
          paragraphs: [
            'Passing values over channels transfers logical ownership safely, yet sending a `*Record` pointer or letting multiple workers mutate a shared Go `map` still triggers unsynchronized data races (`fatal error: concurrent map read and map write`).',
            'Always run your test suite with Go dynamic race detector (`go test -race ./...`) in CI and pre-commit. `-race` instruments memory accesses with happens-before vector clocks to catch subtle concurrent reads/writes that pass 99 normal test runs and explode randomly in production.',
          ],
          bullets: [
            'Use `sync.Mutex` / `sync/atomic` (or shard output by worker index into `results[idx]`) whenever shared state exists.',
            'Pair `runtime.NumGoroutine()` assertions in cancellation unit tests to prove zero goroutine leaks after `cancel()`.',
          ],
          takeaway:
            'Build bounded fan-out/fan-in pools with `errgroup`/`WaitGroup` + `<-ctx.Done()` and gate every commit on `go test -race ./...`.',
        },
      ],
      visuals: [
        {
          kind: 'embedded-sim',
          id: 'vis-3-3-go-sim',
          simId: 'go-concurrency',
          title: 'Interactive Go Goroutine, Channel & Context Cancellation Simulator',
          subtitle:
            'Trigger unbuffered deadlocks, goroutine leaks, closed-channel panics, and bounded worker-pool fixes',
          targetTrack: 'rust-go',
        },
        {
          kind: 'animated-flow',
          id: 'vis-3-3-gmp-worker-pool',
          title: 'Go Bounded Worker Pool, errgroup Cancellation & Fan-In Closing Flow',
          subtitle:
            'Trace jobs -> fixed N GMP workers -> results close after WaitGroup barrier with ctx.Done escape',
          nodes: [
            {
              id: 'producer',
              label: 'Producer + gctx',
              sublabel: 'errgroup.WithContext',
              lane: 1,
              badge: 'ONLY CLOSER',
              accent: 'blue',
              detail:
                'Feeds jobs into bounded channel with select { case jobs <- j: case <-gctx.Done(): }; solely responsible for close(jobs).',
            },
            {
              id: 'jobs-ch',
              label: 'Buffered jobs Chan',
              sublabel: 'make(chan Job, N*2)',
              lane: 1,
              badge: 'BACKPRESSURE',
              accent: 'purple',
              detail:
                'Bounded capacity prevents producer from buffering millions of pending jobs in RAM when workers saturate.',
            },
            {
              id: 'workers',
              label: 'N GMP Workers',
              sublabel: 'wg.Add(N) before go',
              lane: 1,
              badge: 'BOUNDED POOL',
              accent: 'orange',
              detail:
                'Fixed N goroutines scheduled across P logical CPUs. First error cancels gctx so peers abort early.',
            },
            {
              id: 'cancel',
              label: '<-gctx.Done() Escape',
              sublabel: 'Zero Goroutine Leaks',
              lane: 2,
              badge: 'LEAK GUARD',
              accent: 'red',
              detail:
                'Every blocking send/receive selects on <-gctx.Done() so canceled workers exit cleanly instead of parking forever.',
            },
            {
              id: 'fanin',
              label: 'Fan-In Close & -race',
              sublabel: 'wg.Wait() -> close(out)',
              lane: 0,
              badge: 'RACE CLEAN',
              accent: 'green',
              detail:
                'Coordinator waits for all workers via wg.Wait() before closing results channel; verified with `go test -race ./...`.',
            },
          ],
          edges: [
            { from: 'producer', to: 'jobs-ch', label: 'Send + close(jobs)', animated: true },
            { from: 'jobs-ch', to: 'workers', label: 'Range / consume', animated: true },
            { from: 'workers', to: 'fanin', label: 'Send result -> wg.Done', animated: true },
            { from: 'workers', to: 'cancel', label: 'Error / Timeout exit', dashed: true },
            { from: 'producer', to: 'cancel', label: 'Stop feeding on cancel', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Coordinator Spawns N Workers Before Feeding Jobs',
              activeNodeIds: ['producer', 'jobs-ch', 'workers'],
              activeEdgeIndices: [0, 1],
              caption:
                'Workers start reading `jobs` before producer writes, eliminating unbuffered startup deadlocks; bounded buffer caps memory.',
            },
            {
              title: 'Step 2: Workers Process on GMP Threads & Fan In Safely',
              activeNodeIds: ['workers', 'fanin'],
              activeEdgeIndices: [2],
              caption:
                'Each worker writes isolated results or synchronizes properly; `go test -race` verifies zero concurrent map/slice races.',
            },
            {
              title: 'Step 3: Cancellation Unblocks Senders via <-gctx.Done()',
              activeNodeIds: ['producer', 'workers', 'cancel'],
              activeEdgeIndices: [3, 4],
              caption:
                'On client cancel or first worker error, `gctx.Done()` closes so blocked producers/workers unwind without leaking goroutines.',
            },
            {
              title: 'Step 4: Only Coordinator Closes Results After wg.Wait()',
              activeNodeIds: ['workers', 'fanin'],
              activeEdgeIndices: [2],
              caption:
                'Workers finish (`defer wg.Done()`), `wg.Wait()` unblocks, and a single owner closes `results` cleanly.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Unbuffered Deadlock + Leaked Senders vs Bounded Worker Pool With `errgroup`',
          language: 'go',
          badLabel: 'Deadlocks on main goroutine / leaks workers on ctx.Done / map race',
          badCode: `func processAll(ctx context.Context, items []string) map[string]int {
    ch := make(chan string) // Unbuffered!
    out := map[string]int{} // Unsynchronized map race!
    for _, it := range items {
        ch <- it // DEADLOCK: blocks before any goroutine receives!
        go func(s string) {
            out[s] = len(s)
        }(it)
    }
    return out
}`,
          goodLabel: 'Fixed N worker pool, bounded jobs channel, <-gctx.Done() & race-free collect',
          goodCode: `func processAll(ctx context.Context, items []string, workers int) (map[string]int, error) {
    g, gctx := errgroup.WithContext(ctx)
    jobs := make(chan string, workers*2)
    results := make(chan struct{ k string; n int }, workers*2)

    var wg sync.WaitGroup
    for i := 0; i < workers; i++ {
        wg.Add(1) // BEFORE go func()!
        g.Go(func() error {
            defer wg.Done()
            for {
                select {
                case <-gctx.Done():
                    return gctx.Err()
                case s, ok := <-jobs:
                    if !ok {
                        return nil
                    }
                    select {
                    case results <- struct{ k string; n int }{s, len(s)}:
                    case <-gctx.Done():
                        return gctx.Err()
                    }
                }
            }
        })
    }
    go func() { wg.Wait(); close(results) }()
    go func() {
        defer close(jobs) // Only producer closes jobs
        for _, it := range items {
            select {
            case jobs <- it:
            case <-gctx.Done():
                return
            }
        }
    }()

    out := make(map[string]int, len(items))
    for r := range results {
        out[r.k] = r.n // Single consumer owns map writes -> race-free!
    }
    return out, g.Wait()
}`,
          explanation:
            'A single producer feeds and closes `jobs`, fixed `workers` drain `jobs` and respect `<-gctx.Done()` on both reads and writes, `wg.Wait()` coordinates closing `results`, and a single collector owns `out` so `go test -race` stays spotless.',
        },
      ],
      internalsCallouts: [
        {
          title: 'How `go test -race` Finds Bugs Normal Tests Miss',
          summary: 'ThreadSanitizer dynamic happens-before analysis on Go memory accesses.',
          formula: 'go test -race -count=1 ./...\nDetects: Write/Write or Read/Write without synchronization edge (chan send->recv, Mutex Unlock->Lock, wg.Done->Wait)',
          deepDive: [
            '`-race` adds ~2-5x CPU and ~5-10x RAM overhead during test execution—ideal for CI, never compiled into latency-critical prod binaries.',
            'Remember: passing a pointer over a channel only stays race-free if the sender stops touching the pointed memory after sending!',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-3-3-1',
          question: 'What happens if two competing worker goroutines both try to call `close(results)` when finished?',
          options: [
            {
              id: 'a',
              label: 'The second `close(results)` triggers an immediate runtime panic (`close of closed channel`).',
              explanation:
                'Correct! Only one coordinator or sole sender should close a channel—use `wg.Wait()` before `close(results)`.',
            },
            {
              id: 'b',
              label: 'Go ignores duplicate closes quietly.',
              explanation: 'Incorrect: closing an already closed channel always panics.',
            },
            {
              id: 'c',
              label: 'It converts the channel to buffered mode.',
              explanation: 'Incorrect: channel capacity never changes after `make`.',
            },
            {
              id: 'd',
              label: 'Only `-race` mode reports an error.',
              explanation: 'Incorrect: normal runtime panics immediately.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-3-2',
          question: 'Why must a goroutine writing to a `results` channel use `select { case results <- res: case <-ctx.Done(): }`?',
          options: [
            {
              id: 'a',
              label: 'If the caller returned early on timeout and stopped reading `results`, an unguarded send parks the worker goroutine in memory forever (leak).',
              explanation:
                'Correct! Go does NOT garbage-collect goroutines blocked on channels; `<-ctx.Done()` provides an immediate exit path.',
            },
            {
              id: 'b',
              label: 'Go syntax forbids sending to channels without `select`.',
              explanation: 'Incorrect: bare `ch <- v` compiles, which is why leaks sneak into code.',
            },
            {
              id: 'c',
              label: 'Channels drop values randomly unless wrapped in `select`.',
              explanation: 'Incorrect: channels deliver FIFO reliably.',
            },
            {
              id: 'd',
              label: '`select` eliminates the need for `sync.WaitGroup`.',
              explanation: 'Incorrect: you still need WaitGroup/errgroup to know when all workers stopped.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-3-3',
          question: 'Why is calling `wg.Add(1)` INSIDE `go func() { wg.Add(1); defer wg.Done() ... }()` a classic concurrency race?',
          options: [
            {
              id: 'a',
              label: '`wg.Wait()` on the parent goroutine can run and return zero before the new goroutine even starts executing `wg.Add(1)`.',
              explanation:
                'Correct! Always call `wg.Add(1)` in the spawning goroutine immediately before `go func()`.',
            },
            {
              id: 'b',
              label: '`sync.WaitGroup` rejects calls from inside closures.',
              explanation: 'Incorrect: WaitGroup does not know which goroutine called Add; scheduling order is the race.',
            },
            {
              id: 'c',
              label: '`wg.Done()` increments the counter instead of decrementing.',
              explanation: 'Incorrect: Done decrements by 1.',
            },
            {
              id: 'd',
              label: 'WaitGroups require `GOMAXPROCS=1`.',
              explanation: 'Incorrect: WaitGroups use atomic counters safe across all P/M threads.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: [
        'fc-go-01',
        'fc-go-02',
        'fc-go-03',
        'fc-go-07',
        'fc-go-08',
        'fc-go-11',
      ],
      relatedDrillIds: ['go-unbuffered-deadlock', 'go-missing-ctx-done-leak'],
      relatedExercisePath: 'exercises/go',
      relatedLabTrack: 'rust-go',
    },
    {
      id: 'ch-3-4',
      actId: 'act-3',
      number: '3.4',
      title: 'Rust Ownership, Borrowing, Lifetimes & Explicit Error Modeling',
      subtitle:
        'Stack vs heap moves, E0382/E0499/E0502 borrow rules, Non-Lexical Lifetimes (NLL), Option/Result + thiserror & zero-cost iterators',
      estimatedMinutes: 35,
      professions: ['systems', 'de', 'mlops'],
      painFirst: {
        headline: 'Fighting `E0382` UseAfterMove & `E0502` MutWhileShared Without Reflexive `.clone()` Everywhere',
        scenario:
          'A developer porting a Python log aggregator to Rust gets hit by `error[E0382]: use of moved value: prefix` inside a loop and `E0502: cannot borrow as mutable because it is also borrowed as immutable`. Panicking, they scatter `.clone()` and `.unwrap()` across every line—destroying zero-copy performance and crashing on the first bad input row.',
        failureCost:
          'Excessive `.clone()` erases Rust memory advantage, `.unwrap()` turns malformed input into worker panics, and fighting the borrow checker without mental models slows delivery.',
      },
      sections: [
        {
          heading: '1. Stack vs Heap Ownership Moves (`Copy` vs `Drop`) & `E0382`',
          paragraphs: [
            'Every value in Rust has one owner, and when that owner leaves scope, `Drop` frees its resources deterministically. Stack-only scalar types (`i32`, `f64`, `bool`, shared `&T`) implement `Copy`, so assignment makes a cheap bitwise copy leaving the original binding valid.',
            'Heap-owning types (`String`, `Vec<T>`, `File`) implement `Drop` and CANNOT implement `Copy` (otherwise two variables would double-free the same heap pointer). Assigning or capturing a `String` inside a `move ||` closure transfers ownership (`Move`), causing **`error[E0382]: use of moved value`** on any later read or loop iteration. Fix cleanly by borrowing `&str` / `&[T]` where single-threaded reads suffice, or wrapping shared immutable config in `Arc<str>` (cloning only an atomic reference count pointer, not the heap string).',
          ],
          bullets: [
            'Accept `&str` and `&[T]` in function arguments instead of `&String` or `&Vec<T>`—zero-copy slices work for literals, Strings, and sub-slices alike.',
            'Inside loops spawning tasks, bind `let prefix = Arc::clone(&sink_prefix);` outside `move ||`.',
          ],
          takeaway:
            'Understand Move semantics as single-owner heap pointer stewardship; borrow `&str`/`&[T]` for reads and `Arc<T>` for cheap shared ownership across threads.',
        },
        {
          heading: '2. Aliasing XOR Mutability (`E0499` / `E0502`) & Non-Lexical Lifetimes (NLL)',
          paragraphs: [
            'Rust enforces one golden invariant at compile time to eliminate data races and iterator invalidation: at any point, a value may have **either** any number of shared immutable borrows (`&T`) **or** exactly one exclusive mutable borrow (`&mut T`), never both simultaneously.',
            'Holding two active `&mut` borrows triggers **`E0499`**; requesting `&mut` while an earlier `&` borrow is still live triggers **`E0502`** (for example, holding `let first = &vec[0]` across `vec.push(x)`, which could reallocate `vec`s heap buffer and dangle `first`!). Fortunately, **Non-Lexical Lifetimes (NLL)** end a borrow immediately at its **last actual use**, not at the closing curly brace `}`. Explicit lifetime annotations like `fn pick<\'a>(x: &\'a str, y: &\'a str) -> &\'a str` do NOT extend lifetimes—they merely tell the compiler the returned slice cannot outlive the shorter input.',
          ],
          bullets: [
            'NLL only ends borrows early—`Drop` destructors (like `MutexGuard` locks or `File` handles) still run at closing `}` unless placed in an inner `{ ... }` block or `drop(guard)`.',
            'Never try to return `&local_string` from a function; transfer owned `String` instead.',
          ],
          takeaway:
            'Aliasing XOR Mutability protects against dangling pointers and iterator invalidation at zero runtime cost; NLL ends borrows as soon as you stop reading them.',
        },
        {
          heading: '3. Typed Domain Errors (`Result`, `?`, `thiserror`) & Zero-Cost Iterators',
          paragraphs: [
            'Rust has no `null` and no hidden exceptions. Absence uses `Option<T>` (`Some`/`None`), and fallible work uses `Result<T, E>` (`Ok`/`Err`) propagated ergonomically with `?` (which calls `From::from` automatically to convert lower errors into your domain error enum).',
            'Use `thiserror` in libraries/engines to define structured domain error enums (`#[derive(Debug, thiserror::Error)]`) without boilerplate, reserve `.unwrap()` strictly for tests or invariants proven statically impossible, and chain `.iter().filter(...).map(...)` pipelines—which LLVM compiles into tight zero-allocation loops.',
          ],
          bullets: [
            'Use `.ok_or_else(|| DomainError::MissingField("id"))?` to turn `Option` into typed `Result` cleanly.',
            'Prefer `std::borrow::Cow<\'a, str>` when most inputs borrow slices zero-copy and only occasional escaped inputs allocate.',
          ],
          takeaway:
            'Replace `.unwrap()` with typed `thiserror` `Result`s + `?`, and let Rust iterators compile zero-allocation data pipelines.',
        },
      ],
      visuals: [
        {
          kind: 'embedded-sim',
          id: 'vis-3-4-rust-sim',
          simId: 'rust-ownership',
          title: 'Interactive Rust Borrow Checker & Ownership State Machine',
          subtitle:
            'Step line-by-line through E0382 UseAfterMove, E0499 DoubleMutBorrow, E0502 MutWhileShared & NLL fixes',
          targetTrack: 'rust-go',
        },
        {
          kind: 'animated-flow',
          id: 'vis-3-4-borrow-nll',
          title: 'Rust Ownership, NLL Borrow Regions & Deterministic Drop Lifecycle',
          subtitle:
            'Visualize how shared &T readers, exclusive &mut T writers, NLL last-use release, and Drop prevent UAF/races',
          nodes: [
            {
              id: 'owner',
              label: 'Stack Owner Binding',
              sublabel: 'vec: Vec<Record>',
              lane: 1,
              badge: 'SINGLE OWNER',
              accent: 'blue',
              detail:
                'Holds (ptr, len, cap) on stack; owns the heap buffer and controls Drop at scope exit `}`.',
            },
            {
              id: 'heap',
              label: 'Heap Buffer Allocation',
              sublabel: 'Contiguous Elements',
              lane: 0,
              badge: 'OWNED HEAP',
              accent: 'purple',
              detail:
                'Single contiguous heap block. Reallocating during push invalidates old pointers—which is why E0502 blocks aliasing!',
            },
            {
              id: 'shared',
              label: 'Shared Borrows (&T)',
              sublabel: 'Many Readers OK',
              lane: 1,
              badge: 'NLL ENDS LAST USE',
              accent: 'green',
              detail:
                'Any number of concurrent `&T` slices/readers may coexist safely; NLL expires the borrow on its final read line.',
            },
            {
              id: 'mut',
              label: 'Exclusive &mut T',
              sublabel: '1 Writer (No Aliases)',
              lane: 2,
              badge: 'EXCLUSIVE XOR',
              accent: 'orange',
              detail:
                'Compiler grants `&mut T` only once all `&T` and prior `&mut T` borrows have ended via NLL or scope.',
            },
            {
              id: 'drop',
              label: 'Deterministic Drop',
              sublabel: 'Runs at Scope Exit }',
              lane: 1,
              badge: 'ZERO GC',
              accent: 'red',
              detail:
                'Frees heap memory deterministically at end of owner scope `}` (note: Drop waits for `}`, even though NLL ends borrows earlier).',
            },
          ],
          edges: [
            { from: 'owner', to: 'heap', label: 'Owns heap pointer', animated: true },
            { from: 'owner', to: 'shared', label: 'Lend &[Record]', animated: true },
            { from: 'shared', to: 'mut', label: 'NLL ends last read', animated: true },
            { from: 'mut', to: 'heap', label: 'Safe push / mutate', animated: true },
            { from: 'owner', to: 'drop', label: 'Scope exit -> free', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Stack Owner Controls Single Heap Allocation',
              activeNodeIds: ['owner', 'heap'],
              activeEdgeIndices: [0],
              caption:
                'Creating `Vec` or `String` creates one stack owner responsible for freeing the heap buffer once.',
            },
            {
              title: 'Step 2: Multiple Shared `&T` Readers Borrow Safely',
              activeNodeIds: ['owner', 'shared'],
              activeEdgeIndices: [1],
              caption:
                'Functions inspect `&[Record]` zero-copy without allocating. Trying `&mut` while `&` is still used later triggers E0502.',
            },
            {
              title: 'Step 3: NLL Ends `&T` at Last Use -> `&mut T` Allowed',
              activeNodeIds: ['shared', 'mut', 'heap'],
              activeEdgeIndices: [2, 3],
              caption:
                'As soon as the last read of `&T` executes, Non-Lexical Lifetimes release the borrow so exclusive `&mut T` can resize safely.',
            },
            {
              title: 'Step 4: Owner Leaves Scope -> Deterministic Heap Free',
              activeNodeIds: ['owner', 'drop'],
              activeEdgeIndices: [4],
              caption:
                'Zero GC scanning: `Drop` immediately frees the buffer at closing `}` with compile-time proof no dangling borrows remain.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Loop `E0382` Move + `.unwrap()` Panic vs `Arc<str>` + Zero-Copy `&str` + `?`',
          language: 'rust',
          badLabel: 'E0382 moves sink_prefix on iteration 0 & .unwrap() panics on bad JSON',
          badCode: `fn dispatch(batches: Vec<String>, sink_prefix: String) {
    for (idx, line) in batches.into_iter().enumerate() {
        let amt: i64 = line.trim().parse().unwrap(); // Panics worker!
        std::thread::spawn(move || {
            println!("{}/part-{}: {}", sink_prefix, idx, amt); // E0382!
        });
    }
}`,
          goodLabel: 'Zero-copy &str parsing with Result/? + cheap Arc<str> handle clone',
          goodCode: `use std::sync::Arc;
use thiserror::Error;

#[derive(Debug, Error)]
enum ParseErr {
    #[error("invalid integer amount: {0}")]
    BadAmount(#[from] std::num::ParseIntError),
}

fn parse_amount(line: &str) -> Result<i64, ParseErr> {
    Ok(line.trim().parse::<i64>()?) // Zero-copy &str borrow + ?
}

fn dispatch(batches: Vec<String>, sink_prefix: Arc<str>) -> Result<(), ParseErr> {
    for (idx, line) in batches.into_iter().enumerate() {
        let amt = parse_amount(&line)?;
        let prefix = Arc::clone(&sink_prefix); // Cheap atomic pointer bump
        std::thread::spawn(move || {
            println!("{}/part-{}: {}", prefix, idx, amt);
        });
    }
    Ok(())
}`,
          explanation:
            'Borrowing `&line` as `&str` avoids copying input lines, `?` propagates typed `ParseErr` cleanly instead of panicking, and `Arc::clone(&sink_prefix)` lets every spawned thread own a cheap handle without `E0382`.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Borrow Checker Error Decoder (`E0382`, `E0499`, `E0502`)',
          summary: 'Fast mental checklist whenever `rustc` rejects your borrow.',
          formula:
            'E0382 = Use of moved value         -> Borrow (&T), clone handle (Arc::clone), or return ownership\nE0499 = Second &mut T while active -> Split scopes, split_at_mut, or finish 1st writer before 2nd\nE0502 = &mut T while &T still live -> Finish reading &T before calling &mut T (NLL handles the rest)',
          deepDive: [
            'Check whether a `Drop` guard (`let guard = lock.lock()`) lives until `}` even though you stopped using it—wrap locks in `{ ... }` or call `drop(guard)`.',
            'When mutating two disjoint halves of one slice simultaneously, use `slice.split_at_mut(mid)`—the standard library proves disjointness with unsafe once so your callers stay 100% safe.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-3-4-1',
          question: 'Why does `let first = &nums[0]; nums.push(42); println!("{}", first);` trigger `error[E0502]`?',
          options: [
            {
              id: 'a',
              label: '`nums.push(42)` requires `&mut nums` and might reallocate the Vec buffer, leaving `first` as a dangling pointer.',
              explanation:
                'Correct! Holding an immutable borrow across a mutable reallocation would cause use-after-free in C++; Rust blocks it statically.',
            },
            {
              id: 'b',
              label: 'Vec cannot store more than 1 integer without `Arc`.',
              explanation: 'Incorrect: if you print `first` BEFORE `nums.push(42)`, NLL ends the borrow and it compiles cleanly.',
            },
            {
              id: 'c',
              label: '`println!` moves `first` out of the vector.',
              explanation: 'Incorrect: `println!` only borrows arguments.',
            },
            {
              id: 'd',
              label: 'Integers do not implement Copy.',
              explanation: 'Incorrect: `i32` is `Copy`, though `&nums[0]` explicitly created a reference.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-4-2',
          question: 'What does Non-Lexical Lifetimes (NLL) change versus lexical `{ ... }` scoping?',
          options: [
            {
              id: 'a',
              label: 'Borrows end right after the last line that uses the reference, while `Drop` destructors still run at scope exit `}`.',
              explanation:
                'Correct! NLL shrinks borrow lifetimes to last use, though value `Drop` semantics stay anchored to closing braces.',
            },
            {
              id: 'b',
              label: 'NLL turns on a background garbage collector in Rust.',
              explanation: 'Incorrect: Rust remains 100% GC-free.',
            },
            {
              id: 'c',
              label: 'NLL automatically runs `Drop` mid-block for MutexGuards.',
              explanation: 'Incorrect: `Drop` still runs at `}`; locks must still be scoped or `drop()`ped explicitly.',
            },
            {
              id: 'd',
              label: 'NLL disables lifetime parameters on structs.',
              explanation: 'Incorrect: structs storing references still require explicit lifetime parameters.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-4-3',
          question: 'Why should public Rust functions accept `&str` and `&[T]` instead of `&String` and `&Vec<T>`?',
          options: [
            {
              id: 'a',
              label: '`&str` and `&[T]` accept string literals, substrings, arrays, and deref-coerced `&String`/`&Vec<T>` with zero extra allocations.',
              explanation:
                'Correct! Deref coercion turns `&String -> &str` automatically while avoiding forcing callers with `&"literal"` to allocate on the heap.',
            },
            {
              id: 'b',
              label: '`&String` cannot be dereferenced in Rust.',
              explanation: 'Incorrect: `&String` coerces to `&str`, which is why taking `&str` is strictly more flexible.',
            },
            {
              id: 'c',
              label: '`&[T]` copies all slice elements onto the stack.',
              explanation: 'Incorrect: `&[T]` is a 2-word `(ptr, len)` fat pointer.',
            },
            {
              id: 'd',
              label: '`&str` disables UTF-8 validation.',
              explanation: 'Incorrect: `&str` is guaranteed valid UTF-8.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: [
        'fc-rust-01',
        'fc-rust-02',
        'fc-rust-03',
        'fc-rust-05',
        'fc-rust-07',
        'fc-rust-09',
      ],
      relatedDrillIds: ['rust-use-after-move-loop'],
      relatedExercisePath: 'exercises/rust',
      relatedLabTrack: 'rust-go',
    },
    {
      id: 'ch-3-5',
      actId: 'act-3',
      number: '3.5',
      title: 'Async Rust (Tokio) & High-Throughput Arrow / Polars / PyO3 Extensions',
      subtitle:
        'Work-stealing Send futures, std::sync::MutexGuard across .await hazard, actor channels, PyO3 py.allow_threads & zero-copy Arrow',
      estimatedMinutes: 35,
      professions: ['systems', 'de', 'mlops', 'genai'],
      painFirst: {
        headline: 'Holding a `std::sync::MutexGuard` Across `.await` Deadlocks Tokio While PyO3 Freezes FastAPI',
        scenario:
          'An async Rust service grabs `let mut cache = state.lock().unwrap();` and awaits Redis while still holding the guard—triggering `!Send` compiler rejections (or total executor deadlock on single-threaded workers). Meanwhile a Rust PyO3 extension keeps Python GIL locked during a 400ms Arrow crunch, starving FastAPI async health checks.',
        failureCost:
          'Async worker threads wedge completely under load, Kubernetes liveness checks fail when Python asyncio freezes behind an unreleased GIL, and unaligned data copies waste GBs of RAM.',
      },
      sections: [
        {
          heading: '1. Tokio Work-Stealing Tasks, `Send + Sync` & the `MutexGuard` `.await` Hazard',
          paragraphs: [
            'Tokio executes async futures as state machines that can suspend at any `.await` and resume on a **different** OS worker thread via work stealing. Consequently, `tokio::spawn` requires the entire generated future—including every local variable kept alive across an `.await`—to implement `Send` (`T` can safely transfer across threads).',
            '`std::sync::MutexGuard` is explicitly `!Send` and blocks OS threads rather than yielding tasks. Keeping a `MutexGuard` alive across `.await` fails compilation (`future cannot be sent between threads safely`)—or worse, on a current-thread executor, **deadlocks** the whole runtime if a second task blocks trying to lock the same mutex while waiting for the first task to resume. Fix it by scoping synchronous locks strictly inside `{ let val = state.lock()...; }` BEFORE `.await`, using `tokio::sync::Mutex` only when a lock genuinely must span I/O, or owning state inside a single-task `tokio::sync::mpsc` actor loop.',
          ],
          bullets: [
            'For short in-memory HashMap/counter updates (nanoseconds, zero `.await` inside), a tightly scoped `std::sync::Mutex` is faster than `tokio::sync::Mutex`.',
            'Putting `Rc<T>` or `RefCell<T>` across an `.await` also makes the future `!Send`; use `Arc<T>` for shared thread-safe handles.',
          ],
          takeaway:
            'Never hold `std::sync::MutexGuard` across `.await`; drop sync locks in a short `{ ... }` block before awaiting or use an `mpsc` actor.',
        },
        {
          heading: '2. Releasing the CPython GIL Inside PyO3 (`py.allow_threads`)',
          paragraphs: [
            'When Python calls a Rust `#[pyfunction]` via **PyO3**, Rust enters with a `py: Python<\'py>` token proving the calling thread currently holds the CPython GIL. If Rust runs 200ms of CPU or Tokio network work while keeping `py`, every other Python thread and `asyncio` loop stalls completely.',
            'To unlock true parallelism, extract owned Rust structs or slice views first, then wrap heavy computation inside `py.allow_threads(|| { ... })` (which drops the GIL token temporarily, runs pure Rust/Rayon/Tokio freely across all cores, and safely re-acquires the GIL upon return). Inside `allow_threads`, Rust types cannot touch `PyAny`—enforcing clean separation at compile time via `Send`/`Ungil` traits!',
          ],
          bullets: [
            'Never acquire the GIL inside tight inner Rust loops (`Python::with_gil` per row); batch data into Rust first.',
            'Bridge Tokio inside PyO3 using a shared `OnceLock<tokio::runtime::Runtime>` rather than constructing a fresh multi-thread runtime on every Python call.',
          ],
          takeaway:
            'Extract Rust data up front, drop the GIL with `py.allow_threads`, and let Rust/Rayon/Tokio run across all cores.',
        },
        {
          heading: '3. Zero-Copy Apache Arrow Buffers & Custom Polars Expressions',
          paragraphs: [
            'Moving 10 million rows between Python, Polars, DuckDB, and custom Rust kernels by converting to Python lists/dicts destroys CPU caches. Instead, the **Apache Arrow C Data Interface** (`FFI_ArrowArray`, `FFI_ArrowSchema`, PyCapsules `__arrow_c_array__`) shares immutable columnar buffers in place across language boundaries with zero bytes copied.',
            'Even better, Polars plugins (`pyo3-polars`) receive Arrow `Series`/`ChunkedArray` chunks straight from the Polars engine, run vectorized Rust kernels with the GIL already released, and emit zero-copy Arrow outputs back into lazy query plans.',
          ],
          bullets: [
            'Keep Arrow buffers 64-byte aligned and leverage validity bitmaps (`null_count == 0` fast paths) for maximum SIMD throughput.',
            'Always benchmark batched FFI vs pure SQL expressions—built-in Polars native expressions avoid FFI overhead altogether when sufficient.',
          ],
          takeaway:
            'Combine `py.allow_threads` + Arrow C Data Interface so Python triggers multi-core Rust SIMD pipelines with near-zero copy overhead.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-3-5-pyo3-tokio-flow',
          title: 'PyO3 GIL Release + Zero-Copy Arrow FFI + Tokio Worker Pool Flow',
          subtitle:
            'Follow how Python delegates Arrow buffers across FFI, releases the GIL, and runs race-free Tokio / actor execution',
          nodes: [
            {
              id: 'py-caller',
              label: 'Python / FastAPI Caller',
              sublabel: 'Holds GIL + Arrow Batch',
              lane: 1,
              badge: 'GIL HELD',
              accent: 'yellow',
              detail:
                'Async FastAPI or PyArrow caller prepares columnar batch and invokes Rust PyO3 entrypoint.',
            },
            {
              id: 'pyo3-entry',
              label: 'PyO3 #[pyfunction]',
              sublabel: 'Extract Arrow -> Rust',
              lane: 1,
              badge: 'BOUNDARY',
              accent: 'purple',
              detail:
                'Imports Arrow C Data Interface pointers without copying rows; validates parameters before detaching.',
            },
            {
              id: 'arrow-ffi',
              label: 'Zero-Copy Arrow Buffer',
              sublabel: '64B Aligned Column Mem',
              lane: 0,
              badge: '0-COPY FFI',
              accent: 'blue',
              detail:
                'Contiguous immutable Arrow Array buffer shared across C ABI; safe to read concurrently after extraction.',
            },
            {
              id: 'gil-release',
              label: 'py.allow_threads(...)',
              sublabel: 'Releases CPython GIL',
              lane: 1,
              badge: 'GIL FREED',
              accent: 'green',
              detail:
                'Temporarily releases GIL so Python asyncio event loop and sibling threads continue serving requests unobstructed.',
            },
            {
              id: 'tokio-pool',
              label: 'Tokio / Rayon Workers',
              sublabel: 'Scoped Locks (No .await)',
              lane: 1,
              badge: 'SEND FUTURES',
              accent: 'orange',
              detail:
                'Work-stealing worker threads execute async I/O / SIMD chunks; sync MutexGuards always drop BEFORE `.await`.',
            },
            {
              id: 'actor-chan',
              label: 'mpsc Actor State Task',
              sublabel: 'Owns Mutable Cache',
              lane: 2,
              badge: 'LOCK-FREE ACTOR',
              accent: 'green',
              detail:
                'Instead of holding Mutex across `.await`, a dedicated Tokio task owns mutable state and receives commands over bounded `mpsc`.',
            },
          ],
          edges: [
            { from: 'py-caller', to: 'pyo3-entry', label: 'Call w/ Arrow capsule', animated: true },
            { from: 'pyo3-entry', to: 'arrow-ffi', label: 'Import C ABI view', animated: true },
            { from: 'pyo3-entry', to: 'gil-release', label: 'Detach GIL', animated: true },
            { from: 'gil-release', to: 'tokio-pool', label: 'Run Send tasks', animated: true },
            { from: 'tokio-pool', to: 'actor-chan', label: 'Bounded mpsc msg', animated: true },
            { from: 'tokio-pool', to: 'py-caller', label: 'Re-acquire GIL + Arrow', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Python Calls PyO3 & Shares Arrow Columnar Buffer Zero-Copy',
              activeNodeIds: ['py-caller', 'pyo3-entry', 'arrow-ffi'],
              activeEdgeIndices: [0, 1],
              caption:
                'PyO3 receives Arrow C Data Interface pointers without serializing or copying millions of Python objects.',
            },
            {
              title: 'Step 2: `py.allow_threads` Frees the CPython GIL Immediately',
              activeNodeIds: ['pyo3-entry', 'gil-release'],
              activeEdgeIndices: [2],
              caption:
                'Python asyncio / FastAPI remains responsive while Rust enters pure parallel execution outside the GIL.',
            },
            {
              title: 'Step 3: Tokio Workers Execute `Send` Futures & Scoped Locks / Actors',
              activeNodeIds: ['gil-release', 'tokio-pool', 'actor-chan'],
              activeEdgeIndices: [3, 4],
              caption:
                'Workers drop any sync MutexGuard before `.await` or talk to a bounded `mpsc` actor owning shared state—zero deadlocks.',
            },
            {
              title: 'Step 4: Re-Acquire GIL & Return Result Arrow Buffer to Python',
              activeNodeIds: ['tokio-pool', 'py-caller'],
              activeEdgeIndices: [5],
              caption:
                'Upon completion, `allow_threads` re-acquires the GIL briefly to wrap output Arrow buffers back as a Python object.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Holding `MutexGuard` Across `.await` & Locked GIL vs Scoped Guard + `allow_threads`',
          language: 'rust',
          badLabel: '!Send deadlock across .await + PyO3 blocks Python GIL',
          badCode: `async fn refresh(cache: Arc<std::sync::Mutex<Map>>, key: String) -> String {
    let mut guard = cache.lock().unwrap();
    let fresh = fetch_remote(&key).await; // BUG: std::sync::MutexGuard held across .await!
    guard.insert(key, fresh.clone());
    fresh
}

#[pyfunction]
fn crunch_batch(py: Python<'_>, data: Vec<i64>) -> i64 {
    let _ = py; // Holds GIL for entire multi-second sum!
    heavy_parallel_sum(&data)
}`,
          goodLabel: 'Scope sync lock BEFORE .await + release GIL via py.allow_threads',
          goodCode: `async fn refresh(cache: Arc<std::sync::Mutex<Map>>, key: String) -> Result<String, Err> {
    {
        let guard = cache.lock().map_err(|_| Err::Poisoned)?;
        if let Some(hit) = guard.get(&key) {
            return Ok(hit.clone());
        }
    } // guard DROPPED here before .await -> future stays Send & deadlock-free!

    let fresh = fetch_remote(&key).await?;
    {
        let mut guard = cache.lock().map_err(|_| Err::Poisoned)?;
        guard.insert(key, fresh.clone());
    }
    Ok(fresh)
}

#[pyfunction]
fn crunch_batch(py: Python<'_>, data: Vec<i64>) -> i64 {
    py.allow_threads(|| heavy_parallel_sum(&data)) // GIL freed for other Python threads!
}`,
          explanation:
            'Dropping `std::sync::MutexGuard` inside a `{ ... }` block before `.await` keeps the Tokio future `Send` and prevents executor deadlock; `py.allow_threads` detaches the Python GIL during heavy Rust work.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Tokio `Send` State Machines vs `std::sync::Mutex` / `tokio::sync::Mutex`',
          summary: 'When to use scoped `std::sync::Mutex`, `tokio::sync::Mutex`, or a `mpsc` actor.',
          formula: 'Rule 1: Lock contains NO .await -> scoped `{ std::sync::Mutex::lock() }` (fastest)\nRule 2: Lock spans .await       -> `tokio::sync::Mutex` OR better: dedicated `mpsc` actor owning state',
          deepDive: [
            'Every `.await` becomes an enum state inside the compiler-generated future struct; any local live across that `.await` becomes a struct field.',
            'Because `std::sync::MutexGuard` implements `!Send`, any async state holding it across `.await` turns the whole future `!Send` and is rejected by `tokio::spawn`.',
            'Using a single Tokio task receiving typed commands over bounded `mpsc::channel(256)` eliminates locks entirely and gives natural backpressure.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-3-5-1',
          question: 'Why does holding a `std::sync::MutexGuard` across an `.await` break `tokio::spawn`?',
          options: [
            {
              id: 'a',
              label: '`MutexGuard` is `!Send` (cannot resume safely on another worker thread) and blocks OS executor threads, risking deadlock.',
              explanation:
                'Correct! Work-stealing runtimes move tasks across OS threads at `.await` points, and OS mutexes cannot safely stay locked across task suspension.',
            },
            {
              id: 'b',
              label: 'Tokio forbids `Arc` inside async functions.',
              explanation: 'Incorrect: `Arc<T>` is the standard way to share state across Tokio tasks.',
            },
            {
              id: 'c',
              label: 'Async functions automatically drop every variable before `.await`.',
              explanation: 'Incorrect: variables live until closing scope `}`, which is why explicit `{ ... }` scopes are needed.',
            },
            {
              id: 'd',
              label: 'Rust has no async-aware Mutex.',
              explanation: 'Incorrect: `tokio::sync::Mutex` exists specifically for locks that must span `.await` (though scoping sync locks or using actors is often cleaner).',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-5-2',
          question: 'What happens if a Rust PyO3 `#[pyfunction]` performs a 500ms Rayon parallel computation without `py.allow_threads`?',
          options: [
            {
              id: 'a',
              label: 'The calling thread continues holding the CPython GIL, stalling all other Python threads and FastAPI async loops.',
              explanation:
                'Correct! Calling `py.allow_threads(|| ...)` releases the GIL while pure Rust work executes across cores.',
            },
            {
              id: 'b',
              label: 'PyO3 releases the GIL automatically on every function entry.',
              explanation: 'Incorrect: PyO3 holds the GIL by default because `Python<\'py>` is passed in.',
            },
            {
              id: 'c',
              label: 'Rayon panics unless Python objects are cloned.',
              explanation: 'Incorrect: Rayon runs fine on extracted Rust data; the problem is starving Python callers.',
            },
            {
              id: 'd',
              label: 'Arrow buffers corrupt without the GIL.',
              explanation: 'Incorrect: read-only Arrow memory buffers are safely shared outside the GIL.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-5-3',
          question: 'How does the Apache Arrow C Data Interface make Python <-> Rust Polars/DataFusion pipelines fast?',
          options: [
            {
              id: 'a',
              label: 'It passes C-ABI array & schema pointers directly to contiguous columnar buffers with zero row serialization or copying.',
              explanation:
                'Correct! Zero-copy C ABI descriptors let Python and Rust operate on the exact same memory pages.',
            },
            {
              id: 'b',
              label: 'It converts columns into base64 JSON strings over loopback HTTP.',
              explanation: 'Incorrect: zero serialization overhead is the core benefit of Arrow C FFI.',
            },
            {
              id: 'c',
              label: 'It forces Python dicts onto the GPU automatically.',
              explanation: 'Incorrect: Arrow C Data Interface shares host columnar memory descriptors.',
            },
            {
              id: 'd',
              label: 'It disables Rust borrow checks globally.',
              explanation: 'Incorrect: Rust wrappers wrap validated FFI lifetimes safely.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-rust-04', 'fc-rust-06', 'fc-rust-08', 'fc-rust-11'],
      relatedDrillIds: ['rust-mutexguard-across-await'],
      relatedExercisePath: 'exercises/rust',
      relatedLabTrack: 'rust-go',
    },
  ],
};

export const CAPSTONE_3: CapstoneDefinition = {
  id: 'cap-03',
  actId: 'act-3',
  title: 'Systems Concurrency & Memory-Safe Data Processor (Go or Rust)',
  mode: 'solo',
  difficulty: 'advanced',
  estimatedHours: '4-6 hours',
  summary:
    'Choose Track A (Go bounded worker pool verified with `go test -race ./...`) or Track B (Rust zero-copy partitioned log/Parquet processor verified with `cargo test`) to build a cancellation-safe, leak-free, panic-free high-throughput engine audited with `git_audit.py`.',
  asmodeusScaffoldCmd:
    'mkdir -p ~/beelzebub-capstones/cap-03 && cd ~/beelzebub-capstones/cap-03 && git init -b main',
  gitRequirements: [
    'Initialize repo with `main`, seed initial README/.gitignore commit, and build ALL work on feature branches (`feat/...`, `test/...`, `docs/...`) merged via `--no-ff` (`max_direct_main: 0`).',
    'Maintain >= 85% Conventional Commits, clean working tree, zero `target/` or compiled binaries committed, zero secrets.',
    'Create an annotated release tag (`git tag -a v0.1.0 -m "cap-03 release"`).',
  ],
  acceptanceCriteria: [
    'Track A (Go): bounded worker pool with producer-only channel close, `<-ctx.Done()` escape on every blocking channel op, `%w` error wrapping (`errors.Is`/`As`), zero goroutine leaks on cancel, and clean pass under `go test -race -v ./...`.',
    'Track B (Rust): zero-copy `&str`/`&[u8]`/`Cow` or Arrow parsing, typed `Result` errors via `?` (`thiserror`), ZERO `.unwrap()`/`.expect()` on untrusted input paths, zero `std::sync::MutexGuard` held across `.await`, and clean `cargo test`.',
    'Include `BENCHMARK_AND_DESIGN.md` with measured local throughput + RSS memory comparison and GIL/GC/backpressure trade-off analysis.',
  ],
  rubric: [
    {
      id: 'core-concurrency-memory',
      label: 'Bounded Concurrency & Memory-Safe Data Path',
      maxScore: 30,
      description:
        'Track A (Go): bounded worker pool with producer-only channel close and clean interfaces; Track B (Rust): zero-copy borrowed parsing (&str/&[u8]/Arrow) and safe shared state (no MutexGuard across .await).',
    },
    {
      id: 'cancellation-error-handling',
      label: 'Cancellation, Backpressure & Explicit Error Modeling',
      maxScore: 25,
      description:
        'Track A (Go): select with <-ctx.Done() on blocking ops + %w wrapping verified with errors.Is/As; Track B (Rust): typed Result domain errors with ? propagation and zero .unwrap()/.expect() on input paths.',
    },
    {
      id: 'automated-tests-race-safety',
      label: 'Automated Tests & Race/Clippy Verification',
      maxScore: 25,
      description:
        'Track A (Go): table-driven tests + cancellation/leak test pass cleanly under `go test -race -v ./...`; Track B (Rust): unit/integration tests covering malformed input and concurrency pass `cargo test` cleanly.',
    },
    {
      id: 'benchmark-architecture-doc',
      label: 'Benchmark & Architecture Trade-off Analysis',
      maxScore: 10,
      description:
        'BENCHMARK_AND_DESIGN.md presents offline throughput/memory benchmarks and clearly contrasts Go/Rust runtime trade-offs against CPython GIL and GC tail latency.',
    },
    {
      id: 'git-hygiene-audit',
      label: 'Git Branching, Conventional Commits & Annotated Tag',
      maxScore: 10,
      description:
        'git_audit.py reports audit_passed=true, direct_main_commits=0 (via feature branches + --no-ff merges), >=1 annotated release tag, >=85% Conventional Commits, and zero target/binary/secret leaks.',
    },
  ],
  localSimCommand:
    'mkdir -p ~/beelzebub-capstones/cap-03 && cd ~/beelzebub-capstones/cap-03 && git init -b main',
  githubModeSteps: [
    'Create a private GitHub repository (`beelzebub-cap-03`) with branch protection on `main` requiring PRs before merging.',
    'Implement Track A (Go) or Track B (Rust) across focused feature branches (`feat/pool-engine`, `test/race-and-cancel`, `docs/benchmarks`).',
    'Verify `go test -race -v ./...` or `cargo test` locally before merging each PR via `--no-ff`.',
    'Tag `v0.1.0` annotated on `main`, pull locally, and run `python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-03 --json --require-tag --max-direct-main 0 > GIT_AUDIT.json`.',
  ],
  graderPrompt: `You are the Principal Systems Engineer Grader auditing a solo Capstone 03 (cap-03) submission.

1. Inspect GIT_AUDIT.json produced by:
   python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-03 --json --require-tag --max-direct-main 0 > GIT_AUDIT.json
2. Identify whether the submission uses Track A (Go) or Track B (Rust):
   - Track A (Go): Verify go.mod, cmd/, internal/, table-driven *_test.go, clean pass of "go test -race -v ./...", select <-ctx.Done() on every blocking channel op, producer-only close(ch), %w wrapping + errors.Is/As, and goroutine-leak cancellation check.
   - Track B (Rust): Verify Cargo.toml, src/, tests/, clean pass of "cargo test", zero .unwrap()/.expect() on untrusted input paths, zero-copy borrows (&str/&[u8]/Cow/Arrow), typed Result/? errors, and zero std::sync::MutexGuard across .await.
3. Inspect BENCHMARK_AND_DESIGN.md for offline measured throughput/RSS numbers and clear systems contrast against Python GIL and GC pauses.
4. Score out of 100 across the 5 rubric criteria (30+25+25+10+10, pass >= 80 AND audit_passed=true) and output ONLY valid CapstoneGradeRecord JSON with "mode": "solo".`,
  specPath: 'capstones/cap-03/SPEC.md',
};
