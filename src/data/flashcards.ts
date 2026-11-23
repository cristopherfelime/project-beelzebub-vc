import { ACT_01_EXTRAS } from '../curriculum/extras/act01Extras';
import { ACT_23_EXTRAS } from '../curriculum/extras/act23Extras';
import { ACT_45_EXTRAS } from '../curriculum/extras/act45Extras';
import { ACT_67_EXTRAS } from '../curriculum/extras/act67Extras';
import type { Flashcard } from '../types/sandbox';

export const FLASHCARDS: Flashcard[] = [
  // ======================== DE (9 cards) ========================
  {
    id: 'fc-de-01',
    tag: 'de',
    prompt: 'What is the difference between KAFKA_LISTENERS and KAFKA_ADVERTISED_LISTENERS?',
    hint: 'One binds server sockets inside the broker; the other tells clients where to reconnect.',
    answer:
      'KAFKA_LISTENERS sets the interfaces/ports the broker binds locally (e.g., 0.0.0.0:9092). KAFKA_ADVERTISED_LISTENERS is returned in Metadata responses so clients know which host:port to connect to.',
    pitfall:
      'Advertising "kafka:9092" breaks host-machine producers outside the Docker network even if port 9092 is published.',
  },
  {
    id: 'fc-de-02',
    tag: 'de',
    prompt: 'Why should Kafka keys be set explicitly on CDC / financial mutation topics?',
    hint: 'Think about ordering guarantees across partitions.',
    answer:
      'Kafka guarantees message ordering ONLY within a single partition. Keying by entity primary key hashes all mutations for that entity onto the same partition.',
    pitfall:
      'Using null keys round-robins updates across partitions, letting lagging consumers overwrite newer state with stale versions.',
  },
  {
    id: 'fc-de-03',
    tag: 'de',
    prompt: 'Why is ON CONFLICT DO NOTHING risky with deterministic uuid5 primary keys?',
    hint: 'Consider what happens during a bug-fix backfill replay.',
    answer:
      'Deterministic keys intentionally collide on replay. DO NOTHING silently drops corrected payloads, leaving stale warehouse rows untouched with zero error logs.',
    pitfall:
      'Assuming idempotency means DO NOTHING; safe backfills need version/LSN-guarded DO UPDATE or append-only revisions.',
  },
  {
    id: 'fc-de-04',
    tag: 'de',
    prompt: 'How do you handle a non-retryable poison-pill message in a Kafka consumer?',
    hint: 'Avoid infinite ConsumerRewind loops.',
    answer:
      'Catch parse/schema ValidationError per record, emit raw bytes + stack trace + headers to a Dead-Letter Queue (DLQ) topic, and advance the offset so healthy traffic continues.',
    pitfall:
      'Letting ValidationError crash the worker loop infinitely replays the same bad offset.',
  },
  {
    id: 'fc-de-05',
    tag: 'de',
    prompt: 'Why should Airflow sensors avoid mode="poke" for waits longer than a few minutes?',
    hint: 'Think about worker slots and task pools.',
    answer:
      'mode="poke" ties up a worker slot for the entire wait duration. Use deferrable=True (async Triggerer) or mode="reschedule" so worker slots are freed between checks.',
    pitfall:
      'Many long-running poke sensors can deadlock an entire Airflow cluster so upstream tasks cannot start.',
  },
  {
    id: 'fc-de-06',
    tag: 'de',
    prompt: 'Why is `float` unsafe for monetary amounts in Python/SQL ingestion pipelines?',
    hint: 'What does `0.1 + 0.2` equal in IEEE-754 binary floating point?',
    answer:
      'IEEE-754 binary floats cannot represent base-10 fractions like 0.10 exactly, introducing rounding drift. Use integer minor units (cents) or strict `Decimal` / SQL `NUMERIC(p, s)`.',
    pitfall:
      'Pydantic lax mode coerces floats silently unless strict Decimal validation and precision checks are enforced.',
  },
  {
    id: 'fc-de-07',
    tag: 'de',
    prompt: 'What breaks when an app calls `load_dotenv(override=True)` in a Docker container?',
    hint: 'Check precedence between .env files and container env vars.',
    answer:
      'If a .env file exists in the working directory, `override=True` overwrites container-injected production/staging variables with local dev values.',
    pitfall:
      'Keep .env out of Docker images (.dockerignore) and never pass `override=True` in production entrypoints.',
  },
  {
    id: 'fc-de-08',
    tag: 'de',
    prompt: 'When should you prefer Apache Iceberg / Delta Lake over plain raw Parquet directories?',
    hint: 'Think ACID mutations, schema evolution, and time travel.',
    answer:
      'Table formats add atomic snapshot commits, ACID row deletes/merges, partition evolution, and snapshot isolation—preventing partial-write reads.',
    pitfall:
      'Writing raw Parquet files concurrently with readers exposes half-written files or broken metadata listings.',
  },
  {
    id: 'fc-de-09',
    tag: 'de',
    prompt: 'What is the "small files problem" in object storage (S3/MinIO) data lakes?',
    hint: 'How does file count impact metadata listing and Parquet footers?',
    answer:
      'Writing thousands of tiny KB-sized Parquet files explodes S3 LIST/GET API overhead and Parquet footer reads. Target ~128–512 MB files via compaction or coalesce.',
    pitfall:
      'Streaming micro-batches writing per-minute partitions uncompacted quickly degrade query planners by 10x–100x.',
  },

  // ======================== MLOPS (9 cards) ========================
  {
    id: 'fc-mlops-01',
    tag: 'mlops',
    prompt: 'What is point-in-time (AS-OF) join correctness in a Feature Store like Feast?',
    hint: 'Compare feature_timestamp vs entity decision timestamp.',
    answer:
      'For every training label at timestamp T, only feature values created at or before T (within TTL) may be joined (`feature_ts <= T`).',
    pitfall:
      'Joining on entity_id alone leaks future post-event mutations into training, causing inflated offline AUC and live collapse.',
  },
  {
    id: 'fc-mlops-02',
    tag: 'mlops',
    prompt: 'Why is Overall Accuracy misleading on imbalanced fraud/scam classification datasets?',
    hint: 'Suppose 99% of rows belong to normal classes.',
    answer:
      'Majority classes dominate Accuracy and Weighted F1. Always evaluate per-class Recall/Precision, PR-AUC, and Macro F1 on critical rare classes.',
    pitfall:
      'Shipping a 95%-accurate classifier that misses 85% of rare scam tickets.',
  },
  {
    id: 'fc-mlops-03',
    tag: 'mlops',
    prompt: 'How do you eliminate training-serving skew for tabular feature preprocessing?',
    hint: 'Think where scalers, encoders, and feature transforms execute.',
    answer:
      'Version feature definitions and transforms in one shared pipeline artifact (e.g., sklearn Pipeline / Feature Store / ONNX graph) rather than re-implementing formulas in two languages.',
    pitfall:
      'Computing `log1p` in Python training scripts and `log` or different timezone bucketing in production services.',
  },
  {
    id: 'fc-mlops-04',
    tag: 'mlops',
    prompt: 'What is the difference between Data Drift and Concept Drift?',
    hint: 'P(X) vs P(Y|X).',
    answer:
      'Data drift is a shift in input feature distribution P(X) (e.g., new slang or sensor calibration). Concept drift is a shift in the relationship P(Y|X) (e.g., new fraud behavior).',
    pitfall:
      'Monitoring only input P(X) drift misses sudden business/attacker behavior changes when input distributions look normal.',
  },
  {
    id: 'fc-mlops-05',
    tag: 'mlops',
    prompt: 'When should you prefer a Canary rollout over Shadow deployment?',
    hint: 'Does shadow mode serve responses to real users?',
    answer:
      'Shadow traffic validates latency, schema, and predictions safely with 0 user impact; Canary routes a small live slice (e.g., 5%) to measure real business conversions/outcomes.',
    pitfall:
      'Sending double-write mutations from shadow inference models into live transactional databases.',
  },
  {
    id: 'fc-mlops-06',
    tag: 'mlops',
    prompt: 'Why log model weights, code git SHA, dataset snapshot hash, and hyperparams together?',
    hint: 'Reproducibility & incident rollback.',
    answer:
      'Without linking dataset version + code commit + environment + weights in a registry (MLflow/W&B), regressions cannot be reproduced or audited.',
    pitfall:
      'Mutating a training CSV in-place without a content hash or version tag.',
  },
  {
    id: 'fc-mlops-07',
    tag: 'mlops',
    prompt: 'Why use stratified K-fold or time-based splits instead of random shuffle split?',
    hint: 'Consider rare classes and temporal order.',
    answer:
      'Stratified splits preserve rare class proportions; time-based splits prevent future temporal patterns from leaking into validation folds.',
    pitfall:
      'Randomly splitting sequential customer/transaction histories lets future rows teach the model about past users.',
  },
  {
    id: 'fc-mlops-08',
    tag: 'mlops',
    prompt: 'What does ONNX Runtime / TensorRT INT8 quantization trade off?',
    hint: 'Speed & memory vs numeric precision.',
    answer:
      'Quantization shrinks model footprint and accelerates inference via integer SIMD/tensor cores, at the cost of small accuracy drift that requires calibration verification.',
    pitfall:
      'Deploying dynamic/static INT8 quantization without checking slice accuracy on edge-case inputs.',
  },
  {
    id: 'fc-mlops-09',
    tag: 'mlops',
    prompt: 'Why calibrate predicted probabilities (Platt / isotonic) before setting cost thresholds?',
    hint: 'Does high tree/neural softmax confidence always equal true empirical probability?',
    answer:
      'Many classifiers (boosted trees, deep nets) output overconfident or uncalibrated scores. Calibration ensures threshold 0.80 genuinely reflects ~80% positive likelihood.',
    pitfall:
      'Picking threshold 0.5 blindly when false-negative fraud costs 50x more than a manual review false positive.',
  },

  // ======================== GENAI (9 cards) ========================
  {
    id: 'fc-genai-01',
    tag: 'genai',
    prompt: 'Why can an 8B 4-bit LLM (~5.2 GB weights) still OOM an 8 GB RTX 4070 during inference?',
    hint: 'What grows with context window x concurrent requests?',
    answer:
      'KV-cache memory (`2 * layers * kv_heads * head_dim * seq_len * batch * dtype_bytes`) plus activation buffers and display overhead quickly exceed the remaining ~2.8 GB VRAM.',
    pitfall:
      'Leaving default `max_model_len=32768` or high `max_num_seqs` on an 8 GB GPU.',
  },
  {
    id: 'fc-genai-02',
    tag: 'genai',
    prompt: 'What is the pgvector HNSW dimension limit and how do you handle 3072-dim embeddings?',
    hint: 'Compare float32 `vector` vs `halfvec` vs MRL truncation.',
    answer:
      'pgvector HNSW caps float32 `vector` columns at 2,000 dimensions. Use `halfvec` (up to 4,000 dims) or Matryoshka (MRL) prefix truncation <= 2,000 dims.',
    pitfall:
      'Slicing MRL embeddings without L2 re-normalizing the truncated slice degrades cosine/dot-product ranking.',
  },
  {
    id: 'fc-genai-03',
    tag: 'genai',
    prompt: 'Why combine BM25 sparse search + dense vector search with RRF (Hybrid RAG)?',
    hint: 'Think exact SKU/error codes vs semantic paraphrases.',
    answer:
      'Dense embeddings excel at synonyms/paraphrases while BM25 catches exact identifiers (`E0382`, `uuid5`, error strings). Reciprocal Rank Fusion merges both without score-scale calibration.',
    pitfall:
      'Relying purely on dense similarity when users search exact function names, error codes, or product SKUs.',
  },
  {
    id: 'fc-genai-04',
    tag: 'genai',
    prompt: 'What happens if you slice an embedding model that was NOT trained with Matryoshka (MRL)?',
    hint: 'Where is semantic variance stored in standard transformers?',
    answer:
      'Standard embeddings spread semantic signal uniformly across all dimensions, so naive prefix slicing discards essential information and severely hurts recall.',
    pitfall:
      'Assuming every embedding model supports arbitrary prefix truncation like `[:512]`.',
  },
  {
    id: 'fc-genai-05',
    tag: 'genai',
    prompt: 'In RAG evaluation, what is the difference between Context Recall and Faithfulness?',
    hint: 'Retriever vs Generator blame isolation.',
    answer:
      'Context Recall checks whether the retriever fetched the ground-truth supporting passages. Faithfulness checks whether the LLM answer sticks strictly to retrieved context without hallucinating.',
    pitfall:
      'Tuning LLM prompts when the real failure is missing chunks in top-k retrieval.',
  },
  {
    id: 'fc-genai-06',
    tag: 'genai',
    prompt: 'Why add a Cross-Encoder Reranker after fast bi-encoder vector retrieval?',
    hint: 'Separate query/doc vectors vs full cross-attention.',
    answer:
      'Bi-encoders embed query and document independently for millisecond ANN search; a cross-encoder scores top-50 candidates jointly via full token cross-attention for sharper top-5 precision.',
    pitfall:
      'Running a cross-encoder over thousands of corpus chunks directly—latency explodes O(N).',
  },
  {
    id: 'fc-genai-07',
    tag: 'genai',
    prompt: 'How does QLoRA fit 7B–14B fine-tuning into modest GPU VRAM?',
    hint: 'NF4 base + paged optimizers + small trainable adapters.',
    answer:
      'QLoRA freezes base weights in 4-bit NormalFloat (NF4), injects tiny BF16/FP16 low-rank adapter matrices (A/B), and uses paged optimizers to spill bursts safely.',
    pitfall:
      'Forgetting gradient checkpointing when batching long sequences still OOMs activation memory.',
  },
  {
    id: 'fc-genai-08',
    tag: 'genai',
    prompt: 'Why enforce structured JSON outputs via grammar/constrained decoding instead of prompt begging?',
    hint: 'Token masking at decoding time vs hoping the model obeys.',
    answer:
      'Constrained decoding masks invalid next-token logits against a JSON Schema / CFG, guaranteeing syntactically valid JSON even from smaller local quantized models.',
    pitfall:
      'Even with valid JSON syntax, semantic values still need Pydantic/type validation.',
  },
  {
    id: 'fc-genai-09',
    tag: 'genai',
    prompt: 'Why does prompt injection remain an unsolved risk in naive RAG agents?',
    hint: 'Data vs instructions inside the same token stream.',
    answer:
      'LLMs process retrieved untrusted documents and system instructions in the same context window; malicious text inside retrieved docs can hijack tool calls unless permissions & inputs are sandboxed.',
    pitfall:
      'Giving an autonomous agent direct write/delete SQL or shell tools over untrusted retrieved content without authorization boundaries.',
  },

  // ======================== RUST (9 cards) ========================
  {
    id: 'fc-rust-01',
    tag: 'rust',
    prompt: 'State Rust’s core aliasing + mutability rule in one sentence.',
    hint: 'XOR rule for &T vs &mut T.',
    answer:
      'At any point in time, a value can have EITHER any number of immutable shared references (`&T`) OR exactly one exclusive mutable reference (`&mut T`), never both simultaneously.',
    pitfall:
      'Keeping an earlier `&T` variable alive across a later line that requests `&mut T`.',
  },
  {
    id: 'fc-rust-02',
    tag: 'rust',
    prompt: 'What are Non-Lexical Lifetimes (NLL) in Rust?',
    hint: 'Does a borrow end at `}` or at its last actual use?',
    answer:
      'NLL ends a borrow’s lifetime immediately after the last line where that reference is actually used, rather than waiting until the closing curly brace `}`.',
    pitfall:
      'Assuming a variable’s `Drop` destructor also runs early—`Drop` still runs at scope exit `}`, only borrows end at last use.',
  },
  {
    id: 'fc-rust-03',
    tag: 'rust',
    prompt: 'Why does moving a `String` invalidate the original binding while moving an `i32` does not?',
    hint: 'Which trait marks cheap bitwise-copyable types?',
    answer:
      '`i32` implements the `Copy` marker trait (stack-only bitwise duplicate), whereas `String` owns a heap allocation and implements `Drop`, so assignment transfers ownership.',
    pitfall:
      'Trying to derive `Copy` on a struct containing a `String` or `Vec` fails at compile time.',
  },
  {
    id: 'fc-rust-04',
    tag: 'rust',
    prompt: 'Why must you NEVER hold a `std::sync::MutexGuard` across an `.await` point?',
    hint: 'Think `Send` futures and thread-pool deadlock.',
    answer:
      '`std::sync::MutexGuard` is `!Send` and blocks OS threads rather than yielding tasks; suspending across `.await` breaks work-stealing multi-thread executors or deadlocks the worker thread.',
    pitfall:
      'Dropping the guard implicitly only at function end instead of enclosing the lock inside a short `{ ... }` block before `.await`.',
  },
  {
    id: 'fc-rust-05',
    tag: 'rust',
    prompt: 'What is the difference between `String` and `&str` (or `Vec<T>` and `&[T]`)?',
    hint: 'Heap ownership vs borrowed fat pointer.',
    answer:
      '`String` / `Vec<T>` owns a growable heap buffer (ptr + len + capacity). `&str` / `&[T]` is a zero-copy borrowed fat pointer (ptr + len) viewing data owned elsewhere.',
    pitfall:
      'Taking `&String` or `&Vec<T>` in public function parameters instead of `&str` or `&[T]` forces unnecessary allocations on callers.',
  },
  {
    id: 'fc-rust-06',
    tag: 'rust',
    prompt: 'Compare `Box<T>`, `Rc<T>`, and `Arc<T>`.',
    hint: 'Single owner vs single-thread refcount vs atomic refcount.',
    answer:
      '`Box<T>` provides single-owner heap allocation; `Rc<T>` gives non-thread-safe shared ownership; `Arc<T>` uses atomic reference counting so shared handles are `Send + Sync` across threads.',
    pitfall:
      'Creating reference cycles with `Rc`/`Arc` + `RefCell`/`Mutex` without `Weak<T>` leaks memory permanently.',
  },
  {
    id: 'fc-rust-07',
    tag: 'rust',
    prompt: 'What does the `?` operator do on `Result<T, E>` and `Option<T>`?',
    hint: 'Early return + `From` conversion.',
    answer:
      'On `Ok(v)` / `Some(v)`, `?` unwraps `v`. On `Err(e)` / `None`, it returns early from the enclosing function, automatically calling `From::from(e)` for error type conversion.',
    pitfall:
      'Using `.unwrap()` in request handlers panics the worker thread instead of propagating errors cleanly with `?`.',
  },
  {
    id: 'fc-rust-08',
    tag: 'rust',
    prompt: 'What is the difference between `Send` and `Sync` traits in Rust?',
    hint: 'Moving ownership across threads vs sharing `&T` across threads.',
    answer:
      '`T: Send` means ownership of `T` can safely transfer to another thread. `T: Sync` means `&T` can safely be shared concurrently across threads (`T` is `Sync` iff `&T` is `Send`).',
    pitfall:
      'Putting `Rc<T>` inside an async struct immediately disables `Send` for the entire future.',
  },
  {
    id: 'fc-rust-09',
    tag: 'rust',
    prompt: 'When do you need explicit lifetime annotations like `fn longest<\'a>(x: &\'a str, y: &\'a str) -> &\'a str`?',
    hint: 'Returning a reference derived from multiple inputs.',
    answer:
      'Lifetime annotations do NOT extend how long values live; they tell the borrow checker the returned reference is valid no longer than the shortest overlapping input lifetime `\'a`.',
    pitfall:
      'Trying to return `&local_string` from a function—no lifetime annotation can make a dangling stack reference compile.',
  },

  // ======================== GO (9 cards) ========================
  {
    id: 'fc-go-01',
    tag: 'go',
    prompt: 'What is the runtime behavior difference between unbuffered and buffered Go channels?',
    hint: 'Synchronous handoff vs capacity queue.',
    answer:
      'An unbuffered channel (`make(chan T)`) blocks both sender and receiver until they rendezvous simultaneously. Buffered channels (`make(chan T, N)`) only block senders when full and receivers when empty.',
    pitfall:
      'Sending onto an unbuffered channel in the same goroutine before starting a receiver causes immediate runtime deadlock.',
  },
  {
    id: 'fc-go-02',
    tag: 'go',
    prompt: 'Who should call `close(ch)` in Go, and what happens if you send or read after close?',
    hint: 'Producers vs consumers.',
    answer:
      'Only the sender(s) should close a channel—never receivers. Sending to a closed channel PANICS; reading from a closed channel immediately yields the zero value (`v, ok := <-ch` has `ok == false`).',
    pitfall:
      'Closing a channel twice or closing from multiple competing goroutines panics at runtime.',
  },
  {
    id: 'fc-go-03',
    tag: 'go',
    prompt: 'How do you prevent goroutine leaks when a `context.Context` cancels or times out?',
    hint: 'Use `select` on every blocking channel send/receive.',
    answer:
      'Wrap blocking channel operations in `select { case ch <- val: case <-ctx.Done(): return ctx.Err() }` so workers unblock and exit immediately when cancelled.',
    pitfall:
      'Checking `ctx.Err()` only at loop top fails if the goroutine is already parked indefinitely on `ch <- res`.',
  },
  {
    id: 'fc-go-04',
    tag: 'go',
    prompt: 'Why is `errors.Is` / `errors.As` preferred over `err == targetErr` in modern Go?',
    hint: 'Think `fmt.Errorf("...: %w", err)`.',
    answer:
      '`errors.Is` and `errors.As` unwrap `%w` error chains recursively to match sentinel errors or typed error structs, whereas `==` fails as soon as any layer wraps context.',
    pitfall:
      'Using `%v` instead of `%w` in `fmt.Errorf` breaks the unwrap chain so `errors.Is` returns false.',
  },
  {
    id: 'fc-go-05',
    tag: 'go',
    prompt: 'Explain the `nil` interface trap in Go (`var err *MyError = nil; return err`).',
    hint: 'Interface fat pointer = `(type, value)`.',
    answer:
      'An interface value is `nil` ONLY when both its dynamic type AND dynamic value are `nil`. Returning a typed `nil` pointer (`(*MyError)(nil)`) as `error` produces a NON-nil `error`!',
    pitfall:
      '`if err != nil` evaluates true even though the underlying pointer is nil, causing surprising panics later.',
  },
  {
    id: 'fc-go-06',
    tag: 'go',
    prompt: 'Why can `append()` on a Go sub-slice silently mutate the original slice’s data?',
    hint: 'Check `cap` vs `len` on the sub-slice.',
    answer:
      'A sub-slice `b := a[0:2]` shares `a`’s backing array and spare capacity. If `len(b) < cap(b)`, `append(b, x)` writes `x` directly into `a[2]`!',
    pitfall:
      'Use full slice expression `a[0:2:2]` (capping capacity) or copy explicitly when isolating sub-slices.',
  },
  {
    id: 'fc-go-07',
    tag: 'go',
    prompt: 'Why run `go test -race ./...` in CI for Go worker pools?',
    hint: 'Detecting unsynchronized shared memory reads/writes.',
    answer:
      'Go’s dynamic race detector instruments memory accesses and flags concurrent unsynchronized read/write or write/write data races that ordinary unit tests often miss.',
    pitfall:
      'Assuming channels guarantee race freedom even when shared pointers or maps are mutated concurrently behind them.',
  },
  {
    id: 'fc-go-08',
    tag: 'go',
    prompt: 'What is Go’s standard pattern for bounded concurrency (`sync.WaitGroup` + worker pool)?',
    hint: 'Avoid spawning 100,000 unbounded goroutines at once.',
    answer:
      'Spawn N fixed worker goroutines reading from a shared `jobs` channel, track completion with `wg.Add(N)` / `defer wg.Done()`, close `jobs` after sending, and `wg.Wait()` before closing `results`.',
    pitfall:
      'Calling `wg.Add(1)` inside the spawned goroutine instead of before `go func()` creates a race where `wg.Wait()` returns early.',
  },
  {
    id: 'fc-go-09',
    tag: 'go',
    prompt: 'When does a `defer` statement evaluate its arguments vs execute its body?',
    hint: 'Arguments vs return execution order.',
    answer:
      'Deferred function arguments are evaluated immediately when `defer` is encountered; the function body executes in LIFO order right before the enclosing function returns.',
    pitfall:
      'Writing `defer closeFile(f)` inside a long `for` loop holds every file descriptor open until the outer function exits.',
  },

  // ======================== SCALA (9 cards) ========================
  {
    id: 'fc-scala-01',
    tag: 'scala',
    prompt: 'Why combine `sealed trait` + `case class` for domain models and errors in Scala?',
    hint: 'Closed hierarchy + compiler match checks.',
    answer:
      'A `sealed trait` restricts all subtypes to the same file, allowing `scalac` to verify exhaustiveness on every `match` expression and warn whenever a variant is unhandled.',
    pitfall:
      'Adding a catch-all `case _ =>` disables compiler exhaustiveness warnings when new variants are added later.',
  },
  {
    id: 'fc-scala-02',
    tag: 'scala',
    prompt: 'Distinguish `Option[T]`, `Try[T]`, and `Either[E, T]` in Scala.',
    hint: 'Absence vs JVM exception vs typed domain failure.',
    answer:
      '`Option[T]` models optional presence (`Some`/`None`); `Try[T]` wraps throwing JVM operations (`Success`/`Failure(Throwable)`); `Either[E, T]` models typed business failures (`Left(E)`/`Right(T)`).',
    pitfall:
      'Calling `.get` on `Option`, `Try`, or `Either.right` reintroduces runtime exceptions; prefer `.fold`, `match`, or `for`-comprehensions.',
  },
  {
    id: 'fc-scala-03',
    tag: 'scala',
    prompt: 'Why is `reduceByKey` dramatically faster than `groupByKey` in Spark?',
    hint: 'Where does aggregation happen relative to the network shuffle?',
    answer:
      '`reduceByKey` runs a map-side partial combine inside each partition BEFORE shuffling across the network, slashing network I/O and executor memory pressure. `groupByKey` shuffles every raw value.',
    pitfall:
      'Using `groupByKey().mapValues(_.sum)` triggers executor OOM on skewed hot keys.',
  },
  {
    id: 'fc-scala-04',
    tag: 'scala',
    prompt: 'Contrast Narrow vs Wide dependencies in a Spark DAG.',
    hint: 'How are Stage boundaries drawn?',
    answer:
      'Narrow ops (`map`, `filter`, `coalesce`) map each child partition to at most one parent partition and pipeline inside one stage. Wide ops (`groupByKey`, `reduceByKey`, `repartition`, `sortMergeJoin`) trigger a shuffle boundary and split a new stage.',
    pitfall:
      'Calling `repartition()` unnecessarily introduces an expensive full-cluster shuffle when `coalesce()` would shrink partitions locally.',
  },
  {
    id: 'fc-scala-05',
    tag: 'scala',
    prompt: 'Compare `DataFrame` (`Dataset[Row]`), `Dataset[T]`, and PySpark `DataFrame`.',
    hint: 'Catalyst optimization vs compile-time types vs JVM serialization.',
    answer:
      '`DataFrame` runs directly on Catalyst/Tungsten off-heap memory with runtime column checks; Scala `Dataset[T]` adds compile-time schema typing (custom lambdas deserialize JVM objects); PySpark adds Python worker IPC overhead for Python UDFs.',
    pitfall:
      'Writing row-by-row Scala/Python UDFs when built-in Spark SQL expressions would run vectorized inside Tungsten.',
  },
  {
    id: 'fc-scala-06',
    tag: 'scala',
    prompt: 'Why does Spark throw `Task not serializable` when a lambda reads a class field?',
    hint: 'Outer `this` capture on the JVM.',
    answer:
      'Referencing `this.someField` inside a Spark closure forces Java/Kryo serialization of the entire enclosing class instance—including non-serializable clients like DB pools.',
    pitfall:
      'Copy primitives into local `val` variables inside the method or place pure transform functions in a `object` singleton.',
  },
  {
    id: 'fc-scala-07',
    tag: 'scala',
    prompt: 'When does Apache Flink outperform Spark Structured Streaming?',
    hint: 'True streaming event-at-a-time vs micro-batch.',
    answer:
      'Flink processes individual events continuously with millisecond latency, fine-grained timers, and RocksDB keyed state, whereas Spark defaults to micro-batch scheduling.',
    pitfall:
      'Skipping watermarks / state TTL in Flink or Spark causes stateful joins/aggregations to grow unbounded until OOM.',
  },
  {
    id: 'fc-scala-08',
    tag: 'scala',
    prompt: 'How do `repartition(N)` and `coalesce(N)` differ in Spark?',
    hint: 'Full shuffle vs partition merging.',
    answer:
      '`repartition(N)` always executes a full shuffle and can either increase or evenly balance partitions. `coalesce(N)` merges partitions locally without a full shuffle (best for shrinking after filters).',
    pitfall:
      'Using `coalesce(1)` before heavy narrow transforms collapses parallelism to 1 executor task.',
  },
  {
    id: 'fc-scala-09',
    tag: 'scala',
    prompt: 'What is Adaptive Query Execution (AQE) skew join optimization in Spark 3+?',
    hint: 'Runtime shuffle statistics.',
    answer:
      'AQE inspects actual shuffle partition byte sizes between stages at runtime, dynamically coalescing tiny partitions and splitting oversized skewed partitions into sub-tasks.',
    pitfall:
      'AQE cannot rescue `RDD.groupByKey()` OOM traps—write DataFrame/SQL or `reduceByKey` first.',
  },

  // ======================== THEORY (9 cards) ========================
  {
    id: 'fc-theory-01',
    tag: 'theory',
    prompt: 'State the PACELC theorem beyond basic CAP.',
    hint: 'What happens during a Partition (P) vs Else normal operation (E)?',
    answer:
      'If there is a Partition (P), choose Availability (A) or Consistency (C); Else (E) during normal healthy operation, choose Latency (L) or Consistency (C).',
    pitfall:
      'Thinking CAP lets you avoid the latency-vs-consistency tradeoff when the network is completely healthy.',
  },
  {
    id: 'fc-theory-02',
    tag: 'theory',
    prompt: 'What is the Raft / KRaft quorum formula and why are 4-node clusters discouraged?',
    hint: 'Compare fault tolerance of 3 vs 4 vs 5 nodes.',
    answer:
      'Quorum = floor(N/2) + 1. A 3-node cluster needs 2 (tolerates 1 failure); a 4-node cluster needs 3 (ALSO tolerates only 1 failure, while risking 2-vs-2 split stalls).',
    pitfall:
      'Adding a 4th Raft/KRaft broker decreases availability per failure compared to 3 nodes.',
  },
  {
    id: 'fc-theory-03',
    tag: 'theory',
    prompt: 'Compare LSM-Trees (RocksDB/Cassandra) vs B-Trees (PostgreSQL) on write & read patterns.',
    hint: 'Sequential memtable+SSTable compaction vs in-place sorted pages.',
    answer:
      'LSM-Trees convert random writes into sequential WAL + MemTable appends (superior write throughput, background compaction cost). B-Trees update sorted pages in-place (predictable fast point/range reads, higher random write amplification).',
    pitfall:
      'Overlooking compaction CPU/IO stalls or bloom-filter misses in read-heavy LSM workloads.',
  },
  {
    id: 'fc-theory-04',
    tag: 'theory',
    prompt: 'How do you achieve effective Exactly-Once results with At-Least-Once delivery?',
    hint: 'Deterministic keys + idempotent sink.',
    answer:
      'Pair at-least-once delivery (commit offset AFTER sink write) with deterministic primary/dedup keys and an idempotent sink (`UPSERT` / version check) so replays produce the exact same final state.',
    pitfall:
      'Relying on Kafka EOS transactions alone when writing outside Kafka (like PostgreSQL or REST APIs).',
  },
  {
    id: 'fc-theory-05',
    tag: 'theory',
    prompt: 'Why is WAL-based CDC (Debezium) superior to dual-writing DB + Kafka in application code?',
    hint: 'Partial failures between two independent systems.',
    answer:
      'Dual writes suffer race conditions and orphan records if DB commits and Kafka fails (or vice versa). Reading Postgres logical WAL guarantees Kafka receives only committed transactions in LSN order.',
    pitfall:
      'Forgetting to monitor inactive Postgres replication slots—an abandoned slot retains WAL files until disk fills 100%!',
  },
  {
    id: 'fc-theory-06',
    tag: 'theory',
    prompt: 'Why add jitter to exponential backoff retries on distributed dependencies?',
    hint: 'Thundering herd problem.',
    answer:
      'Deterministic backoff (`1s, 2s, 4s`) synchronizes all failed clients into simultaneous retry spikes. Full jitter spreads retries smoothly so recovering services are not re-DDoSed.',
    pitfall:
      'Retrying non-idempotent POST/charge requests blindly without an `Idempotency-Key` header.',
  },
  {
    id: 'fc-theory-07',
    tag: 'theory',
    prompt: 'Explain the Outbox Pattern in microservices / event-driven architecture.',
    hint: 'Single local ACID transaction.',
    answer:
      'Write business state AND the outgoing event row to an `outbox` table inside the SAME local database ACID transaction; a relay/CDC worker then publishes outbox rows to Kafka reliably.',
    pitfall:
      'Leaving processed outbox rows unarchived forever until table bloat slows queries.',
  },
  {
    id: 'fc-theory-08',
    tag: 'theory',
    prompt: 'In PostgreSQL MVCC, why does long-running read transaction bloat hurt write-heavy tables?',
    hint: 'Dead tuples and `VACUUM` visibility horizon.',
    answer:
      'VACUUM cannot reclaim dead tuple versions created while an older snapshot transaction remains open, causing table/index bloat and transaction-ID wraparound pressure.',
    pitfall:
      'Leaving an interactive reporting query or `idle in transaction` session open for hours on OLTP primaries.',
  },
  {
    id: 'fc-theory-09',
    tag: 'theory',
    prompt: 'Distinguish `MemoryHigh` vs `MemoryMax` and `OOMScoreAdjust` in Linux cgroup v2 / systemd.',
    hint: 'Throttling vs hard kill, and kernel victim selection.',
    answer:
      '`MemoryHigh` triggers memory reclaim throttling when exceeded; `MemoryMax` triggers an immediate cgroup OOM kill. Higher positive `OOMScoreAdjust` marks expendable workers to be killed before negative-scored databases.',
    pitfall:
      'Assigning a negative `OOMScoreAdjust` to a leaky worker lets the OOM killer terminate PostgreSQL first.',
  },
  ...ACT_01_EXTRAS.flashcards,
  ...ACT_23_EXTRAS.flashcards,
  ...ACT_45_EXTRAS.flashcards,
  ...ACT_67_EXTRAS.flashcards,
];
