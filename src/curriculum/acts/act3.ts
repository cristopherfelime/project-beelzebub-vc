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
      intuition: {
        analogy:
          'Think of a modern data platform like an airport: Python is the air-traffic desk scheduling routes, Go runs the high-concurrency gate control planes, and Rust is the jet engine burning straight through contiguous fuel lines without pausing to sweep the cabin.',
        plainEnglish:
          'Keep Python at the orchestration and API boundary, push CPU-heavy parsing and SIMD kernels into zero-GC Rust engines (`Polars`, `PyO3`, `Apache Arrow` zero-copy buffers), and run concurrent networked control planes on Go.',
        keyTermIds: ['apache-arrow', 'polars', 'pyo3', 'rust-ownership', 'gmp-scheduler', 'p99-latency'],
      },
      step1AnchorVisualId: 'struct-3-1-polyglot-ram',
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
            'Python excels as the ergonomic orchestration and modeling control layer--not the inner tight row-parsing or SIMD kernel loop.',
          ],
          takeaway:
            'Keep Python at the orchestration and API boundary; push CPU-heavy parsing, tokenization, and columnar transforms into native contiguous memory.',
        },
        {
          heading: '2. Why Data/AI Kernels Pick Rust (Polars, DataFusion, Pydantic-core, Tokenizers)',
          paragraphs: [
            'Modern data and AI tooling--Polars, Apache Arrow DataFusion, `pydantic-core`, HuggingFace `tokenizers`, `safetensors`, and `ruff`--increasingly standardizes on Rust.',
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
                'Releases Python GIL (`py.detach`), executes parallel Rayon/LLVM SIMD kernels, and drops buffers deterministically.',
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
        {
          kind: 'structural-diagram',
          variant: 'memory-budget',
          id: 'struct-3-1-polyglot-ram',
          title: '10M int64 RAM Footprint: Native Contiguous Slab vs Boxed Python list[int]',
          subtitle:
            'Compare 80 MB contiguous 8-byte scalars in Go/Rust against ~360 MB pointer + PyLong heap overhead inside a 256 MB worker buffer budget.',
          presets: [
            {
              id: 'native-contiguous-80mb',
              label: 'Go []int64 / Rust Vec<i64> (80 MB Contiguous)',
              totalCapacity: 256,
              unit: 'MB',
              softThreshold: 192,
              hardThreshold: 256,
              softLabel: '192 MB Soft',
              hardLabel: '256 MB',
              status: 'nominal',
              statusLabel: '80 MB Contiguous (0 Ptr Chase)',
              caption:
                '10M packed 8-byte scalars occupy 80 MB in one contiguous cache-friendly slab (Go `[]int64` skips GC pointer scanning; Rust `Vec<i64>` frees deterministically on `Drop`), leaving 176 MB headroom inside a 256 MB buffer cap.',
              segments: [
                {
                  id: 'native-scalar-slab',
                  label: '10M Packed 8-Byte int64 / i64 Values',
                  value: 80,
                  accent: 'green',
                  detail:
                    '10,000,000 x 8 bytes = 80 MB packed sequentially inside L1/L2/L3 cache lines; unlocks SIMD vectorization with zero per-element heap allocation or pointer chasing.',
                },
              ],
            },
            {
              id: 'python-boxed-360mb',
              label: 'Python list[int] (~360 MB Pointer + PyLong)',
              totalCapacity: 256,
              unit: 'MB',
              softThreshold: 192,
              hardThreshold: 256,
              softLabel: '192 MB',
              hardLabel: '256 MB',
              status: 'critical',
              statusLabel: '4.5x RAM Bloat (GC + Cache Miss)',
              caption:
                'A Python `list[int]` of 10M integers stores 80 MB of 8-byte `PyObject*` pointers plus 280 MB of heap-allocated 28-byte `PyLong` objects (~360 MB total), overflowing a 256 MB buffer budget by +104 MB while incurring cache misses and GC stalls.',
              segments: [
                {
                  id: 'py-ptr-array',
                  label: 'list Pointer Array (10M x 8B)',
                  value: 80,
                  accent: 'orange',
                  detail:
                    'Contiguous array of 8-byte PyObject* pointers inside the Python list container--already matching the entire Go/Rust data footprint before storing a single integer value.',
                },
                {
                  id: 'py-pylong-headers',
                  label: 'PyLong Headers & Refcounts (10M x 24B)',
                  value: 240,
                  accent: 'red',
                  detail:
                    'Each boxed CPython integer carries ob_refcnt, ob_type pointer, and header fields on the heap, causing pointer chasing across scattered memory pages and heavy GC/allocator pressure.',
                },
                {
                  id: 'py-int-digits',
                  label: 'PyLong Value Digits (10M x 4B)',
                  value: 40,
                  accent: 'yellow',
                  detail:
                    'Actual integer digit payload inside each 28-byte PyLong object, dwarfed 8:1 by pointer and object-boxing overhead.',
                },
              ],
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
            'Polars plans lazily and delegates execution to compiled Rust SIMD kernels over Arrow arrays with the GIL released--delivering 10x-50x speedup and far lower RAM than boxed Python dicts.',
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
            'CFFI/PyO3 calls only pay off when batch work amortizes the microsecond FFI boundary crossing--never call Rust per single scalar row inside a Python `for` loop.',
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
              label: 'Python threads receive separate copies of every input list via pickle IPC before running on cores.',
              explanation: 'Incorrect: multiprocessing serializes inputs across pipes, whereas threads share address space.',
            },
            {
              id: 'b',
              label: 'Linux pins every Python process to a single physical core unless numactl overrides CPU affinity.',
              explanation: 'Incorrect: Linux spawns real kernel threads across cores, though CPython serializes bytecode execution.',
            },
            {
              id: 'c',
              label: 'Python threads do not share process memory, forcing explicit mutex copies across L3 caches.',
              explanation: 'Incorrect: threads share process heap memory, which is why CPython reference counts need serialization.',
            },
            {
              id: 'd',
              label: 'The CPython GIL permits only one thread at a time to execute Python bytecode.',
              explanation:
                'Correct! CPU-bound Python bytecode loops contend on the GIL unless delegated to native C/Rust extensions that detach it.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-3-1-2',
          question: 'What primary runtime advantage makes Rust preferred over Go for embedded Python extensions like `pydantic-core` and Polars?',
          options: [
            {
              id: 'a',
              label: 'Rust compiles strictly faster than Go during iterative development and supports dynamic monkey-patching.',
              explanation: 'Incorrect: Go compiles much faster than Rust, and Rust is statically typed with no monkey-patching.',
            },
            {
              id: 'b',
              label: 'Zero GC pauses, deterministic Drop cleanup, and clean C/PyO3/Arrow FFI without embedding a Go runtime.',
              explanation:
                'Correct! Embedding a Go GC runtime inside a Python process complicates pinning and tail latency, whereas Rust uses a C-compatible ABI with zero GC.',
            },
            {
              id: 'c',
              label: 'Go lacks contiguous slice memory layouts and forces every struct field onto a boxed heap allocation.',
              explanation: 'Incorrect: Go supports contiguous value slices like `[]int64` and inline value structs.',
            },
            {
              id: 'd',
              label: 'Rust executes inside the JVM JIT compiler so it shares bytecode frames directly with CPython.',
              explanation: 'Incorrect: Rust compiles directly to native machine code via LLVM without any JVM.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-3-1-3',
          question: 'Inspect the two implementations below. Why does the second approach deliver 10x-50x speedup over the first on 10M records?',
          codeSnippet: `# Approach A (Python loop)
total = sum(int(r["amount_cents"]) for r in rows if r["status"] == "PAID")

# Approach B (Polars LazyFrame)
total = df.filter(pl.col("status") == "PAID").select(pl.col("amount_cents").sum()).collect().item()`,
          options: [
            {
              id: 'a',
              label: 'Polars converts Python dictionaries into pickle payloads and executes across 16 forked subprocesses automatically.',
              explanation: 'Incorrect: Polars avoids Python objects and multiprocessing pickling completely.',
            },
            {
              id: 'b',
              label: 'Python generator expressions disable CPU branch prediction while Polars runs SQL over uncompressed CSV strings.',
              explanation: 'Incorrect: Polars operates on typed binary Arrow buffers rather than raw CSV text.',
            },
            {
              id: 'c',
              label: 'Polars runs multi-threaded Rust SIMD over contiguous Arrow buffers outside the GIL instead of chasing boxed PyObjects.',
              explanation:
                'Correct! Contiguous columnar memory plus unlocked multi-core Rust SIMD removes both GIL contention and per-row heap pointer chasing.',
            },
            {
              id: 'd',
              label: 'Polars evaluates `sum()` eagerly on GPU CUDA tensor cores without transferring buffers to host RAM.',
              explanation: 'Incorrect: standard Polars runs vectorized SIMD on host CPU cores unless explicitly configured for GPU engines.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-3-1-4',
          question: 'Consider the memory footprint of 10M `int64` elements across Python, Go, and Rust. Why does Go `[]int64` avoid heavy GC scan overhead compared to `[]*int64`?',
          codeSnippet: `Python list[int]: ~360+ MB (8B pointers + 28B PyLong heap objects)
Go     []int64:   ~80 MB   (contiguous scalar slice)
Rust   Vec<i64>:  ~80 MB   (contiguous scalar buffer, deterministic Drop)`,
          options: [
            {
              id: 'a',
              label: 'Go GC marks scalar slices as pointer-free (`noscan`), skipping per-element tracing during mark phases.',
              explanation:
                'Correct! Contiguous scalar slices `[]int64` or `[]byte` contain zero heap pointers, letting Go GC skip scanning millions of elements.',
            },
            {
              id: 'b',
              label: 'Go automatically disables garbage collection globally whenever any slice exceeds 10 MB.',
              explanation: 'Incorrect: GC remains active, though pointer-free spans require O(1) mark effort.',
            },
            {
              id: 'c',
              label: 'Go allocates `[]int64` strictly on the calling goroutine stack regardless of slice length.',
              explanation: 'Incorrect: large slices allocate their backing array on the heap.',
            },
            {
              id: 'd',
              label: 'Go converts 64-bit integers into 32-bit floats during slice append operations.',
              explanation: 'Incorrect: `[]int64` always stores exact 64-bit signed integers.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-1-5',
          question: 'When integrating a Rust PyO3 library into a high-QPS Python service, which anti-pattern ruins performance even though Rust is fast?',
          options: [
            {
              id: 'a',
              label: 'Passing zero-copy Arrow RecordBatches across the FFI boundary and releasing the GIL before heavy compute.',
              explanation: 'Incorrect: batching Arrow descriptors across FFI while detaching the GIL is the optimal pattern.',
            },
            {
              id: 'b',
              label: 'Keeping Go proxies in front of Python services for TLS termination, rate limiting, and K8s readiness routing.',
              explanation: 'Incorrect: pairing Go control planes with Python/Rust data planes plays to each language strength.',
            },
            {
              id: 'c',
              label: 'Calling a Rust FFI helper per single scalar row inside a 10M-iteration Python `for` loop.',
              explanation:
                'Correct! Crossing FFI and converting single scalars 10M times keeps Python loop + GIL overhead dominant; pass whole batches instead.',
            },
            {
              id: 'd',
              label: 'Compiling Rust extensions with `--release` optimizations so LLVM vectorizes inner loops.',
              explanation: 'Incorrect: `--release` builds are mandatory for benchmarking and production speed.',
            },
          ],
          correctOptionId: 'c',
        },
      ],
      unlocksFlashcardIds: ['fc-go-10', 'fc-rust-10'],
      relatedDrillIds: ['go-unbuffered-deadlock', 'rust-use-after-move-loop'],
      relatedExercisePath: 'exercises/rust',
      roleCoreTracks: ['platform-sre'],
      relatedLabTrack: 'rust-go',
      relatedLabTab: 'memory',
    },
    {
      id: 'ch-3-2',
      actId: 'act-3',
      number: '3.2',
      title: 'Go Cloud-Native Engineering -- Interfaces, Explicit Errors, HTTP Timeouts & pprof',
      subtitle:
        'Implicit structural interfaces, %w error chains with errors.Is/As, typed-nil interface traps, http.Server timeouts, graceful shutdown & pprof',
      estimatedMinutes: 35,
      professions: ['systems', 'de'],
      intuition: {
        analogy:
          'A production Go service is like a hardened customs checkpoint: small consumer-owned badges decouple adapters, wrapped error stamps preserve the full audit trail, strict timers evict stalled visitors, and diagnostic cameras stay locked inside the staff-only room.',
        plainEnglish:
          'Accept small consumer-defined interfaces, wrap errors with `%w` for `errors.Is`/`errors.As`, always return untyped `nil` on success, harden `http.Server` with explicit timeouts plus `SIGTERM` graceful `Shutdown(ctx)`, and bind `pprof` strictly to loopback (`127.0.0.1:6060`).',
        keyTermIds: ['pprof', 'sigterm', 'hexagonal-architecture', 'p99-latency', 'gmp-scheduler'],
      },
      painFirst: {
        headline: 'Slowloris Clients Pin Open Sockets Forever, Rolling Deploys Drop Writes & Public pprof Leaks Heap Profiles',
        scenario:
          'A Go ingestion microservice crashes during Kubernetes rolling deploys because `http.Server` omits `ReadHeaderTimeout`/`IdleTimeout` and exits abruptly without `Shutdown(ctx)`. Meanwhile a helper returns a typed `var customErr *DbError = nil` as `error` (triggering `err != nil`), and someone mounted `net/http/pprof` onto the public `DefaultServeMux`.',
        failureCost:
          'Rolling K8s deploys trigger 502 errors and partial DB writes, Slowloris clients exhaust socket FDs, `%v` breaks structured error alerts, and public `pprof` exposes internal symbols and heap snapshots.',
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
            'Go treats errors as ordinary values rather than thrown exceptions. Wrap errors with `fmt.Errorf("flush batch %d: %w", id, err)` using `%w` (NOT `%v`, which flattens to plain text and breaks unwrapping!). Callers inspect sentinel values via `errors.Is(err, ErrRateLimited)` and extract structured driver errors via `var pgErr *PgError; if errors.As(err, &pgErr) { ... }`.',
            'Watch out for two classic traps: (1) Returning a typed `nil` pointer (`var e *MyErr = nil; return e`) into an `error` interface creates a `(type=*MyErr, val=nil)` fat pointer--so `err != nil` evaluates TRUE! Always `return nil` explicitly. (2) Calling `append()` on a sub-slice with spare capacity mutates the parent slice backing array unless capped with full slice syntax `a[0:2:2]`.',
          ],
          bullets: [
            'Deferred cleanup (`defer f.Close()`) evaluates arguments immediately and executes LIFO when the enclosing function returns--extract loop-body I/O into helper functions so `defer` does not hoard open file descriptors across 10,000 iterations.',
            'Write table-driven tests using `[]struct{ name string; ... }` + `t.Run(tc.name, ...)` so edge cases scale cleanly.',
          ],
          takeaway:
            'Wrap errors with `%w`, match with `errors.Is`/`errors.As`, always return untyped `nil` on success, and cap sub-slices with `s[lo:hi:hi]`.',
        },
        {
          heading: '3. Production `net/http.Server` Timeouts, Graceful Shutdown & `pprof` Profiling',
          paragraphs: [
            'Never ship bare `http.ListenAndServe(":8080", nil)` in production: Go default `http.Server` sets ZERO timeouts (allowing Slowloris attackers or stuck clients to hold connections forever) and uses the global `http.DefaultServeMux`, where blank-importing `_ "net/http/pprof"` silently exposes CPU/heap profiles on the public port!',
            'Always construct an explicit `http.Server` with `Handler: mux`, `ReadHeaderTimeout: 5 * time.Second`, `ReadTimeout`, `WriteTimeout`, and `IdleTimeout: 60 * time.Second`. Bind `signal.NotifyContext(context.Background(), syscall.SIGTERM, os.Interrupt)` to call `srv.Shutdown(shutdownCtx)` for zero-drop rolling deploys, and mount `pprof` handlers ONLY on an isolated loopback admin mux (`127.0.0.1:6060`) inspected via `go tool pprof`.',
          ],
          bullets: [
            'Always `defer cancel()` right after `context.WithTimeout` / `WithCancel` to release internal timer goroutines immediately.',
            'Inspect live CPU, heap allocations, and parked goroutine stacks during load tests with `go tool pprof -http=:9090 http://127.0.0.1:6060/debug/pprof/heap` (or `/goroutine?debug=2`).',
          ],
          takeaway:
            'Configure explicit `http.Server` timeouts + `srv.Shutdown(ctx)`, propagate `ctx` everywhere, and isolate `pprof` onto a loopback admin listener.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-3-2-go-ctx-errors',
          title: 'Go Context Cancellation, Consumer Interface & %w Error Wrapping Flow',
          subtitle:
            'Trace how bounded http.Server timeouts + SIGTERM cancel downstream adapters cleanly while %w preserves errors.Is/As',
          nodes: [
            {
              id: 'http-req',
              label: 'HTTP Server + Signal',
              sublabel: 'ReadHeaderTimeout + SIGTERM',
              lane: 1,
              badge: 'CTX ROOT',
              accent: 'blue',
              detail:
                'Enforces ReadHeaderTimeout/IdleTimeout, derives bounded request ctx, and listens for SIGTERM to invoke srv.Shutdown(shutdownCtx).',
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
                'Wraps root error with context using fmt.Errorf("...: %w", err) so handlers still match context.DeadlineExceeded or *PgError via errors.As.',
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
              title: 'Step 1: Timeout-Bounded Request Enters Consumer Interface',
              activeNodeIds: ['http-req', 'iface'],
              activeEdgeIndices: [0],
              caption:
                'Explicit `http.Server` enforces header/idle deadlines, derives `WithTimeout` ctx (`defer cancel()`), and calls a consumer-owned interface.',
            },
            {
              title: 'Step 2: Adapter Executes Context-Aware Work',
              activeNodeIds: ['iface', 'adapter'],
              activeEdgeIndices: [1],
              caption:
                'Concrete storage adapter watches `<-ctx.Done()` so dropped client connections stop DB work immediately.',
            },
            {
              title: 'Step 3: Failures Preserve Unwrap Chain via %w + errors.As',
              activeNodeIds: ['adapter', 'err-wrap'],
              activeEdgeIndices: [2],
              caption:
                'Calling layers add context using `%w`, allowing top-level middleware to extract `*PgError` (`errors.As`) or `ErrConflict` (`errors.Is`).',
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
          title: 'Typed-Nil Trap & Unbounded ListenAndServe vs `%w`/`errors.As` + Hardened `http.Server`',
          language: 'go',
          badLabel: 'Typed-nil + %v + zero HTTP timeouts + abrupt Exit',
          badCode: `func writeRow(ctx context.Context, id string) error {
    var dbErr *DbError = nil
    if id == "" {
        return fmt.Errorf("bad id: %v", ErrInvalid) // %v breaks errors.Is!
    }
    return dbErr // BUG: non-nil interface wrapping (*DbError)(nil)!
}

// Zero ReadHeaderTimeout / IdleTimeout + ignores SIGTERM!
log.Fatal(http.ListenAndServe(":8080", mux))`,
          goodLabel: 'Untyped nil, %w + errors.As, Server timeouts & graceful Shutdown(ctx)',
          goodCode: `func writeRow(ctx context.Context, id string) error {
    if id == "" {
        return fmt.Errorf("validate row: %w", ErrInvalid)
    }
    if err := persist(ctx, id); err != nil {
        return fmt.Errorf("persist %s: %w", id, err)
    }
    return nil // Untyped nil -> err == nil guaranteed
}

func isRetryablePg(err error) bool {
    var pgErr *PgError
    return errors.As(err, &pgErr) && pgErr.Code == "40001"
}

func serve(ctx context.Context, handler http.Handler) error {
    srv := &http.Server{
        Addr:              ":8080",
        Handler:           handler,
        ReadHeaderTimeout: 5 * time.Second,
        ReadTimeout:       15 * time.Second,
        WriteTimeout:      30 * time.Second,
        IdleTimeout:       60 * time.Second,
    }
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
            'Explicit `nil`, `%w` + `errors.As`, `http.Server` header/read/write/idle timeouts, and `srv.Shutdown(shutCtx)` prevent Slowloris socket leaks, typed-nil bugs, and 502 deploy drops.',
        },
        {
          title: 'Public `DefaultServeMux` pprof Exposure vs Isolated Localhost Admin Profiling',
          language: 'go',
          badLabel: 'Mounts pprof onto public DefaultServeMux on :8080',
          badCode: `import _ "net/http/pprof" // Registers /debug/pprof on http.DefaultServeMux!

func main() {
    http.HandleFunc("/ingest", handleIngest)
    log.Fatal(http.ListenAndServe(":8080", nil)) // Exposed publicly!
}`,
          goodLabel: 'Dedicated ServeMux + 127.0.0.1:6060 admin server + go tool pprof',
          goodCode: `import "net/http/pprof"

func startAdminPprof() *http.Server {
    adminMux := http.NewServeMux()
    adminMux.HandleFunc("/debug/pprof/", pprof.Index)
    adminMux.HandleFunc("/debug/pprof/profile", pprof.Profile)
    adminMux.HandleFunc("/debug/pprof/symbol", pprof.Symbol)
    adminMux.HandleFunc("/debug/pprof/trace", pprof.Trace)
    srv := &http.Server{
        Addr:              "127.0.0.1:6060", // Loopback-only!
        Handler:           adminMux,
        ReadHeaderTimeout: 5 * time.Second,
    }
    go func() { _ = srv.ListenAndServe() }()
    return srv
}
// Capture 15s CPU or live heap profile locally:
// go tool pprof -http=:9090 "http://127.0.0.1:6060/debug/pprof/profile?seconds=15"
// curl -s "http://127.0.0.1:6060/debug/pprof/goroutine?debug=2"`,
          explanation:
            'Using an explicit `http.NewServeMux()` for public traffic and binding `pprof` handlers solely on `127.0.0.1:6060` with `ReadHeaderTimeout` gives full CPU, alloc/heap, and goroutine stack visibility without leaking profiling endpoints publicly.',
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
          question: 'Why does returning `var myErr *StorageErr = nil; return myErr` from a `func() error` cause `if err != nil` to evaluate true?',
          options: [
            {
              id: 'a',
              label: 'Go runtime initializes nil typed pointers to sentinel address `0x1` until dereferenced explicitly.',
              explanation: 'Incorrect: nil pointers hold address zero; the interface type descriptor makes the value non-nil.',
            },
            {
              id: 'b',
              label: 'An interface equals nil only when both dynamic type and value are nil; here dynamic type is `*StorageErr`.',
              explanation:
                'Correct! The `(type, value)` interface pair holds `(*StorageErr, nil)`, so `err != nil` is true; always `return nil` explicitly.',
            },
            {
              id: 'c',
              label: 'Pointer receivers cannot implement Go `error` interfaces unless wrapped with `fmt.Errorf("%w", ...)`.',
              explanation: 'Incorrect: pointer receivers commonly implement `error` directly.',
            },
            {
              id: 'd',
              label: 'Go compiler heap-allocates a fresh zero-value `StorageErr{}` whenever a nil pointer crosses a return boundary.',
              explanation: 'Incorrect: no struct allocation happens when converting a nil pointer to an interface.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-3-2-2',
          question:
            'Look at this error-handling snippet. Why does `isSerializationConflict(err)` always return `false` even when Postgres raised SQLSTATE `40001`?',
          codeSnippet: `func saveLedger(ctx context.Context) error {
    if err := insertRow(ctx); err != nil {
        return fmt.Errorf("saveLedger failed: %v", err)
    }
    return nil
}

func isSerializationConflict(err error) bool {
    var pgErr *PgError
    return errors.As(err, &pgErr) && pgErr.Code == "40001"
}`,
          options: [
            {
              id: 'a',
              label: '`errors.As` only inspects custom interfaces and ignores pointer targets like `&pgErr`.',
              explanation: 'Incorrect: passing `&pgErr` (pointer to `*PgError`) is the exact required form for `errors.As`.',
            },
            {
              id: 'b',
              label: 'Go 1.22+ refuses to pass `ctx` cancellation errors into `fmt.Errorf` without `%+v`.',
              explanation: 'Incorrect: `%+v` is non-standard third-party formatting; `%w` is the standard unwrap verb.',
            },
            {
              id: 'c',
              label: '`%v` converts `err` into a flat plain string without `Unwrap()`, breaking `errors.As` / `errors.Is`; use `%w`.',
              explanation:
                'Correct! Only `%w` preserves the wrapped error chain so `errors.As` and `errors.Is` can inspect inner structured errors.',
            },
            {
              id: 'd',
              label: 'Returning `nil` on the happy path clears the `errors.As` type cache across goroutines.',
              explanation: 'Incorrect: returning `nil` has no interaction with unrelated failed error returns.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-3-2-3',
          question:
            'Why is running `http.ListenAndServe(":8080", nil)` alongside `_ "net/http/pprof"` dangerous for a production Go microservice?',
          codeSnippet: `import (
    "net/http"
    _ "net/http/pprof"
)
func main() {
    http.HandleFunc("/v1/events", ingestHandler)
    http.ListenAndServe(":8080", nil)
}`,
          options: [
            {
              id: 'a',
              label: 'It exposes `/debug/pprof` on the public port via `DefaultServeMux` and leaves server timeouts unset (Slowloris risk).',
              explanation:
                'Correct! Always pass an explicit `ServeMux` with `ReadHeaderTimeout`/`IdleTimeout` and mount `pprof` solely on a loopback/admin listener.',
            },
            {
              id: 'b',
              label: '`pprof` disables Go M:N goroutine preemption whenever an HTTP handler runs on `:8080`.',
              explanation: 'Incorrect: `pprof` samples runtime stacks without disabling goroutine scheduling.',
            },
            {
              id: 'c',
              label: '`http.ListenAndServe` automatically calls `srv.Shutdown` after 30 seconds if `Handler` is `nil`.',
              explanation: 'Incorrect: `ListenAndServe` runs forever without timeouts or automatic graceful shutdown.',
            },
            {
              id: 'd',
              label: 'Passing `nil` as handler causes `net/http` to reject all `POST` requests with HTTP 405.',
              explanation: 'Incorrect: `nil` delegates to `http.DefaultServeMux`, which serves `/v1/events` and `/debug/pprof/`.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-2-4',
          question: 'What happens if you place `defer file.Close()` inside a `for` loop opening 5,000 files within one Go function?',
          options: [
            {
              id: 'a',
              label: 'Go closes each file automatically at the end of every loop block iteration before opening the next.',
              explanation: 'Incorrect: `defer` is strictly function-scoped, not block-scoped.',
            },
            {
              id: 'b',
              label: 'The Go compiler rejects `defer` statements inside loop bodies at build time to stop descriptor leaks.',
              explanation: 'Incorrect: `defer` inside loops compiles cleanly without warnings.',
            },
            {
              id: 'c',
              label: 'Go executes `file.Close()` immediately upon reaching `defer` and passes the error silently to `recover()`.',
              explanation: 'Incorrect: only arguments to a deferred call evaluate immediately; execution waits until function return.',
            },
            {
              id: 'd',
              label: 'All 5,000 file descriptors remain open until the enclosing function returns, risking `EMFILE` exhaustion.',
              explanation:
                'Correct! Extract per-file processing into a helper function so `defer file.Close()` runs on every iteration.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-3-2-5',
          question:
            'Look at this sub-slice operation in Go. Why does appending to `batch` unexpectedly overwrite `raw[2]` in the caller slice?',
          codeSnippet: `raw := []int{10, 20, 30, 40}
batch := raw[0:2]
batch = append(batch, 99)`,
          options: [
            {
              id: 'a',
              label: 'Go slices copy values lazily only when passed over buffered channels.',
              explanation: 'Incorrect: channels do not trigger copy-on-write on shared backing arrays.',
            },
            {
              id: 'b',
              label: '`raw[0:2]` inherits `cap=4` from `raw`, so `append` writes `99` into `raw[2]`; cap capacity with `raw[0:2:2]`.',
              explanation:
                'Correct! Full slice expression `raw[0:2:2]` sets `len=2, cap=2`, forcing `append` to allocate a fresh backing array.',
            },
            {
              id: 'c',
              label: 'Appending to any slice shorter than 4 elements mutates element 2 as a stack optimization.',
              explanation: 'Incorrect: capacity bounds, not a magic 4-element rule, govern backing array reuse.',
            },
            {
              id: 'd',
              label: 'Slices with integer elements allocate in read-only spans unless initialized via `make([]int, 0, 2)`.',
              explanation: 'Incorrect: slice literals are writable; shared capacity caused the overwrite.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-go-04', 'fc-go-05', 'fc-go-06', 'fc-go-09'],
      relatedDrillIds: ['go-missing-ctx-done-leak'],
      relatedExercisePath: 'exercises/go',
      relatedDsaKatas: ['WeightedRouter', 'SlidingWindowRateLimiter'],
      roleCoreTracks: ['platform-sre'],
      relatedLabTrack: 'rust-go',
      relatedLabTab: 'go',
    },
    {
      id: 'ch-3-3',
      actId: 'act-3',
      number: '3.3',
      title: 'Go Concurrency -- GMP Scheduler, Buffered Channels, Worker Pools & `-race`',
      subtitle:
        'Work-stealing M:N scheduling, unbuffered deadlocks, ctx.Done leak prevention, errgroup.SetLimit & race detection',
      estimatedMinutes: 35,
      professions: ['systems', 'de'],
      intuition: {
        analogy:
          'Go GMP concurrency is like a busy kitchen with a bounded ticket rail: chefs steal tickets from idle stations without calling a manager, only the cashier closes the rail, and a cancellation bell clears every blocked cook immediately when an order times out.',
        plainEnglish:
          'Bound concurrency with `errgroup.WithContext` + `g.SetLimit(N)` or buffered channels for backpressure, let only producers close channels, guard every blocking channel operation with `<-ctx.Done()` to prevent goroutine leaks, and gate CI on `go test -race ./...`.',
        keyTermIds: ['gmp-scheduler', 'channel-backpressure', 'go-race-detector', 'deadlock', 'oom-killer'],
      },
      step1AnchorVisualId: 'struct-3-3-go-gmp-cancel',
      painFirst: {
        headline: 'All Goroutines Are Asleep Deadlock at Startup -- Followed by 14,000 Leaked Workers in Prod',
        scenario:
          'A team writes `jobs := make(chan Task); jobs <- t; go worker(jobs)`, panicking immediately in dev. After fixing ordering, they omit `<-ctx.Done()` inside a fan-out `select`--so every client timeout parks abandoned goroutines in memory forever until OOM, while an unprotected map write corrupts results intermittently.',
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
            'Cheap goroutines do NOT mean spawn 500,000 unconstrained goroutines at once--unbounded spawning exhausts memory and downstream connection pools.',
            'Always bound concurrency with a fixed worker pool or `errgroup.WithContext` + `g.SetLimit(N)`.',
          ],
          takeaway:
            'Go GMP lets thousands of I/O tasks share `GOMAXPROCS` cores cleanly, provided you bound active pool concurrency.',
        },
        {
          heading: '2. Channel Semantics, Producer-Only Close & Preventing Deadlocks/Leaks',
          paragraphs: [
            'An unbuffered channel (`make(chan T)`) performs a **synchronous rendezvous**: sender and receiver block until both meet simultaneously. Sending onto an unbuffered channel before starting a receiver goroutine immediately triggers `fatal error: all goroutines are asleep - deadlock!`. Buffered channels (`make(chan T, N)`) decouple bursty producers up to `N` slots, applying natural backpressure once full.',
            'Follow three strict channel laws: (1) **Only senders close channels**, never receivers (sending on a closed channel PANICS; reading from a closed channel returns zero-value with `ok=false`); (2) Wrap **every** blocking channel send/receive inside `select { case ch <- val: case <-ctx.Done(): return ctx.Err() }` so canceled contexts never leave goroutines parked forever; (3) Track **every** spawned goroutine (including producer goroutines and fan-in closer goroutines) via `errgroup.Wait()` or `sync.WaitGroup` so zero goroutines outlive the function on early return.',
          ],
          bullets: [
            'For indexed batch transformation (`[]Input` -> `[]Output`), `errgroup.WithContext(ctx)` + `g.SetLimit(workers)` writing to distinct `results[idx]` slots avoids channel-close races and shared map locks altogether.',
            'For unbounded streaming pipelines, track both producer and worker goroutines inside `errgroup`/`WaitGroup` and drain `results` cleanly.',
          ],
          takeaway:
            'Only producers close channels, `wg.Add` precedes `go func()`, and `errgroup.Wait()` ensures zero goroutines leak when contexts cancel.',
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
            'Build bounded fan-out/fan-in pools with `errgroup.SetLimit` or tracked `WaitGroup` pipelines and gate every commit on `go test -race ./...`.',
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
            'Trace jobs -> fixed N GMP workers -> WaitGroup-tracked drain with zero untracked goroutines',
          nodes: [
            {
              id: 'producer',
              label: 'Tracked Producer + gctx',
              sublabel: 'errgroup.WithContext',
              lane: 1,
              badge: 'ONLY CLOSER',
              accent: 'blue',
              detail:
                'Feeds jobs inside tracked goroutine with select { case jobs <- j: case <-gctx.Done(): }; solely responsible for close(jobs).',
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
              label: 'N GMP Workers / SetLimit',
              sublabel: 'g.SetLimit(N) or wg.Add(N)',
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
                'Every blocking send/receive selects on <-gctx.Done() so canceled workers and producers exit before Wait() returns.',
            },
            {
              id: 'fanin',
              label: 'Fan-In Drain & -race',
              sublabel: 'g.Wait() -> race-free out',
              lane: 0,
              badge: 'RACE CLEAN',
              accent: 'green',
              detail:
                'Drains results completely and waits for producer + all workers via g.Wait(); verified with `go test -race ./...`.',
            },
          ],
          edges: [
            { from: 'producer', to: 'jobs-ch', label: 'Send + close(jobs)', animated: true },
            { from: 'jobs-ch', to: 'workers', label: 'Range / consume', animated: true },
            { from: 'workers', to: 'fanin', label: 'Indexed slot / drained ch', animated: true },
            { from: 'workers', to: 'cancel', label: 'Error / Timeout exit', dashed: true },
            { from: 'producer', to: 'cancel', label: 'Stop feeding on cancel', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Bounded Workers Consume From Tracked Producer',
              activeNodeIds: ['producer', 'jobs-ch', 'workers'],
              activeEdgeIndices: [0, 1],
              caption:
                'Workers drain `jobs` concurrently while bounded buffer applies natural backpressure; `errgroup` tracks every spawned goroutine.',
            },
            {
              title: 'Step 2: Workers Write Disjoint Slots or Drained Channel',
              activeNodeIds: ['workers', 'fanin'],
              activeEdgeIndices: [2],
              caption:
                'Pre-allocated `results[idx]` slots or single-collector map assembly keep `go test -race` completely spotless.',
            },
            {
              title: 'Step 3: Cancellation Unblocks Senders via <-gctx.Done()',
              activeNodeIds: ['producer', 'workers', 'cancel'],
              activeEdgeIndices: [3, 4],
              caption:
                'On client cancel or worker error, `gctx.Done()` closes so blocked producers and workers exit cleanly without leaking goroutines.',
            },
            {
              title: 'Step 4: All Tracked Goroutines Complete Before Function Returns',
              activeNodeIds: ['workers', 'fanin'],
              activeEdgeIndices: [2],
              caption:
                'Coordinator waits for `g.Wait()` after draining/collecting outputs, guaranteeing `runtime.NumGoroutine()` returns to baseline.',
            },
          ],
        },
        {
          kind: 'structural-diagram',
          variant: 'timeline-lanes',
          id: 'struct-3-3-go-gmp-cancel',
          title: 'Go GMP Worker Pool & context.WithTimeout Cancellation vs Goroutine Leak',
          subtitle:
            'Compare a bounded errgroup pool honoring <-ctx.Done() against an unbuffered channel send that parks leaked goroutines forever after caller timeout.',
          presets: [
            {
              id: 'bounded-gmp-ctx-cancel',
              label: 'Bounded GMP Pool + context.WithTimeout Cancel',
              xAxisLabel: 'Execution Time (ms) -- errgroup.WithContext + g.SetLimit(2) ->',
              status: 'nominal',
              statusLabel: '0 Leaked Goroutines',
              caption:
                'Tracked producer and bounded GMP workers select on `<-gctx.Done()`. When the 50ms timeout fires, blocked sends unblock immediately, workers unwind cleanly, and `g.Wait()` returns with `runtime.NumGoroutine()` back at baseline.',
              lanes: [
                { id: 'lane-coord', label: 'Coordinator + Ctx' },
                { id: 'lane-prod', label: 'Producer G (jobs)' },
                { id: 'lane-p0', label: 'P0: Worker G1' },
                { id: 'lane-p1', label: 'P1: Worker G2' },
              ],
              events: [
                {
                  id: 'c-start',
                  laneIndex: 0,
                  label: 'WithTimeout(50ms)',
                  startPct: 2,
                  endPct: 26,
                  accent: 'blue',
                  detail:
                    'Derives g, gctx := errgroup.WithContext(ctx) with a 50ms deadline, buffered jobs channel (backpressure), and g.SetLimit(2).',
                },
                {
                  id: 'c-wait',
                  laneIndex: 0,
                  label: 'Wait -> 0 leaks',
                  startPct: 74,
                  endPct: 98,
                  accent: 'green',
                  detail:
                    'g.Wait() returns only after the tracked producer and all bounded workers finish unwinding; runtime.NumGoroutine() returns to baseline.',
                },
                {
                  id: 'p-feed',
                  laneIndex: 1,
                  label: 'Send jobs (buffered)',
                  startPct: 8,
                  endPct: 50,
                  accent: 'purple',
                  detail:
                    'Producer feeds buffered jobs chan inside select { case jobs <- j: case <-gctx.Done(): } while applying backpressure.',
                },
                {
                  id: 'p-close',
                  laneIndex: 1,
                  label: 'Done -> close()',
                  startPct: 52,
                  endPct: 76,
                  accent: 'green',
                  detail:
                    'Timeout closes gctx.Done(); producer exits select immediately, executes defer close(jobs) as sole closer, and returns cleanly.',
                },
                {
                  id: 'w1-run',
                  laneIndex: 2,
                  label: 'Job #1 -> Slot[0]',
                  startPct: 14,
                  endPct: 48,
                  accent: 'blue',
                  detail:
                    'Worker G1 on logical processor P0 processes Job #1 and writes to disjoint results[0] slot with zero shared-map races.',
                },
                {
                  id: 'w1-exit',
                  laneIndex: 2,
                  label: 'Cancel + Done',
                  startPct: 52,
                  endPct: 72,
                  accent: 'green',
                  detail:
                    'Worker G1 observes <-gctx.Done(), skips remaining work, and exits cleanly before g.Wait() finishes.',
                },
                {
                  id: 'w2-run',
                  laneIndex: 3,
                  label: 'Job #2 (slow RPC)',
                  startPct: 16,
                  endPct: 50,
                  accent: 'orange',
                  detail:
                    'Worker G2 on P1 parks on netpoller awaiting a slow upstream RPC without blocking OS thread M.',
                },
                {
                  id: 'w2-exit',
                  laneIndex: 3,
                  label: 'Abort + Done',
                  startPct: 52,
                  endPct: 72,
                  accent: 'green',
                  detail:
                    'Context deadline aborts the in-flight RPC; G2 exits via <-gctx.Done() instead of blocking on a result send.',
                },
              ],
              markers: [
                { id: 'm-timeout', label: '50ms ctx.Done()', atPct: 51, accent: 'orange' },
                { id: 'm-baseline', label: 'g.Wait() Clean', atPct: 85, accent: 'green' },
              ],
            },
            {
              id: 'unbuffered-goroutine-leak',
              label: 'Unbuffered Channel Goroutine Leak (Missing ctx.Done)',
              xAxisLabel: 'Execution Time (ms) -- Caller Times Out While Workers Stay Parked ->',
              status: 'critical',
              statusLabel: 'Leaked Gs -> Pod OOM',
              caption:
                'An unbuffered results channel without a `<-ctx.Done()` select branch leaves worker goroutines permanently parked in `chan send` after the caller returns on timeout. Repeated timeouts leak thousands of goroutines until cgroup OOM.',
              lanes: [
                { id: 'lane-caller', label: 'HTTP Handler' },
                { id: 'lane-ch', label: 'Unbuffered chan' },
                { id: 'lane-g1', label: 'Spawned G1' },
                { id: 'lane-g2', label: 'Spawned G2' },
              ],
              events: [
                {
                  id: 'h-spawn',
                  laneIndex: 0,
                  label: 'Spawn + wait 50ms',
                  startPct: 2,
                  endPct: 38,
                  accent: 'blue',
                  detail:
                    'Handler spawns untracked goroutines sending onto make(chan Res) (unbuffered) and selects against time.After(50ms).',
                },
                {
                  id: 'h-ret',
                  laneIndex: 0,
                  label: 'Return 504 Early',
                  startPct: 40,
                  endPct: 68,
                  accent: 'orange',
                  detail:
                    'Handler returns 504 Timeout and stops reading from the unbuffered channel without waiting for child goroutines.',
                },
                {
                  id: 'ch-open',
                  laneIndex: 1,
                  label: 'Waiting for receiver',
                  startPct: 6,
                  endPct: 38,
                  accent: 'purple',
                  detail:
                    'Unbuffered channel requires simultaneous rendezvous between sender and receiver.',
                },
                {
                  id: 'ch-orphan',
                  laneIndex: 1,
                  label: 'No Receiver Ever (Blocked)',
                  startPct: 40,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'Once the handler exits, nobody will ever receive from ch; GC cannot reclaim the channel or its blocked sender goroutines.',
                },
                {
                  id: 'g1-work',
                  laneIndex: 2,
                  label: 'Slow RPC (65ms)',
                  startPct: 6,
                  endPct: 48,
                  accent: 'yellow',
                  detail:
                    'G1 finishes its slow upstream RPC 15ms after the caller already timed out and returned.',
                },
                {
                  id: 'g1-leak',
                  laneIndex: 2,
                  label: 'LEAKED: ch <- res forever',
                  startPct: 50,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'Blocks forever on unbuffered send with no <-ctx.Done() escape; visible as parked chan send in /debug/pprof/goroutine.',
                },
                {
                  id: 'g2-work',
                  laneIndex: 3,
                  label: 'Slow RPC (80ms)',
                  startPct: 8,
                  endPct: 56,
                  accent: 'yellow',
                  detail:
                    'G2 finishes 30ms late and also blocks attempting to write into the abandoned unbuffered channel.',
                },
                {
                  id: 'g2-leak',
                  laneIndex: 3,
                  label: 'LEAKED: parked in heap',
                  startPct: 58,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'Each leaked goroutine retains its 2+ KB stack and captured payload buffers in RSS until the pod hits Exit 137 OOM.',
                },
              ],
              markers: [
                { id: 'm-504', label: 'Caller Exits (50ms)', atPct: 39, accent: 'orange' },
                { id: 'm-oom', label: '14k Gs Parked', atPct: 84, accent: 'red' },
              ],
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Unbuffered Deadlock + Leaked Map Race vs `errgroup.SetLimit` Zero-Leak Batch',
          language: 'go',
          badLabel: 'Deadlocks on main goroutine / leaks workers / shared map race',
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
          goodLabel: 'errgroup.WithContext + SetLimit(workers) + disjoint slice slots',
          goodCode: `func processAll(ctx context.Context, items []string, workers int) (map[string]int, error) {
    type entry struct { k string; n int }
    slots := make([]entry, len(items)) // Pre-allocated disjoint slots -> zero races!

    g, gctx := errgroup.WithContext(ctx)
    g.SetLimit(workers) // Caps concurrent goroutines cleanly without manual channel wiring

    for i, item := range items {
        i, item := i, item
        if err := gctx.Err(); err != nil {
            break
        }
        g.Go(func() error {
            n, err := computeWithCtx(gctx, item)
            if err != nil {
                return fmt.Errorf("item %s: %w", item, err)
            }
            slots[i] = entry{k: item, n: n} // Each goroutine writes ONLY slots[i]
            return nil
        })
    }
    if err := g.Wait(); err != nil {
        return nil, err // Zero untracked goroutines remain alive after Wait()!
    }
    out := make(map[string]int, len(items))
    for _, s := range slots {
        out[s.k] = s.n
    }
    return out, nil
}`,
          explanation:
            'For slice fan-out, `errgroup.WithContext(ctx)` + `g.SetLimit(workers)` writing to pre-allocated `slots[i]` eliminates untracked background goroutines, channel-close races, and mutex/map contention.',
        },
        {
          title: 'Untracked Streaming Channels vs Fully Tracked Producer + Worker Pipeline',
          language: 'go',
          badLabel: 'Untracked producer & closer goroutines can outlive function on error',
          badCode: `// Anti-pattern: spawning fire-and-forget go func() around jobs/results without Wait()
go func() {
    defer close(jobs)
    for item := range stream { jobs <- item } // Leaks if workers exit early without <-ctx.Done()!
}()`,
          goodLabel: 'Tracked producer + worker WaitGroup with <-gctx.Done() & full Wait()',
          goodCode: `func streamProcess(ctx context.Context, src <-chan string, workers int) ([]int, error) {
    g, gctx := errgroup.WithContext(ctx)
    jobs := make(chan string, workers*2)
    results := make(chan int, workers*2)

    // 1. Tracked producer: sole closer of jobs
    g.Go(func() error {
        defer close(jobs)
        for {
            select {
            case <-gctx.Done():
                return gctx.Err()
            case item, ok := <-src:
                if !ok {
                    return nil
                }
                select {
                case jobs <- item:
                case <-gctx.Done():
                    return gctx.Err()
                }
            }
        }
    })

    // 2. Tracked worker pool + tracked coordinator closing results
    var workerWg sync.WaitGroup
    for w := 0; w < workers; w++ {
        workerWg.Add(1)
        g.Go(func() error {
            defer workerWg.Done()
            for item := range jobs {
                val, err := transform(gctx, item)
                if err != nil {
                    return err
                }
                select {
                case results <- val:
                case <-gctx.Done():
                    return gctx.Err()
                }
            }
            return nil
        })
    }
    var closerWg sync.WaitGroup
    closerWg.Add(1)
    go func() { defer closerWg.Done(); workerWg.Wait(); close(results) }()

    var out []int
    for r := range results {
        out = append(out, r)
    }
    err := g.Wait()
    closerWg.Wait() // Guarantees ZERO goroutines survive return!
    return out, err
}`,
          explanation:
            'When streaming unknown-length inputs over channels, track BOTH the producer and workers inside `errgroup`, guard every channel op with `<-gctx.Done()`, wait for `closerWg.Wait()` + `g.Wait()`, and prove zero leaks via `runtime.NumGoroutine()`.',
        },
      ],
      internalsCallouts: [
        {
          title: 'How `go test -race` Finds Bugs Normal Tests Miss',
          summary: 'ThreadSanitizer dynamic happens-before analysis on Go memory accesses.',
          formula: 'go test -race -count=1 ./...\nDetects: Write/Write or Read/Write without synchronization edge (chan send->recv, Mutex Unlock->Lock, wg.Done->Wait)',
          deepDive: [
            '`-race` adds ~2-5x CPU and ~5-10x RAM overhead during test execution--ideal for CI, never compiled into latency-critical prod binaries.',
            'Remember: passing a pointer over a channel only stays race-free if the sender stops touching the pointed memory after sending!',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-3-3-1',
          question: 'What happens at runtime if two competing worker goroutines both try to call `close(results)` when they finish?',
          options: [
            {
              id: 'a',
              label: 'Go ignores redundant `close()` calls silently unless `-race` instrumentation is enabled during tests.',
              explanation: 'Incorrect: closing an already closed channel panics immediately in normal production builds too.',
            },
            {
              id: 'b',
              label: 'The second `close(results)` converts the buffered channel into an unbuffered synchronous channel.',
              explanation: 'Incorrect: channel capacity is fixed at `make(chan T, cap)` and never changes.',
            },
            {
              id: 'c',
              label: 'The second `close(results)` triggers an immediate runtime panic (`close of closed channel`).',
              explanation:
                'Correct! Only the single sender or a single coordinator after `workerWg.Wait()` should ever close a channel.',
            },
            {
              id: 'd',
              label: 'Any unread elements buffered in `results` are wiped automatically before `range results` sees them.',
              explanation: 'Incorrect: valid closes preserve buffered items for receivers, whereas a duplicate close panics.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-3-3-2',
          question:
            'Inspect this Go worker code. Why does canceling `ctx` on client timeout leak goroutines in memory even after `stream` returns?',
          codeSnippet: `go func() {
    for _, job := range jobs {
        res, err := doWork(ctx, job)
        if err != nil {
            return
        }
        results <- res
    }
}()`,
          options: [
            {
              id: 'a',
              label: 'If the caller stopped draining `results`, `results <- res` parks forever without `select` on `<-ctx.Done()`.',
              explanation:
                'Correct! Go never garbage-collects goroutines blocked on channel sends; wrap channel ops in `select { case results <- res: case <-ctx.Done(): return }`.',
            },
            {
              id: 'b',
              label: 'Go forbids channel send operations inside `for ... range` loops unless the slice length exceeds `GOMAXPROCS`.',
              explanation: 'Incorrect: bare channel sends inside loops compile cleanly, which is why goroutine leaks slip into production.',
            },
            {
              id: 'c',
              label: 'Buffered channels drop values randomly whenever `doWork` runs across multiple P logical processors.',
              explanation: 'Incorrect: Go channels guarantee FIFO delivery without silent drops.',
            },
            {
              id: 'd',
              label: 'The Go GMP scheduler converts canceled contexts into `SIGKILL` signals unless `sync.WaitGroup` owns the slice.',
              explanation: 'Incorrect: `context.Cancel` simply closes `ctx.Done()` cooperatively without signals.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-3-3',
          question:
            'Why does calling `wg.Add(1)` INSIDE `go func() { wg.Add(1); defer wg.Done() ... }()` cause intermittent test failures and `-race` errors?',
          codeSnippet: `var wg sync.WaitGroup
for _, item := range items {
    go func(it string) {
        wg.Add(1)
        defer wg.Done()
        handle(it)
    }(item)
}
wg.Wait()`,
          options: [
            {
              id: 'a',
              label: '`sync.WaitGroup` locks out anonymous closures unless declared as named top-level package functions.',
              explanation: 'Incorrect: `WaitGroup` uses atomic counters and has no knowledge of caller closures.',
            },
            {
              id: 'b',
              label: '`defer wg.Done()` increments the counter instead of decrementing it when the worker exits.',
              explanation: 'Incorrect: `wg.Done()` decrements the WaitGroup counter by 1.',
            },
            {
              id: 'c',
              label: 'WaitGroups require `runtime.GOMAXPROCS(1)` when spawned inside tight loops over slices.',
              explanation: 'Incorrect: `WaitGroup` is safe across arbitrary `GOMAXPROCS` cores when `Add` precedes `go`.',
            },
            {
              id: 'd',
              label: '`wg.Wait()` can return zero before the child goroutine even starts running `wg.Add(1)`.',
              explanation:
                'Correct! Always invoke `wg.Add(1)` synchronously in the parent goroutine immediately before `go func()`.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-3-3-4',
          question:
            'When building a bounded fan-out transformation over a known slice `items []string` in Go, why is `errgroup.WithContext` + `g.SetLimit(N)` writing into `slots[i]` preferred over manual shared maps?',
          options: [
            {
              id: 'a',
              label: 'Writing into `slots[i]` allows `go test -race` to disable atomic memory instrumentation automatically.',
              explanation: 'Incorrect: `-race` still instruments every access and verifies disjoint slots are genuinely race-free.',
            },
            {
              id: 'b',
              label: 'Each worker owns `slots[i]` (zero races), `SetLimit` bounds concurrency, and `g.Wait()` drains all workers.',
              explanation:
                'Correct! Disjoint slot writes eliminate mutex/map races while `errgroup` bounds concurrency and tracks worker shutdown.',
            },
            {
              id: 'c',
              label: 'Pre-allocated Go slices `[]entry` automatically share lock-free hash buckets across all goroutines for arbitrary string keys.',
              explanation: 'Incorrect: slices are indexed by integer `i`, not hashed by string keys; disjoint index `i` prevents races.',
            },
            {
              id: 'd',
              label: '`g.SetLimit(N)` forces Go GMP scheduler to spawn exactly `N` dedicated OS kernel threads pinned 1:1 to each goroutine.',
              explanation: 'Incorrect: `SetLimit` bounds concurrent goroutines while GMP continues multiplexing them over `GOMAXPROCS` threads.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-3-3-5',
          question: 'Why do production Go teams run `go test -race -count=1 ./...` in CI even when standard `go test ./...` passes?',
          options: [
            {
              id: 'a',
              label: 'Normal `go test` caches stale test binaries across commits unless `-race` bypasses the Go test runner.',
              explanation: 'Incorrect: `-count=1` disables test result caching, whereas `-race` enables ThreadSanitizer data-race detection.',
            },
            {
              id: 'b',
              label: '`-race` strips unused `pprof` symbols from release binaries while reducing container RSS by half.',
              explanation: 'Incorrect: `-race` adds 2-5x CPU and 5-10x RAM instrumentation overhead for tests and should not ship in release binaries.',
            },
            {
              id: 'c',
              label: '`-race` checks happens-before accesses dynamically to catch concurrent map/pointer races normal runs miss.',
              explanation:
                'Correct! Data races depend on OS scheduling interleavings and often hide during uninstrumented test runs.',
            },
            {
              id: 'd',
              label: '`-race` automatically injects `<-ctx.Done()` branches into unguarded channel sends during compilation.',
              explanation: 'Incorrect: `-race` detects memory races dynamically and never rewrites channel `select` logic.',
            },
          ],
          correctOptionId: 'c',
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
      relatedDsaKatas: ['CircularRingBuffer', 'detect_deadlock_wait_graph'],
      roleCoreTracks: ['platform-sre'],
      relatedLabTrack: 'rust-go',
      relatedLabTab: 'go',
    },
    {
      id: 'ch-3-4',
      actId: 'act-3',
      number: '3.4',
      title: 'Rust Ownership, Borrowing, Traits, Serde Zero-Copy & Explicit Errors',
      subtitle:
        'Stack vs heap moves, std::thread::scope, NLL borrow rules, impl vs dyn Trait, thiserror, #[serde(borrow)] & zero-cost iterators',
      estimatedMinutes: 35,
      professions: ['systems', 'de', 'mlops'],
      intuition: {
        analogy:
          'Rust ownership works like a strict library checkout desk: any number of readers can hold reference passes at once, or one editor can check out the exclusive editing pen, and the moment the final borrower sets the book down the desk frees it with zero cleanup crew pauses.',
        plainEnglish:
          'Enforce Aliasing XOR Mutability (`&T` vs `&mut T`) with Non-Lexical Lifetimes, share stack slices across threads zero-copy via `std::thread::scope`, propagate typed `thiserror` `Result` enums with `?`, and borrow input slices via `#[serde(borrow)]` + `Cow<\'a, str>`.',
        keyTermIds: ['rust-ownership', 'serde', 'adt', 'p99-latency'],
      },
      painFirst: {
        headline: 'Fighting `E0382` UseAfterMove & `E0502` MutWhileShared Without Reflexive `.clone()` or Heap Copies',
        scenario:
          'A developer porting a Python log aggregator to Rust gets hit by `error[E0382]: use of moved value: prefix` inside a loop and `E0502: cannot borrow as mutable because it is also borrowed as immutable`. Panicking, they scatter `.to_vec()`, `.clone()`, and `.unwrap()` everywhere--destroying zero-copy performance and crashing on the first bad input row.',
        failureCost:
          'Excessive `.clone()` and owned `String` allocations erase Rust memory advantage, `.unwrap()` turns malformed input into worker panics, and dynamic dispatch overhead creeps into hot loops.',
      },
      sections: [
        {
          heading: '1. Stack vs Heap Moves (`Copy` vs `Drop`), `E0382` & `std::thread::scope`',
          paragraphs: [
            'Every value in Rust has one owner, and when that owner leaves scope, `Drop` frees its resources deterministically. Stack-only scalar types (`i32`, `f64`, `bool`, shared `&T`) implement `Copy`, so assignment makes a cheap bitwise copy leaving the original binding valid.',
            'Heap-owning types (`String`, `Vec<T>`, `File`) implement `Drop` and CANNOT implement `Copy` (otherwise two variables would double-free the same heap pointer). Assigning or capturing a `String` inside an unconstrained `std::thread::spawn(move || ...)` transfers ownership (`Move`), triggering **`error[E0382]: use of moved value`**. Instead of cloning vectors via `.to_vec()` or wrapping read-only batch slices in `Arc`, use **`std::thread::scope`** whenever worker threads finish before returning--scoped threads guarantee joins before stack frames exit, so threads borrow `&[String]` and `&str` directly with zero allocations!',
          ],
          bullets: [
            'Accept `&str` and `&[T]` in function arguments instead of `&String` or `&Vec<T>`--zero-copy slices work for literals, Strings, and sub-slices alike.',
            'Reserve `Arc<T>` for detached background/Tokio tasks outliving the spawning stack frame; prefer `std::thread::scope` for bounded fork-join CPU batches.',
          ],
          takeaway:
            'Borrow `&str`/`&[T]` for reads, use `std::thread::scope` to share stack borrows across threads without `.to_vec()` clones, and reserve `Arc<T>` for detached lifetimes.',
        },
        {
          heading: '2. Aliasing XOR Mutability (`E0499` / `E0502`) & Non-Lexical Lifetimes (NLL)',
          paragraphs: [
            'Rust enforces one golden invariant at compile time to eliminate data races and iterator invalidation: at any point, a value may have **either** any number of shared immutable borrows (`&T`) **or** exactly one exclusive mutable borrow (`&mut T`), never both simultaneously.',
            'Holding two active `&mut` borrows triggers **`E0499`**; requesting `&mut` while an earlier `&` borrow is still live triggers **`E0502`** (for example, holding `let first = &vec[0]` across `vec.push(x)`, which could reallocate `vec`s heap buffer and dangle `first`!). Fortunately, **Non-Lexical Lifetimes (NLL)** end a borrow immediately at its **last actual use**, not at the closing curly brace `}`. Explicit lifetime annotations like `fn pick<\'a>(x: &\'a str, y: &\'a str) -> &\'a str` do NOT extend lifetimes--they merely tell the compiler the returned slice cannot outlive the shorter input.',
          ],
          bullets: [
            'NLL only ends borrows early--`Drop` destructors (like `MutexGuard` locks or `File` handles) still run at closing `}` unless placed in an inner `{ ... }` block or `drop(guard)`.',
            'Never try to return `&local_string` from a function; transfer owned `String` instead.',
          ],
          takeaway:
            'Aliasing XOR Mutability protects against dangling pointers and iterator invalidation at zero runtime cost; NLL ends borrows as soon as you stop reading them.',
        },
        {
          heading: '3. Traits (`impl Trait` vs `dyn Trait`), `thiserror` & `#[serde(borrow)]` Zero-Copy',
          paragraphs: [
            'Rust polymorphism splits cleanly into **static dispatch** (`fn parse<S: Sink>(s: &S)` / `impl Sink`, monomorphized at compile time so LLVM inlines hot calls with zero vtable indirection) vs **dynamic dispatch** (`&dyn Sink` / `Box<dyn Sink>`, useful at plugin/heterogeneous boundary collections where a tiny vtable pointer trade-off avoids code bloat).',
            'For data parsing and errors: define typed error enums with `thiserror` (`#[derive(Debug, thiserror::Error)]` + `#[from]`) propagated cleanly via `?` (zero `.unwrap()` on untrusted inputs), and annotate Serde structs with **`#[serde(borrow)]`** + `Cow<\'a, str>` or `&\'a str` so unescaped JSON/CSV string fields slice directly into the raw input buffer with zero heap allocations.',
          ],
          bullets: [
            'Use `.ok_or_else(|| DomainError::MissingField("id"))?` to turn `Option` into typed `Result` cleanly.',
            'With `#[serde(borrow)]`, `Cow<\'a, str>` stays `Borrowed(&\'a str)` when JSON strings have no escape sequences and allocates `Owned(String)` only when needed.',
          ],
          takeaway:
            'Use `impl Trait` on hot paths, `dyn Trait` for runtime plugin boundaries, `thiserror` + `?` for errors, and `#[serde(borrow)]` with `Cow` for zero-copy parsing.',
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
                'Single contiguous heap block. Reallocating during push invalidates old pointers--which is why E0502 blocks aliasing!',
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
                'Functions inspect `&[Record]` or `std::thread::scope` threads borrow `&[T]` zero-copy; E0502 blocks `&mut` while `&` is still read later.',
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
          title: 'Loop `E0382` Move + `.clone()`/`.unwrap()` vs `std::thread::scope` Zero-Clone Borrows + `?`',
          language: 'rust',
          badLabel: 'E0382 moves sink_prefix, unnecessary .to_vec() clones & .unwrap() panics',
          badCode: `fn dispatch(batches: Vec<String>, sink_prefix: String) {
    for (idx, line) in batches.into_iter().enumerate() {
        let amt: i64 = line.trim().parse().unwrap(); // Panics worker!
        std::thread::spawn(move || {
            println!("{}/part-{}: {}", sink_prefix, idx, amt); // E0382!
        });
    }
}`,
          goodLabel: 'std::thread::scope borrows &str / &[String] zero-copy + typed thiserror Result',
          goodCode: `use thiserror::Error;

#[derive(Debug, Error)]
enum ParseErr {
    #[error("invalid integer amount: {0}")]
    BadAmount(#[from] std::num::ParseIntError),
}

fn parse_amount(line: &str) -> Result<i64, ParseErr> {
    Ok(line.trim().parse::<i64>()?) // Zero-copy &str borrow + ?
}

fn dispatch(batches: &[String], sink_prefix: &str) -> Result<(), ParseErr> {
    let parsed: Vec<i64> = batches.iter().map(|s| parse_amount(s)).collect::<Result<_, _>>()?;
    std::thread::scope(|scope| {
        for (idx, chunk) in parsed.chunks(256).enumerate() {
            // Borrows sink_prefix (&str) & chunk (&[i64]) with ZERO cloning!
            scope.spawn(move || {
                let sum: i64 = chunk.iter().sum();
                println!("{}/part-{}: {}", sink_prefix, idx, sum);
            });
        }
    }); // All scoped threads automatically join here before borrows expire!
    Ok(())
}`,
          explanation:
            '`std::thread::scope` joins every child thread before exiting the closure, proving to `rustc` that borrowing `&str` and `&[i64]` directly across worker threads is 100% memory-safe without `.to_vec()` or `Arc` allocations.',
        },
        {
          title: 'Owned Serde Allocations & `dyn` Hot Loops vs `#[serde(borrow)]` & `impl Trait`',
          language: 'rust',
          badLabel: 'Allocates String per JSON field + unnecessary Box<dyn> per row',
          badCode: `#[derive(Deserialize)]
struct RawOrder {
    order_id: String,   // Heap allocation on every single message!
    currency: String,
}

fn apply_all(rules: &[Box<dyn Rule>], order: &RawOrder) -> bool {
    rules.iter().all(|r| r.check(order))
}`,
          goodLabel: '#[serde(borrow)] Cow<\'a, str> zero-copy + static dispatch impl Rule',
          goodCode: `use std::borrow::Cow;
use serde::Deserialize;

#[derive(Deserialize)]
struct RawOrder<'a> {
    #[serde(borrow)]
    order_id: Cow<'a, str>, // Zero-copy slice into raw JSON buffer when unescaped!
    #[serde(borrow)]
    currency: &'a str,      // Direct pointer slice when guaranteed unescaped
}

trait Rule {
    fn check(&self, order: &RawOrder<'_>) -> bool;
}

// Monomorphized static dispatch: compiler inlines check() inside tight loops
fn apply_rule<R: Rule>(rule: &R, orders: &[RawOrder<'_>]) -> usize {
    orders.iter().filter(|o| rule.check(o)).count()
}`,
          explanation:
            '`#[serde(borrow)]` with `Cow<\'a, str>` / `&\'a str` eliminates millions of per-field heap allocations when parsing JSON/NDJSON buffers, while generic `R: Rule` (`impl Trait`) lets LLVM inline tight predicate loops.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Borrow Checker Error Decoder (`E0382`, `E0499`, `E0502`) & Static vs Dynamic Dispatch',
          summary: 'Fast mental checklist whenever `rustc` rejects your borrow or you pick `impl` vs `dyn` traits.',
          formula:
            'E0382 = Use of moved value         -> Borrow (&T), use std::thread::scope, or Arc::clone\nE0499 = Second &mut T while active -> Split scopes, split_at_mut, or finish 1st writer\nE0502 = &mut T while &T still live -> Finish reading &T before &mut T (NLL handles rest)',
          deepDive: [
            'Check whether a `Drop` guard (`let guard = lock.lock()`) lives until `}` even though you stopped using it--wrap locks in `{ ... }` or call `drop(guard)`.',
            'When mutating two disjoint halves of one slice simultaneously, use `slice.split_at_mut(mid)`--the standard library proves disjointness once so callers stay 100% safe.',
            'Choose generic `impl Trait` for hot inner loops (monomorphization + inlining) and `&dyn Trait` / `Box<dyn Trait>` when storing heterogeneous implementations in a single `Vec`.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-3-4-1',
          question:
            'Inspect this Rust snippet. Why does `rustc` reject it with `error[E0502]: cannot borrow nums as mutable because it is also borrowed as immutable`?',
          codeSnippet: `let mut nums = vec![10, 20, 30];
let first = &nums[0];
nums.push(42);
println!("{}", first);`,
          options: [
            {
              id: 'a',
              label: '`nums.push(42)` may reallocate the heap buffer while `&nums[0]` is still live later.',
              explanation:
                'Correct! Holding `&nums[0]` across a potential reallocation would cause use-after-free in C++; move `println!` before `push` so NLL ends `first`.',
            },
            {
              id: 'b',
              label: '`Vec<i32>` elements do not implement `Copy` unless wrapped inside `Arc<Mutex<i32>>`.',
              explanation: 'Incorrect: `i32` is `Copy`; creating `&nums[0]` explicitly takes an immutable slice borrow.',
            },
            {
              id: 'c',
              label: '`println!` moves ownership of `first` out of `nums` before `nums` leaves scope.',
              explanation: 'Incorrect: `println!` only borrows arguments immutably.',
            },
            {
              id: 'd',
              label: 'Rust forbids pushing elements onto any `Vec` initialized via the `vec!` macro.',
              explanation: 'Incorrect: `let mut nums = vec![...]` supports `push` once all prior borrows finish.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-4-2',
          question: 'What does Non-Lexical Lifetimes (NLL) change versus strict lexical `{ ... }` block scoping?',
          options: [
            {
              id: 'a',
              label: 'NLL enables a background tracing collector in `rustc` binaries to release cyclic `Rc` handles dynamically.',
              explanation: 'Incorrect: Rust remains 100% GC-free; NLL is purely a compile-time borrow-analysis improvement.',
            },
            {
              id: 'b',
              label: 'NLL drops `std::sync::MutexGuard` values automatically mid-block immediately after their last field read.',
              explanation: 'Incorrect: `Drop` destructors still wait until closing `}`; only reference borrow lifetimes shrink under NLL.',
            },
            {
              id: 'c',
              label: 'NLL removes the need for explicit `<\'a>` lifetime parameters on any struct storing `&str` slices.',
              explanation: 'Incorrect: struct definitions containing references still require explicit lifetime parameters.',
            },
            {
              id: 'd',
              label: 'Reference borrows end at their last use, while `Drop` destructors still run at `}`.',
              explanation:
                'Correct! NLL shrinks reference borrow spans to last use while preserving deterministic `Drop` semantics at closing braces.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-3-4-3',
          question:
            'Look at this parallel batch processor. Why does `std::thread::scope` compile cleanly without `.to_vec()` or `Arc` cloning?',
          codeSnippet: `fn score_chunks(rows: &[String], prefix: &str) {
    std::thread::scope(|s| {
        for chunk in rows.chunks(100) {
            s.spawn(move || process(prefix, chunk));
        }
    });
}`,
          options: [
            {
              id: 'a',
              label: '`std::thread::scope` automatically converts borrowed `&str` and `&[String]` slices into `\'static` leaked allocations.',
              explanation: 'Incorrect: no heap leaking or allocation happens; borrows stay anchored to the enclosing stack frame.',
            },
            {
              id: 'b',
              label: 'The scope joins all threads before exit, proving `&str` and `&[String]` outlive every worker.',
              explanation:
                'Correct! Scoped threads eliminate the `\'static` requirement of `std::thread::spawn`, letting threads borrow stack/caller slices zero-copy.',
            },
            {
              id: 'c',
              label: '`s.spawn` executes callbacks synchronously on the main thread sequentially rather than using OS threads.',
              explanation: 'Incorrect: `s.spawn` launches real concurrent OS threads and joins them all at the end of `thread::scope`.',
            },
            {
              id: 'd',
              label: 'Adding `move` on the closure tells Rust to ignore `E0382` move checks inside `for` loops.',
              explanation: 'Incorrect: `move` moves the `&str` / `&[String]` copy references into each thread closure while checking lifetimes strictly.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-3-4-4',
          question: 'When parsing millions of JSON records per second with Serde, what benefit does `#[serde(borrow)]` with `Cow<\'a, str>` provide over owned `String` fields?',
          options: [
            {
              id: 'a',
              label: 'It executes Serde JSON parsing inside Python `asyncio` threads without holding the CPython GIL.',
              explanation: 'Incorrect: `#[serde(borrow)]` is a Rust zero-copy lifetime optimization independent of Python.',
            },
            {
              id: 'b',
              label: 'It forces `serde_json` to bypass UTF-8 validation on incoming JSON byte slices.',
              explanation: 'Incorrect: `serde_json` still validates UTF-8 strictly when producing `&\'a str` / `Cow<\'a, str>`.',
            },
            {
              id: 'c',
              label: 'Unescaped strings slice the input buffer zero-copy, allocating only on escapes.',
              explanation:
                'Correct! `Cow<\'a, str>` avoids millions of heap `malloc`/`free` calls while handling escaped strings safely.',
            },
            {
              id: 'd',
              label: 'It converts `thiserror` error variants into dynamic trait objects automatically to shrink binary size.',
              explanation: 'Incorrect: `#[serde(borrow)]` controls field lifetime borrowing, unrelated to `thiserror` dispatch.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-3-4-5',
          question: 'Compare `fn run<T: Processor>(p: &T)` (`impl Processor`) vs `fn run(p: &dyn Processor)` in Rust.',
          options: [
            {
              id: 'a',
              label: '`impl Processor` invokes methods through a heap-allocated vtable while `&dyn Processor` always forces static inlining.',
              explanation: 'Incorrect: exact opposite--generic `impl` uses static monomorphization, while `&dyn` uses a vtable.',
            },
            {
              id: 'b',
              label: '`&dyn Processor` cannot be stored inside a `Vec`, whereas `Vec<impl Processor>` holds mixed concrete types together.',
              explanation: 'Incorrect: a `Vec<Box<dyn Processor>>` holds mixed concrete types, whereas generics require one concrete type per `Vec`.',
            },
            {
              id: 'c',
              label: 'Both produce identical machine code and runtime assembly whenever compiled with `--release`.',
              explanation: 'Incorrect: monomorphized generics inline directly per concrete type, while `dyn` performs indirect vtable calls.',
            },
            {
              id: 'd',
              label: '`impl Trait` monomorphizes for inlining; `dyn Trait` uses a vtable for mixed runtime types.',
              explanation:
                'Correct! Pick static dispatch (`impl Trait` / generics) on hot kernels and `&dyn Trait` / `Box<dyn Trait>` for heterogeneous plugin lists.',
            },
          ],
          correctOptionId: 'd',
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
      relatedDsaKatas: ['PrefixRouteTrie', 'SimpleBloomFilter'],
      roleCoreTracks: ['platform-sre'],
      relatedLabTrack: 'rust-go',
      relatedLabTab: 'rust',
    },
    {
      id: 'ch-3-5',
      actId: 'act-3',
      number: '3.5',
      title: 'Async Rust (Tokio) & High-Throughput Arrow / Polars / PyO3 Extensions',
      subtitle:
        'Work-stealing Send futures, MutexGuard across .await, tokio::select! cancel safety, PyO3 0.26+ py.detach & zero-copy Arrow',
      estimatedMinutes: 35,
      professions: ['systems', 'de', 'mlops', 'genai'],
      intuition: {
        analogy:
          'Tokio async workers are like express checkout cashiers who only scan fast barcodes and step aside whenever a customer waits on a bank check; anyone who starts packing heavy crates at the register freezes the whole lane unless sent to the spawn_blocking backroom.',
        plainEnglish:
          'Keep Tokio futures `Send` by dropping `std::sync::MutexGuard` before `.await`, offload blocking CPU or file work to `spawn_blocking`, use cancel-safe primitives inside `tokio::select!`, and release the CPython GIL in PyO3 (`py.detach`) over zero-copy Apache Arrow slices.',
        keyTermIds: ['tokio', 'pyo3', 'apache-arrow', 'polars', 'rust-ownership', 'channel-backpressure'],
      },
      step1AnchorVisualId: 'struct-3-5-tokio-blocking',
      painFirst: {
        headline: 'Holding `MutexGuard` Across `.await` Deadlocks Tokio, `select!` Drops Partial Lines & PyO3 Freezes FastAPI',
        scenario:
          'An async Rust service grabs `let mut cache = state.lock().unwrap();` and awaits Redis while holding the guard, then calls `reader.read_line(&mut buf)` inside a `tokio::select!` loop--silently dropping partial stream lines when a timer fires. Meanwhile a Rust PyO3 extension keeps Python GIL locked during a 400ms crunch, stalling FastAPI health checks.',
        failureCost:
          'Async worker threads wedge under load, non-cancel-safe `select!` branches corrupt frame boundaries, and Kubernetes probes fail when Python asyncio stalls behind an unreleased GIL.',
      },
      sections: [
        {
          heading: '1. Tokio `Send` Futures, `MutexGuard` Across `.await` & `tokio::select!` Cancellation Safety',
          paragraphs: [
            'Tokio executes async futures as state machines that can suspend at any `.await` and resume on a **different** OS worker thread via work stealing. Consequently, `tokio::spawn` requires the entire generated future--including every local variable kept alive across an `.await`--to implement `Send`. `std::sync::MutexGuard` is `!Send` and blocks OS threads: holding it across `.await` fails compilation (or deadlocks single-threaded runtimes). Always drop sync locks inside `{ ... }` BEFORE `.await`, or isolate mutable state inside a single-task `tokio::sync::mpsc` actor.',
            'Equally subtle is **`tokio::select!` cancellation safety**: when one branch of `select!` completes inside a loop, Tokio **drops** the other in-progress branch futures immediately! Polling a non-cancel-safe future like `tokio::io::AsyncBufReadExt::read_line(&mut buf)` directly in a `select!` branch throws away partially read bytes whenever the competing timer or shutdown branch wins. Use strictly cancel-safe primitives (`mpsc::Receiver::recv`, `tokio_util::codec::Framed::next`, `Notify::notified`) inside `select!`, or construct and `tokio::pin!` stateful futures *outside* the loop.',
          ],
          bullets: [
            'For short in-memory HashMap/counter updates (nanoseconds, zero `.await` inside), a tightly scoped `std::sync::Mutex` is faster than `tokio::sync::Mutex`.',
            'Putting `Rc<T>` or `RefCell<T>` across an `.await` also makes the future `!Send`; use `Arc<T>` for shared thread-safe handles.',
          ],
          takeaway:
            'Drop sync locks before `.await`, and only put cancel-safe futures (or futures pinned outside the loop) inside `tokio::select!` branches.',
        },
        {
          heading: '2. Releasing the CPython GIL Inside PyO3 0.26+ (`py.detach`)',
          paragraphs: [
            'When Python calls a Rust `#[pyfunction]` via **PyO3**, Rust enters with a `py: Python<\'py>` token proving the calling thread holds the CPython GIL. Keeping `py` locked across 200ms of CPU or Tokio work stalls every sibling Python thread and `asyncio` event loop.',
            'In modern PyO3 (0.26+), borrow slice views (`PyReadonlyArray1` / `&[i64]`) or extract owned Rust structs first, then wrap heavy computation inside **`py.detach(|| { ... })`** (which checks Rust `Send` bounds, releases the GIL temporarily, runs pure Rust/`std::thread::scope`/Rayon/Tokio across all cores without `.to_vec()` clones, and re-acquires the GIL safely upon return).',
          ],
          bullets: [
            'Never re-acquire the GIL inside tight inner Rust loops (`Python::attach` per row); process whole slices or Arrow batches outside the GIL.',
            'Bridge Tokio inside PyO3 using a shared `OnceLock<tokio::runtime::Runtime>` rather than constructing a fresh runtime per Python call.',
          ],
          takeaway:
            'Borrow `&[T]` / Arrow slices up front, release the GIL via `py.detach`, and run `std::thread::scope` or Rayon across all cores with zero copies.',
        },
        {
          heading: '3. Zero-Copy Apache Arrow Buffers & Custom Polars Expressions',
          paragraphs: [
            'Moving 10 million rows between Python, Polars, DuckDB, and custom Rust kernels by converting to Python lists/dicts destroys CPU caches. Instead, the **Apache Arrow C Data Interface** (`FFI_ArrowArray`, `FFI_ArrowSchema`, PyCapsules `__arrow_c_array__`) shares immutable columnar buffers in place across language boundaries with zero bytes copied.',
            'Even better, Polars plugins (`pyo3-polars`) receive Arrow `Series`/`ChunkedArray` chunks straight from the Polars engine, run vectorized Rust kernels with the GIL already detached, and emit zero-copy Arrow outputs back into lazy query plans.',
          ],
          bullets: [
            'Keep Arrow buffers 64-byte aligned and leverage validity bitmaps (`null_count == 0` fast paths) for maximum SIMD throughput.',
            'Always benchmark batched FFI vs pure SQL expressions--built-in Polars native expressions avoid FFI overhead altogether when sufficient.',
          ],
          takeaway:
            'Combine `py.detach` + Arrow C Data Interface so Python triggers multi-core Rust SIMD pipelines with near-zero copy overhead.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-3-5-pyo3-tokio-flow',
          title: 'PyO3 0.26+ py.detach + Zero-Copy Arrow FFI + Cancel-Safe Tokio Flow',
          subtitle:
            'Follow how Python shares Arrow buffers across FFI, detaches the GIL via py.detach, and runs cancel-safe Tokio / actor tasks',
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
              sublabel: 'Borrow Arrow / &[T]',
              lane: 1,
              badge: 'BOUNDARY',
              accent: 'purple',
              detail:
                'Imports Arrow C Data Interface pointers or slice views zero-copy before detaching the GIL.',
            },
            {
              id: 'arrow-ffi',
              label: 'Zero-Copy Arrow Buffer',
              sublabel: '64B Aligned Column Mem',
              lane: 0,
              badge: '0-COPY FFI',
              accent: 'blue',
              detail:
                'Contiguous immutable Arrow Array buffer shared across C ABI; safe to read concurrently after borrowing.',
            },
            {
              id: 'gil-release',
              label: 'py.detach(...)',
              sublabel: 'Frees GIL (Send bound)',
              lane: 1,
              badge: 'GIL FREED',
              accent: 'green',
              detail:
                'PyO3 0.26+ `py.detach` frees the GIL so Python asyncio continues serving requests unobstructed while Rust runs multi-core.',
            },
            {
              id: 'tokio-pool',
              label: 'Tokio / Scoped Workers',
              sublabel: 'Scoped Locks + Cancel-Safe',
              lane: 1,
              badge: 'SEND FUTURES',
              accent: 'orange',
              detail:
                'Work-stealing workers drop sync MutexGuards before `.await` and use cancel-safe primitives inside `tokio::select!`.',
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
            { from: 'pyo3-entry', to: 'gil-release', label: 'py.detach (Send)', animated: true },
            { from: 'gil-release', to: 'tokio-pool', label: 'Run Send / scoped work', animated: true },
            { from: 'tokio-pool', to: 'actor-chan', label: 'Cancel-safe mpsc::recv', animated: true },
            { from: 'tokio-pool', to: 'py-caller', label: 'Re-attach GIL + Arrow', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Python Calls PyO3 & Borrows Arrow Buffer Zero-Copy',
              activeNodeIds: ['py-caller', 'pyo3-entry', 'arrow-ffi'],
              activeEdgeIndices: [0, 1],
              caption:
                'PyO3 borrows Arrow C Data Interface buffers or slice views without serializing millions of Python objects.',
            },
            {
              title: 'Step 2: `py.detach` Frees the CPython GIL Immediately',
              activeNodeIds: ['pyo3-entry', 'gil-release'],
              activeEdgeIndices: [2],
              caption:
                'Python asyncio / FastAPI remains responsive while Rust enters pure parallel execution outside the GIL using `Send` bounds.',
            },
            {
              title: 'Step 3: Tokio Workers Execute Scoped Locks & Cancel-Safe Channels',
              activeNodeIds: ['gil-release', 'tokio-pool', 'actor-chan'],
              activeEdgeIndices: [3, 4],
              caption:
                'Workers drop sync MutexGuards before `.await`, use `Framed::next` / `mpsc::recv` inside `select!`, and route shared state to an `mpsc` actor.',
            },
            {
              title: 'Step 4: Re-Attach GIL & Return Result Arrow Buffer to Python',
              activeNodeIds: ['tokio-pool', 'py-caller'],
              activeEdgeIndices: [5],
              caption:
                'Upon completion, `py.detach` re-acquires the GIL briefly to wrap output Arrow buffers back as a Python object.',
            },
          ],
        },
        {
          kind: 'structural-diagram',
          variant: 'timeline-lanes',
          id: 'struct-3-5-tokio-blocking',
          title: 'Tokio Cooperative Executor: spawn_blocking Offload vs Blocking Stall',
          subtitle:
            'See how offloading synchronous CPU/I/O work keeps Tokio workers and K8s probes responsive while blocking calls starve the event loop.',
          presets: [
            {
              id: 'spawn-blocking-offload',
              label: 'spawn_blocking Offload Keeps Event Loop Responsive',
              xAxisLabel: 'Execution Time (ms) -- Tokio Cooperative Workers + Blocking Pool ->',
              status: 'nominal',
              statusLabel: 'Sub-ms Health & P99',
              caption:
                'Offloading heavy synchronous compression, disk I/O, or `py.detach` CPU work to `tokio::task::spawn_blocking` lets the async worker yield immediately at `.await` so readiness probes and peer RPCs keep completing in <2ms.',
              lanes: [
                { id: 'lane-w0', label: 'Tokio Worker #0' },
                { id: 'lane-w1', label: 'Tokio Worker #1' },
                { id: 'lane-blk', label: 'Blocking Pool' },
                { id: 'lane-probe', label: 'K8s /healthz Probe' },
              ],
              events: [
                {
                  id: 'w0-offload',
                  laneIndex: 0,
                  label: 'spawn_blocking()',
                  startPct: 2,
                  endPct: 24,
                  accent: 'purple',
                  detail:
                    'Async handler dispatches 80ms sync compression/hashing to Tokio dedicated blocking thread pool and yields immediately at .await.',
                },
                {
                  id: 'w0-reqa',
                  laneIndex: 0,
                  label: 'Serve Req A',
                  startPct: 26,
                  endPct: 48,
                  accent: 'blue',
                  detail:
                    'Worker #0 stays free to poll concurrent async HTTP/gRPC futures with zero starvation.',
                },
                {
                  id: 'w0-reqb',
                  laneIndex: 0,
                  label: 'Serve Req B',
                  startPct: 50,
                  endPct: 74,
                  accent: 'blue',
                  detail:
                    'Continues multiplexing I/O-bound tasks cooperatively across .await suspension points.',
                },
                {
                  id: 'w0-resume',
                  laneIndex: 0,
                  label: 'Resume + Reply',
                  startPct: 78,
                  endPct: 98,
                  accent: 'green',
                  detail:
                    'Blocking pool signals completion; Worker #0 resumes the awaiting Send future and flushes the HTTP response.',
                },
                {
                  id: 'w1-actor',
                  laneIndex: 1,
                  label: 'mpsc Actor + Req C',
                  startPct: 6,
                  endPct: 42,
                  accent: 'green',
                  detail:
                    'Dedicated Tokio mpsc actor mutates shared state lock-free while Req C awaits Redis.',
                },
                {
                  id: 'w1-steal',
                  laneIndex: 1,
                  label: 'Work-Steal Req D',
                  startPct: 46,
                  endPct: 84,
                  accent: 'blue',
                  detail:
                    'Work-stealing executor runs ready Send futures on Worker #1; sync MutexGuards are strictly dropped before every .await.',
                },
                {
                  id: 'blk-crunch',
                  laneIndex: 2,
                  label: '80ms Sync CPU / Disk Compress',
                  startPct: 14,
                  endPct: 76,
                  accent: 'orange',
                  detail:
                    'Dedicated blocking-pool OS thread executes synchronous compression or py.detach CPU crunch without occupying an async worker slot.',
                },
                {
                  id: 'p-ok1',
                  laneIndex: 3,
                  label: '200 OK (1ms)',
                  startPct: 28,
                  endPct: 48,
                  accent: 'green',
                  detail:
                    'Kubernetes readiness probe is polled immediately on Tokio workers with sub-millisecond tail latency.',
                },
                {
                  id: 'p-ok2',
                  laneIndex: 3,
                  label: '200 OK (1ms)',
                  startPct: 60,
                  endPct: 80,
                  accent: 'green',
                  detail:
                    'Subsequent health checks stay green throughout heavy CPU offload.',
                },
              ],
              markers: [
                { id: 'm-yield', label: '.await Yields', atPct: 22, accent: 'purple' },
                { id: 'm-done', label: 'Offload Joins', atPct: 77, accent: 'green' },
              ],
            },
            {
              id: 'blocking-stalls-worker',
              label: 'Blocking Call Stalls Async Worker Thread',
              xAxisLabel: 'Execution Time (ms) -- Sync Call / Held Lock Starves Executor ->',
              status: 'critical',
              statusLabel: 'Executor Starved (502)',
              caption:
                'Calling blocking I/O, heavy sync CPU loops, or holding a `std::sync::Mutex` / CPython GIL directly inside an async path pins the OS worker thread. Queued sibling futures and K8s probes cannot be polled until the stall ends.',
              lanes: [
                { id: 'lane-w0-b', label: 'Tokio Worker #0' },
                { id: 'lane-q-b', label: 'Local Run Queue' },
                { id: 'lane-py-b', label: 'FastAPI / GIL' },
                { id: 'lane-probe-b', label: 'K8s /healthz Probe' },
              ],
              events: [
                {
                  id: 'w0-stall',
                  laneIndex: 0,
                  label: 'BLOCKED: Sync CPU / Mutex Lock (No Yield)',
                  startPct: 4,
                  endPct: 82,
                  accent: 'red',
                  detail:
                    'Async task executes synchronous blocking work on the Tokio worker thread; cooperative scheduling cannot preempt it to poll sibling futures.',
                },
                {
                  id: 'w0-late',
                  laneIndex: 0,
                  label: 'Late Poll',
                  startPct: 84,
                  endPct: 98,
                  accent: 'yellow',
                  detail:
                    'Worker finally yields after 400ms--too late for already timed-out requests.',
                },
                {
                  id: 'q-starve',
                  laneIndex: 1,
                  label: 'Req A, Req B, Timers Starved in Queue',
                  startPct: 10,
                  endPct: 82,
                  accent: 'orange',
                  detail:
                    'Ready futures sit idle in the run queue waiting for a poll tick while Worker #0 stays pinned in synchronous execution.',
                },
                {
                  id: 'py-gil',
                  laneIndex: 2,
                  label: 'GIL Held Inside PyO3 (No py.detach)',
                  startPct: 8,
                  endPct: 80,
                  accent: 'red',
                  detail:
                    'Analogous Python failure: omitting py.detach() holds CPython GIL for 400ms, freezing the entire FastAPI asyncio event loop.',
                },
                {
                  id: 'p-wait',
                  laneIndex: 3,
                  label: 'Waiting for Poll...',
                  startPct: 20,
                  endPct: 64,
                  accent: 'yellow',
                  detail:
                    'Readiness probe socket waits unread in epoll because the pinned event-loop thread never polls new connections.',
                },
                {
                  id: 'p-fail',
                  laneIndex: 3,
                  label: 'Probe Timeout -> 502',
                  startPct: 66,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'Kubernetes marks the pod NotReady and drops traffic with 502 errors despite healthy downstream dependencies.',
                },
              ],
              markers: [
                { id: 'm-pin', label: 'Worker Pinned', atPct: 14, accent: 'red' },
                { id: 'm-probe-fail', label: 'Probe Fails', atPct: 66, accent: 'orange' },
              ],
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Holding `MutexGuard` Across `.await` & Locked GIL vs Scoped Guard + `py.detach`',
          language: 'rust',
          badLabel: '!Send deadlock across .await + locked GIL + needless .to_vec()',
          badCode: `async fn refresh(cache: Arc<std::sync::Mutex<Map>>, key: String) -> String {
    let mut guard = cache.lock().unwrap();
    let fresh = fetch_remote(&key).await; // BUG: std::sync::MutexGuard held across .await!
    guard.insert(key, fresh.clone());
    fresh
}

#[pyfunction]
fn crunch_batch(py: Python<'_>, data: Vec<i64>) -> i64 {
    let _ = py; // Holds GIL AND forced caller Vec copy!
    heavy_parallel_sum(&data)
}`,
          goodLabel: 'Scope sync lock BEFORE .await + PyO3 0.26+ py.detach with borrowed slice',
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
fn crunch_batch(py: Python<'_>, arr: PyReadonlyArray1<'_, i64>) -> PyResult<i64> {
    let slice: &[i64] = arr.as_slice()?; // Borrow immutable slice zero-copy
    Ok(py.detach(|| {
        std::thread::scope(|s| {
            let mut sum = 0i64;
            let handles: Vec<_> = slice.chunks(4096)
                .map(|chunk| s.spawn(move || chunk.iter().sum::<i64>()))
                .collect();
            for h in handles {
                sum += h.join().unwrap_or(0);
            }
            sum
        })
    }))
}`,
          explanation:
            'Dropping `std::sync::MutexGuard` inside `{ ... }` before `.await` keeps Tokio futures `Send`; `py.detach` (PyO3 0.26+) releases the GIL with `Send` checking while `std::thread::scope` sums `&[i64]` chunks across cores without `.to_vec()` copies.',
        },
        {
          title: 'Non-Cancel-Safe `tokio::select!` Branch Loss vs Cancel-Safe Framed / `mpsc::recv`',
          language: 'rust',
          badLabel: 'read_line() recreated each select! iteration drops partial reads on tick',
          badCode: `loop {
    let mut line = String::new();
    tokio::select! {
        res = reader.read_line(&mut line) => { handle(res?, &line); }
        _ = interval.tick() => { emit_metrics(); } // Drops partial bytes buffered in read_line!
    }
}`,
          goodLabel: 'Cancel-safe Framed::next() / mpsc::recv() or pinned future outside loop',
          goodCode: `use tokio_stream::StreamExt;
use tokio_util::codec::{FramedRead, LinesCodec};

let mut lines = FramedRead::new(reader, LinesCodec::new());
loop {
    tokio::select! {
        maybe_line = lines.next() => match maybe_line {
            Some(Ok(line)) => handle(&line),
            Some(Err(e)) => return Err(e.into()),
            None => break,
        },
        _ = interval.tick() => { emit_metrics(); } // Safe: FramedRead retains partial buffer across ticks!
    }
}`,
          explanation:
            'Calling non-cancel-safe `AsyncBufReadExt::read_line(&mut fresh_buf)` directly inside `select!` discards partially received bytes if another branch fires first; `FramedRead` stores internal framing buffers on the stream object so `.next()` stays 100% cancel-safe.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Tokio `Send` State Machines, `select!` Cancel Safety & `std::sync::Mutex` vs Actor',
          summary: 'When to use scoped `std::sync::Mutex`, `tokio::sync::Mutex`, `mpsc` actors, and `tokio::pin!`.',
          formula:
            'Rule 1: Lock contains NO .await -> scoped `{ std::sync::Mutex::lock() }`\nRule 2: Lock spans .await       -> `tokio::sync::Mutex` OR dedicated `mpsc` actor\nRule 3: `tokio::select!` branch -> Must be cancel-safe OR pinned outside loop (`tokio::pin!`)',
          deepDive: [
            'Every `.await` becomes an enum variant inside the compiler-generated future struct; any local live across that `.await` becomes a struct field that must be `Send` for `tokio::spawn`.',
            'Because `std::sync::MutexGuard` implements `!Send`, holding it across `.await` rejects `tokio::spawn` at compile time.',
            'In `tokio::select!`, every unselected branch future drops immediately when a sibling branch completes--never recreate an un-cancel-safe multi-read future inside a loop arm.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-3-5-1',
          question:
            'Inspect this Tokio handler. Why does `tokio::spawn(refresh(...))` fail to compile (or deadlock single-threaded runtimes)?',
          codeSnippet: `async fn refresh(cache: Arc<std::sync::Mutex<Map>>, key: String) -> String {
    let mut guard = cache.lock().unwrap();
    let fresh = fetch_remote(&key).await;
    guard.insert(key, fresh.clone());
    fresh
}`,
          options: [
            {
              id: 'a',
              label: '`MutexGuard` is `!Send` across worker threads and blocks OS threads across `.await`, causing deadlocks.',
              explanation:
                'Correct! Scope `std::sync::Mutex` locks inside `{ ... }` BEFORE `.await`, use `tokio::sync::Mutex`, or route updates through an `mpsc` actor.',
            },
            {
              id: 'b',
              label: 'Tokio forbids cloning `Arc` pointers inside async functions unless wrapped inside `tokio::pin!` beforehand.',
              explanation: 'Incorrect: `Arc<T>` clones freely inside async tasks; the `!Send` `MutexGuard` held across `.await` is the bug.',
            },
            {
              id: 'c',
              label: 'Async functions drop local variables automatically before every `.await`, freeing the lock guard prematurely.',
              explanation: 'Incorrect: Rust drops locals at closing `}`, which keeps `guard` locked across `.await`.',
            },
            {
              id: 'd',
              label: 'Rust lacks any async-aware synchronization primitives inside the standard Tokio runtime crate ecosystem.',
              explanation: 'Incorrect: `tokio::sync::Mutex`, `RwLock`, and `mpsc` channels exist specifically for async coordination.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-3-5-2',
          question:
            'Look at this `tokio::select!` loop reading newline-delimited JSON from a TCP socket. Why can metric ticks cause silent corrupted or truncated lines?',
          codeSnippet: `loop {
    let mut line = String::new();
    tokio::select! {
        res = reader.read_line(&mut line) => { handle(res?, &line); }
        _ = interval.tick() => { emit_metrics(); }
    }
}`,
          options: [
            {
              id: 'a',
              label: '`interval.tick()` turns off Tokio work stealing across worker threads whenever `String::new()` allocates on heap.',
              explanation: 'Incorrect: `interval.tick()` is cancel-safe and unrelated to work stealing.',
            },
            {
              id: 'b',
              label: 'Calling `.await` inside a `loop` forces `tokio::select!` to leak every dropped branch future onto the heap.',
              explanation: 'Incorrect: Tokio drops losing branch futures deterministically without memory leaks.',
            },
            {
              id: 'c',
              label: 'When `interval.tick()` wins, `read_line` drops mid-flight, discarding partial bytes already read into `line`.',
              explanation:
                'Correct! `read_line` is NOT cancel-safe across recreated local buffers; use `FramedRead::new(..., LinesCodec::new()).next()` or pin the future outside the loop.',
            },
            {
              id: 'd',
              label: '`tokio::select!` executes all branches sequentially unless `biased;` is added at the top of the macro block.',
              explanation: 'Incorrect: `select!` polls all branches concurrently; `biased;` controls poll priority order only.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-3-5-3',
          question:
            'In PyO3 0.26+, what happens if a Rust `#[pyfunction]` runs 500ms of parallel CPU crunching without calling `py.detach`?',
          options: [
            {
              id: 'a',
              label: 'PyO3 releases the CPython GIL automatically upon entering every `#[pyfunction]` declared with `PyResult`.',
              explanation: 'Incorrect: `py: Python<\'_>` keeps the GIL held unless explicitly released via `py.detach`.',
            },
            {
              id: 'b',
              label: '`std::thread::scope` panics at runtime whenever called inside a PyO3 function compiled without Rayon workers.',
              explanation: 'Incorrect: `std::thread::scope` runs normally once the GIL is detached and data satisfies `Send`.',
            },
            {
              id: 'c',
              label: 'Immutable Arrow memory buffers corrupt across C ABI boundaries whenever Python holds the GIL during reads.',
              explanation: 'Incorrect: read-only Arrow buffers are valid; the failure is stalling sibling Python threads.',
            },
            {
              id: 'd',
              label: 'The calling thread keeps the GIL locked, freezing sibling Python threads and FastAPI async loops.',
              explanation:
                'Correct! Call `py.detach(|| ...)` once Rust slices/buffers are borrowed so Python asyncio and threads run freely.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-3-5-4',
          question: 'How does the Apache Arrow C Data Interface make Python <-> Rust Polars/DataFusion pipelines fast?',
          options: [
            {
              id: 'a',
              label: 'It converts columnar records into base64 JSON frames over a local HTTP socket managed by Tokio workers.',
              explanation: 'Incorrect: Arrow C Data Interface eliminates serialization and socket IPC completely.',
            },
            {
              id: 'b',
              label: 'It passes C-ABI array and schema pointers to contiguous columnar buffers with zero row copying.',
              explanation:
                'Correct! Python and Rust share the exact same 64B-aligned columnar memory descriptors across C ABI.',
            },
            {
              id: 'c',
              label: 'It copies Python `dict` lists directly into GPU CUDA unified memory before Rust SIMD kernels execute.',
              explanation: 'Incorrect: Arrow C Data Interface shares host RAM buffers zero-copy without Python dict boxing or CUDA.',
            },
            {
              id: 'd',
              label: 'It disables Rust borrow-checker `Send` checks globally across all PyO3 modules inside the crate.',
              explanation: 'Incorrect: Rust wrappers enforce safe lifetimes and `Send` invariants around the C ABI boundary.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-3-5-5',
          question:
            'Why is isolating shared mutable cache state inside a single Tokio task listening on a bounded `tokio::sync::mpsc` channel often cleaner than sharing `Arc<tokio::sync::Mutex<Map>>`?',
          options: [
            {
              id: 'a',
              label: 'One task owns the `Map` exclusively (zero lock contention) and bounded `mpsc` capacity enforces backpressure.',
              explanation:
                'Correct! The actor model turns shared-memory locking into typed message passing with natural bounded backpressure.',
            },
            {
              id: 'b',
              label: 'Bounded `mpsc` channels convert `!Send` `std::sync::MutexGuard` values into `Send` handles automatically.',
              explanation: 'Incorrect: actors avoid sharing MutexGuards altogether by sending owned request messages + `oneshot` reply channels.',
            },
            {
              id: 'c',
              label: '`mpsc::Receiver::recv()` executes synchronously outside Tokio worker threads so it bypasses the async executor.',
              explanation: 'Incorrect: `recv().await` suspends cooperatively as a cancel-safe async future on Tokio workers.',
            },
            {
              id: 'd',
              label: 'Tokio `mpsc` channels allocate zero memory per message because they share Python GIL reference counts.',
              explanation: 'Incorrect: Tokio channels are pure Rust queues independent of Python.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-rust-04', 'fc-rust-06', 'fc-rust-08', 'fc-rust-11'],
      relatedDrillIds: ['rust-mutexguard-across-await'],
      relatedExercisePath: 'exercises/rust',
      relatedDsaKatas: ['k_way_merge_sorted_runs', 'CircularRingBuffer'],
      roleCoreTracks: ['platform-sre'],
      relatedLabTrack: 'rust-go',
      relatedLabTab: 'rust',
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
  passingScore: 80,
  verifierCmd: 'python3 capstones/tools/verify_capstone.py --capstone cap-03 --repo ~/beelzebub-capstones/cap-03 --json --out VERIFY_REPORT.json',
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
    'mkdir -p ~/beelzebub-capstones/cap-03 && git -C ~/beelzebub-capstones/cap-03 init -b main',
  githubModeSteps: [
    'Create a private GitHub repository (`beelzebub-cap-03`) with branch protection on `main` requiring PRs before merging.',
    'Implement Track A (Go) or Track B (Rust) across focused feature branches (`feat/pool-engine`, `test/race-and-cancel`, `docs/benchmarks`).',
    'Verify `go test -race -v ./...` or `cargo test` locally before merging each PR via `--no-ff`.',
    'Tag `v0.1.0` annotated on `main`, pull locally, and run `python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-03 --json --require-tag --min-conventional-rate 0.85 --max-direct-main 0 > GIT_AUDIT.json`.',
  ],
  graderPrompt: `You are the Principal Systems Engineer Grader auditing a solo Capstone 03 (cap-03) submission.

1. Inspect GIT_AUDIT.json produced by:
   python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-03 --json --require-tag --min-conventional-rate 0.85 --max-direct-main 0 > GIT_AUDIT.json
2. Identify whether the submission uses Track A (Go) or Track B (Rust):
   - Track A (Go): Verify go.mod, cmd/, internal/, table-driven *_test.go, clean pass of "go test -race -v ./...", select <-ctx.Done() on every blocking channel op, producer-only close(ch), %w wrapping + errors.Is/As, and goroutine-leak cancellation check.
   - Track B (Rust): Verify Cargo.toml, src/, tests/, clean pass of "cargo test", zero .unwrap()/.expect() on untrusted input paths, zero-copy borrows (&str/&[u8]/Cow/Arrow), typed Result/? errors, and zero std::sync::MutexGuard across .await.
3. Inspect BENCHMARK_AND_DESIGN.md for offline measured throughput/RSS numbers and clear systems contrast against Python GIL and GC pauses.
4. Score out of 100 across the 5 rubric criteria (30+25+25+10+10, pass >= 80 AND audit_passed=true) and output ONLY valid CapstoneGradeRecord JSON with "mode": "solo".`,
  specPath: 'capstones/cap-03/SPEC.md',
};
