import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_0: ActDefinition = {
  id: 'act-0',
  number: 0,
  title: 'Engineering Bedrock & Solo Craft',
  subtitle: 'Linux processes & TLS networking, strict Hexagonal Python, deep SQL internals, and solo Git mastery',
  accent: '#38bdf8',
  professions: ['foundations', 'git', 'de', 'systems'],
  summary:
    'Build rock-solid systems intuition before touching distributed pipelines: diagnose Linux OOM kills and TLS corporate proxy errors, enforce strict mypy + Pydantic v2 hexagonal contracts, read PostgreSQL EXPLAIN (ANALYZE, BUFFERS) plans with MVCC awareness, and master Git objects, reflog, interactive rebase, bisect, and worktrees.',
  prerequisites: ['Basic terminal comfort', 'Python 3.12+ and Git CLI installed locally'],
  capstoneId: 'cap-00',
  chapters: [
    {
      id: 'ch-0-1',
      actId: 'act-0',
      number: '0.1',
      title: 'Linux, WSL2 Processes, Memory/OOM & TLS/Networking',
      subtitle: 'Signals, RSS vs virtual memory, cgroup OOM killer, TCP/DNS boundaries & certificate chains',
      estimatedMinutes: 30,
      professions: ['foundations', 'systems'],
      painFirst: {
        headline: 'WSL2 worker freezes for 4 minutes, Postgres dies instead, and npm/pip fails with UNABLE_TO_VERIFY_LEAF_SIGNATURE',
        scenario:
          'On your first week setting up a local ingestion pipeline inside WSL2 behind a corporate VPN, your batch worker silently swells in RAM. Instead of failing fast, systemd MemoryHigh throttles the host to a crawl until the Linux OOM killer terminates PostgreSQL (because someone copied OOMScoreAdjust=-500 onto the worker). Meanwhile, package installs crash with UNABLE_TO_VERIFY_LEAF_SIGNATURE and an engineer suggests setting strict-ssl=false globally.',
        failureCost:
          'Unplanned primary database crash (corrupted in-flight transactions, 30m recovery), plus silent vulnerability to active TLS downgrade/MITM attacks if certificate verification is disabled globally.',
      },
      sections: [
        {
          heading: '1. PIDs, Graceful Shutdown (SIGTERM) vs Forced Kill (SIGKILL)',
          paragraphs: [
            'Every running Linux process receives a numeric Process ID (PID) and operates under a parent process tree (PID 1 inside containers or systemd on VMs). When an orchestrator stops a worker or pod, it sends SIGTERM (signal 15) first so the process can flush buffered Parquet writes, commit Kafka offsets, and close database connections cleanly.',
            'If the process ignores SIGTERM past the grace period (typically 10-30 seconds), the kernel delivers SIGKILL (signal 9), which cannot be caught or handled. Applications running as `sh -c "python app.py"` without `exec` often swallow SIGTERM in the shell wrapper, delaying shutdown until SIGKILL arrives and causing Exit Code 137.',
          ],
          bullets: [
            'SIGTERM (15): Catchable termination signal; wire signal handlers or use `exec` in container entrypoints so PID 1 receives signals directly.',
            'SIGKILL (9): Uncatchable immediate kernel termination -> Exit 137 (`128 + 9`), leaving locks, temp files, or partial DB state.',
            'SIGHUP (1): Traditionally hangup / config reload; background daemons disconnected from TTY without `nohup` or systemd can die on SSH close.',
          ],
          takeaway:
            'Always design batch/API workers around idempotent SIGTERM shutdown handlers and use `exec` in shell wrappers so signals reach your runtime.',
        },
        {
          heading: '2. Virtual Memory vs RSS vs Page Cache & Linux OOM Killer',
          paragraphs: [
            'Confusing Virtual Size (VSZ) with Resident Set Size (RSS) causes constant misdiagnosis. VSZ counts all mapped address space (shared libraries, mmap files, reserved heap arenas) even when zero physical RAM pages back them. RSS measures actual physical RAM frames occupied by a process, while Linux uses spare host RAM aggressively as OS Page Cache for disk files.',
            'When physical RAM or cgroup v2 `MemoryMax` runs out, the Linux Out-Of-Memory (OOM) killer scores processes via `oom_score` + `OOMScoreAdjust` (-1000 immune to +1000 kill first). Setting `MemoryHigh` without `MemoryMax` causes severe kswapd/PSI reclaim thrashing instead of fast failure, and protecting a leaky worker with negative `OOMScoreAdjust` tricks the kernel into killing PostgreSQL first.',
          ],
          bullets: [
            'Check real memory pressure in WSL2/Linux using `free -h`, `ps -eo pid,rss,vsz,comm --sort=-rss`, and `/proc/pressure/memory` (PSI).',
            'Configure cgroup v2 ceilings with `MemoryMax` slightly above `MemoryHigh` so runaways terminate cleanly before freezing SSH/WSL2.',
            'Give stateful databases negative `OOMScoreAdjust` (e.g., -500) and expendable batch workers positive scores (+300 to +800).',
          ],
          takeaway:
            'Monitor RSS and cgroup limits (`MemoryMax`) rather than VSZ, and order `OOMScoreAdjust` so stateless workers die before stateful databases.',
        },
        {
          heading: '3. TCP 3-Way Handshake, WSL2/Container DNS & TLS Certificate Chains',
          paragraphs: [
            'Every HTTPS or database call traverses three strict layers: DNS name resolution, TCP connection establishment (`SYN` -> `SYN-ACK` -> `ACK`), and (for TLS) X.509 certificate verification. Inside WSL2 or Docker Compose, `localhost` refers only to that namespace\'s loopback interface -- meaning a container\'s `localhost:5432` never reaches the Windows host or sibling container unless bridged via Docker DNS (`postgres:5432`) or host gateway.',
            'Once TCP connects, TLS verifies the server\'s leaf certificate up an intermediate chain to a trusted Root CA in your OS or runtime trust store. Enterprise HTTPS proxies perform TLS inspection by re-signing traffic with a corporate Root CA; Node.js, Python (`certifi`), and `uv` often lack that private Root CA, throwing `UNABLE_TO_VERIFY_LEAF_SIGNATURE` or `CERTIFICATE_VERIFY_FAILED`.',
          ],
          bullets: [
            'NEVER bypass verification with `npm config set strict-ssl false`, `NODE_TLS_REJECT_UNAUTHORIZED=0`, or `requests.get(..., verify=False)` -- that trusts any attacker on Wi-Fi.',
            'Instead, append the corporate root PEM bundle and pass `NODE_EXTRA_CA_CERTS=/etc/ssl/certs/corp-root.pem` and `SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt` (or `uv --native-tls`).',
            'Diagnose boundary faults methodically: `dig`/`getent hosts` (DNS) -> `nc -zv host port` (TCP handshake) -> `openssl s_client -connect host:443 -showcerts` (TLS chain).',
          ],
          takeaway:
            'Fix corporate TLS failures by injecting the explicit trusted Root CA bundle (`SSL_CERT_FILE` / `NODE_EXTRA_CA_CERTS`), never by disabling certificate verification.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'flow-ch-0-1-net-tls',
          title: 'DNS, TCP 3-Way Handshake & TLS Trust Chain Resolution',
          subtitle: 'Step through how an app inside WSL2/containers resolves names, completes TCP, and validates TLS without disabling verification.',
          nodes: [
            {
              id: 'n-app',
              label: 'Python / Node Worker',
              sublabel: 'Process PID + cgroup RSS limit',
              lane: 0,
              badge: 'Client',
              accent: 'blue',
              detail:
                'Worker process calls HTTPS or Postgres API. Respects SSL_CERT_FILE / NODE_EXTRA_CA_CERTS and handles SIGTERM gracefully.',
            },
            {
              id: 'n-dns',
              label: 'DNS Resolver Boundary',
              sublabel: '/etc/resolv.conf vs Docker 127.0.0.11',
              lane: 1,
              badge: 'DNS',
              accent: 'yellow',
              detail:
                'Resolves service names across WSL2/container boundaries. Advertising internal Docker names like "kafka" breaks host clients.',
            },
            {
              id: 'n-tcp',
              label: 'TCP 3-Way Handshake',
              sublabel: 'SYN -> SYN-ACK -> ACK (1 RTT)',
              lane: 0,
              badge: 'Transport',
              accent: 'purple',
              detail:
                'Establishes stateful socket on host:port. Connection refused here means listener bind address or firewall/port mapping mismatch.',
            },
            {
              id: 'n-tls',
              label: 'TLS ServerHello & Chain',
              sublabel: 'Leaf Cert + Intermediate CAs',
              lane: 1,
              badge: 'TLS 1.3',
              accent: 'orange',
              detail:
                'Server presents leaf certificate + intermediates and proves private-key possession during TLS handshake.',
            },
            {
              id: 'n-ca',
              label: 'OS / Custom Root CA Store',
              sublabel: 'SSL_CERT_FILE / NODE_EXTRA_CA_CERTS',
              lane: 2,
              badge: 'Trusted CA',
              accent: 'green',
              detail:
                'Verifies signature chain up to an explicitly trusted Root CA PEM without weakening cryptography.',
            },
            {
              id: 'n-mitm',
              label: 'Corporate Proxy / Untrusted CA',
              sublabel: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
              lane: 2,
              badge: 'Fail-Closed',
              accent: 'red',
              detail:
                'Triggered when an unrecognized proxy re-signs traffic or an attacker intercepts TLS. Reject rather than setting strict-ssl=false.',
            },
          ],
          edges: [
            { from: 'n-app', to: 'n-dns', label: '1. DNS Lookup', animated: true },
            { from: 'n-dns', to: 'n-tcp', label: '2. Resolved IP', animated: true },
            { from: 'n-tcp', to: 'n-tls', label: '3. SYN/SYN-ACK/ACK', animated: true },
            { from: 'n-tls', to: 'n-ca', label: '4a. Verify Root CA', animated: true },
            { from: 'n-tls', to: 'n-mitm', label: '4b. Unknown Signer', dashed: true },
            { from: 'n-ca', to: 'n-app', label: '5. Verified Socket', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Namespace DNS Lookup',
              activeNodeIds: ['n-app', 'n-dns'],
              activeEdgeIndices: [0],
              caption:
                'The client checks /etc/resolv.conf or Docker embedded DNS (127.0.0.11). Wrong advertised hostnames fail here before packets even leave.',
            },
            {
              title: 'Step 2: IP Target & TCP Handshake Prep',
              activeNodeIds: ['n-dns', 'n-tcp'],
              activeEdgeIndices: [1],
              caption:
                'DNS returns the target IP. Keep in mind localhost inside a container is NOT the Windows or WSL2 host loopback.',
            },
            {
              title: 'Step 3: TCP SYN / SYN-ACK / ACK + TLS Greeting',
              activeNodeIds: ['n-tcp', 'n-tls'],
              activeEdgeIndices: [2],
              caption:
                'TCP completes in 1 RTT and the server sends its Leaf + Intermediate X.509 certificate chain.',
            },
            {
              title: 'Step 4: Why MITM / Corp Proxies Fail Closed',
              activeNodeIds: ['n-tls', 'n-mitm'],
              activeEdgeIndices: [4],
              caption:
                'If a corporate proxy re-signs certificates with a private CA missing from certifi/Node, clients fail closed with UNABLE_TO_VERIFY_LEAF_SIGNATURE.',
            },
            {
              title: 'Step 5: Safe Fix via Explicit Root CA Bundle',
              activeNodeIds: ['n-tls', 'n-ca', 'n-app'],
              activeEdgeIndices: [3, 5],
              caption:
                'Export the corporate Root CA PEM into SSL_CERT_FILE / NODE_EXTRA_CA_CERTS so TLS validates cryptographically end-to-end.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Handling Corporate MITM Root CAs Safely vs Disabling TLS',
          language: 'bash',
          badLabel: 'Disables All Certificate Verification',
          badCode: `# DANGEROUS: exposes credentials & wheels to MITM attacks
npm config set strict-ssl false
export NODE_TLS_REJECT_UNAUTHORIZED=0
pip install --trusted-host pypi.org --trusted-host files.pythonhosted.org httpx`,
          goodLabel: 'Explicit Trust Store Injection',
          goodCode: `# SAFE: trust only your verified corporate/OS Root CA bundle
sudo cp corp-root-ca.crt /usr/local/share/ca-certificates/
sudo update-ca-certificates

export SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt
export NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt
uv pip install --native-tls httpx`,
          explanation:
            'Setting strict-ssl=false or verify=False disables signature and hostname validation for EVERY endpoint. Injecting your organization Root CA via SSL_CERT_FILE / NODE_EXTRA_CA_CERTS fixes proxy errors while keeping TLS cryptographic checks intact.',
        },
        {
          title: 'systemd Memory Guardrails & OOM Victim Ordering',
          language: 'ini',
          badLabel: 'Reclaim Thrashing + Protects Worker Over DB',
          badCode: `[Service]
ExecStart=/usr/local/bin/batch-worker
MemoryHigh=200M
OOMScoreAdjust=-500   # Lower than Postgres (-200)!`,
          goodLabel: 'Bounded Fast-Fail + Worker Killed First',
          goodCode: `[Service]
ExecStart=/usr/local/bin/batch-worker
MemoryHigh=1200M
MemoryMax=1536M       # Hard cgroup OOM cap prevents host freeze
OOMScoreAdjust=400    # Expendable worker dies before DB (-500)`,
          explanation:
            'MemoryHigh alone only throttles allocations (causing multi-minute PSI freezes), and a negative OOMScoreAdjust forces the kernel to kill Postgres before the runaway worker.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Linux cgroup v2 Memory Accounting & Exit Code 137 Math',
          summary:
            'How containers and systemd enforce memory boundaries and why container processes terminate with status 137.',
          formula: 'Exit_137 = 128 + 9 (SIGKILL)  |  cgroup_rss + page_cache_anon <= MemoryMax',
          deepDive: [
            'Linux kernel OOM killer evaluates badness based on RSS + swap usage normalized by total RAM, shifted by `oom_score_adj` (-1000 to +1000).',
            'Inside Docker/Kubernetes or systemd slices, exceeding `memory.max` triggers a cgroup-local OOM kill immediately even if the host still has free memory.',
            'Bash exit status `137` always encodes `128 + signal 9 (SIGKILL)`. In CI/prod logs, Exit 137 almost always points to cgroup OOMKill or post-timeout SIGKILL after ignored SIGTERM.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Run', 'Compute Engine (GCE)', 'Secret Manager', 'Cloud Monitoring'],
        pattern:
          'Cloud Run containers enforce strict cgroup RAM limits (default 512 MiB; Exit 137 on spike) and send SIGTERM with a 10-second shutdown window before SIGKILL. Authenticate workloads using Workload Identity / ADC rather than baked static JSON key files.',
        creditGuardrail:
          'On a $300 Free-Trial account, set billing budgets at 10%/25%/50%/80%, prefer scale-to-zero Cloud Run Jobs over idle Compute Engine VMs, and delete unused disks/static IPs immediately.',
      },
      quiz: [
        {
          id: 'q-0-1-1',
          question:
            'A developer sets `MemoryHigh=256M` with no `MemoryMax` and `OOMScoreAdjust=-600` on a worker running alongside PostgreSQL (`OOMScoreAdjust=-200`). What happens when the worker leaks memory?',
          options: [
            {
              id: 'a',
              label: 'The worker immediately gets SIGKILLed at 256 MB while Postgres stays untouched.',
              explanation: 'Incorrect: MemoryHigh only throttles/reclaims; MemoryMax triggers hard OOM kill.',
            },
            {
              id: 'b',
              label: 'The VM thrashes heavily under memory reclaim, and when system OOM triggers, the kernel kills PostgreSQL before the worker.',
              explanation:
                'Correct! Without MemoryMax the cgroup stalls in reclaim thrashing, and -600 shields the worker relative to Postgres (-200).',
            },
            {
              id: 'c',
              label: 'Linux automatically converts MemoryHigh into virtual swap without CPU cost.',
              explanation: 'Incorrect: aggressive page reclaim drives CPU/IO PSI stalls.',
            },
            {
              id: 'd',
              label: 'OOMScoreAdjust only applies to root-owned kernel threads.',
              explanation: 'Incorrect: oom_score_adj controls victim ranking for every user-space process.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-0-1-2',
          question:
            'Why does `npm install` or `pip install` behind a corporate TLS inspection proxy fail with `UNABLE_TO_VERIFY_LEAF_SIGNATURE` and what is the proper fix?',
          options: [
            {
              id: 'a',
              label: 'The proxy re-signs TLS traffic using an enterprise Root CA missing from the tool\'s bundle; inject the corporate Root CA via `SSL_CERT_FILE` / `NODE_EXTRA_CA_CERTS`.',
              explanation:
                'Correct! Explicitly trusting the verified corporate Root CA preserves cryptographic verification without exposing traffic to arbitrary MITM attackers.',
            },
            {
              id: 'b',
              label: 'The DNS server failed to resolve IPv6; disable IPv6 in WSL2.',
              explanation: 'Incorrect: UNABLE_TO_VERIFY_LEAF_SIGNATURE occurs during X.509 TLS handshake after TCP connects.',
            },
            {
              id: 'c',
              label: 'Set `npm config set strict-ssl false` and `verify=False` permanently in CI.',
              explanation: 'Incorrect: disabling TLS validation removes all certificate and MITM protection.',
            },
            {
              id: 'd',
              label: 'Downgrade HTTPS endpoints to plain HTTP on port 80.',
              explanation: 'Incorrect: plain HTTP exposes credentials and artifacts in cleartext.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-0-1-3',
          question:
            'Why does a container entrypoint `CMD ["sh", "-c", "python worker.py"]` often die ungracefully with Exit Code 137 after a 10s delay?',
          options: [
            {
              id: 'a',
              label: '`sh` as PID 1 does not forward SIGTERM to `python`, so the orchestrator sends uncatchable SIGKILL after timeout.',
              explanation:
                'Correct! Using `exec python worker.py` or exec-form `["python", "worker.py"]` delivers SIGTERM directly to Python for graceful cleanup.',
            },
            {
              id: 'b',
              label: 'Python ignores all POSIX signals unless `uv` is installed.',
              explanation: 'Incorrect: Python handles SIGTERM via `signal.signal`; the wrapper shell swallowed it.',
            },
            {
              id: 'c',
              label: 'Exit 137 always indicates a syntax error on line 137.',
              explanation: 'Incorrect: 137 = 128 + 9 (SIGKILL).',
            },
            {
              id: 'd',
              label: 'Docker reserves Exit 137 exclusively for DNS lookup timeouts.',
              explanation: 'Incorrect: 137 indicates termination via SIGKILL (commonly OOMKill or SIGTERM timeout).',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-de-01', 'fc-de-07', 'fc-gcp-01'],
      relatedDrillIds: ['vm-systemd-memoryhigh-oomscore', 'de-load-dotenv-override'],
      relatedLabTrack: 'de',
    },
    {
      id: 'ch-0-2',
      actId: 'act-0',
      number: '0.2',
      title: 'Modern Python, uv, Strict Typing, Pydantic v2 & Hexagonal Architecture',
      subtitle: 'Reproducible uv lockfiles, mypy --strict, frozen Decimal contracts & Ports/Adapters isolation',
      estimatedMinutes: 35,
      professions: ['foundations', 'de', 'systems'],
      painFirst: {
        headline: 'Silent $0.01 ledger drift + untyped dict soup turns a tiny schema tweak into a 3-hour prod outage',
        scenario:
          'A billing ingestion script reads raw JSON dictionaries, uses `float` for invoice totals (`0.1 + 0.2 == 0.30000000000000004`), embeds `psycopg.connect(...)` right inside business validation functions, and loads `.env` with `load_dotenv(override=True)`. Unit tests mocked `dict` strings instead of `Decimal`/`UUID` -- so CI stayed green while production crashed on TypeError and drifted $412 across 40,000 invoices.',
        failureCost:
          'Financial ledger reconciliation failures, broken container env overrides in staging/prod, and tests that require spinning up a real database just to verify pure validation math.',
      },
      sections: [
        {
          heading: '1. Deterministic Environments with `uv` & `mypy --strict`',
          paragraphs: [
            'Modern Python engineering replaces slow, ad-hoc `pip install` snowflakes with `uv` (`pyproject.toml` + `uv.lock`). Every collaborator and CI runner resolves identical cryptographic wheel hashes in milliseconds offline once cached, eliminating "works on my machine" dependency drift.',
            'Static analysis with `mypy --strict` catches missing `None` guards, untyped `dict[str, Any]` leaks, and mismatched return types before code ever runs. Strict typing forces you to model domain errors explicitly at boundaries rather than discovering `KeyError` or `AttributeError` at 2 AM in a batch job.',
          ],
          bullets: [
            'Pin Python version in `.python-version` / `requires-python = ">=3.12"` and commit `uv.lock` (never commit `.venv/`).',
            'Run `uv run mypy --strict src tests` in CI so implicit `Any`, untyped defs, and unsafe optional access fail fast.',
            'Never pass `load_dotenv(override=True)` in production entrypoints; container/orchestrator environment variables must always win over local `.env` files.',
          ],
          takeaway:
            'Reproducible `uv.lock` environments plus `mypy --strict` turn runtime type bugs into instant pre-commit checks.',
        },
        {
          heading: '2. Frozen Pydantic v2 Contracts, `Decimal` Money & Quarantine Routing',
          paragraphs: [
            'IEEE-754 binary `float` cannot represent `0.10` or `19.99` exactly in base 2. In financial and data engineering pipelines, store money strictly as exact integer minor units (`amount_cents: int`) or `Decimal` with explicit scale (`Decimal("0.01")`) -- never convert through `float` first.',
            'Model ingestion events as immutable Pydantic v2 contracts (`ConfigDict(frozen=True)`) validated at the system edge. When a malformed poison-pill record fails `ValidationError`, catch it per record, emit the raw payload plus error metadata to a quarantine/DLQ sink, and keep processing healthy events.',
          ],
          bullets: [
            'Reject `float`, `NaN`, and `Infinity` on monetary fields with a `@field_validator(..., mode="before")` checking `isinstance(v, float)` before `Decimal` parsing.',
            'Derive deterministic `uuid5` IDs from immutable natural keys `(source, order_ref, sequence)` rather than random `uuid4()` so replays stay traceable.',
            'Freeze validated domain objects (`frozen=True`) so downstream pure transforms cannot accidentally mutate shared records in place.',
          ],
          takeaway:
            'Validate once at the boundary into frozen Pydantic v2 + `Decimal` DTOs, and quarantine invalid records instead of crashing the entire batch.',
        },
        {
          heading: '3. Hexagonal Architecture (Ports & Adapters)',
          paragraphs: [
            'Mixing `psycopg` SQL calls, S3/GCS clients, and file I/O directly inside business validation code makes tests slow and brittle -- worse, mocking SQLite dicts hides real driver types like `uuid.UUID` and `Decimal` (`de-postgres-uuid-mock-drift`).',
            'Hexagonal Architecture (`project-asmodeus-vc` `python-hex` style) places pure domain models and rules at the center, defining thin `typing.Protocol` Ports (`EventReaderPort`, `EventSinkPort`). Concrete Adapters (CSV/JSONL files, Postgres repositories, GCS writers) implement those Protocols at the outer shell, while fast unit tests inject faithful typed in-memory fakes and integration tests verify real driver adapters.',
          ],
          bullets: [
            'Domain layer imports ONLY standard library + Pydantic contracts -- zero `psycopg`, `google.cloud`, or `os.environ` side effects.',
            'Adapters translate driver types (`uuid.UUID`, `Decimal`, UTC `datetime`) explicitly to and from domain DTOs.',
            'Result: sub-second offline `pytest` coverage of 100% of business edge cases plus targeted adapter contract tests.',
          ],
          takeaway:
            'Depend inward on `typing.Protocol` ports so domain logic stays pure, testable in milliseconds, and decoupled from storage vendors.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'flow-ch-0-2-hex-pydantic',
          title: 'Hexagonal Boundary: Strict Pydantic v2 + Quarantine + Protocol Ports',
          subtitle: 'Trace how raw bytes are validated at the edge into immutable domain contracts while poison pills route safely to quarantine.',
          nodes: [
            {
              id: 'n-ingest',
              label: 'Inbound CSV/JSONL Adapter',
              sublabel: 'Streams raw lines + line_no',
              lane: 0,
              badge: 'Adapter In',
              accent: 'blue',
              detail:
                'Reads local CSV/JSONL or Kafka bytes without embedding business rules. Reports file/line context on parse error.',
            },
            {
              id: 'n-pydantic',
              label: 'Pydantic v2 Boundary',
              sublabel: 'frozen=True + Decimal money',
              lane: 0,
              badge: 'Contract',
              accent: 'orange',
              detail:
                'Rejects raw float money, missing keys, or negative quantities. Normalizes UUID and UTC timestamps once at entry.',
            },
            {
              id: 'n-domain',
              label: 'Pure Domain Validator',
              sublabel: 'Zero I/O, uuid5 & totals',
              lane: 0,
              badge: 'Core',
              accent: 'green',
              detail:
                'Computes deterministic uuid5 keys and aggregates exact minor-unit sums. Depends ONLY on Protocol ports.',
            },
            {
              id: 'n-port',
              label: 'Protocol Output Port',
              sublabel: 'typing.Protocol EventSinkPort',
              lane: 1,
              badge: 'Port',
              accent: 'purple',
              detail:
                'Abstract structural contract implemented by JSONL sink, Postgres adapter, or fast in-memory test fake.',
            },
            {
              id: 'n-dlq',
              label: 'Quarantine / DLQ Sink',
              sublabel: 'Raw payload + ValidationError',
              lane: 2,
              badge: 'Quarantine',
              accent: 'red',
              detail:
                'Captures poison-pill lines with exact error diagnostics so healthy rows in the same batch never stall.',
            },
            {
              id: 'n-adapter',
              label: 'Postgres / JSONL Adapter',
              sublabel: 'Typed driver normalization',
              lane: 1,
              badge: 'Adapter Out',
              accent: 'green',
              detail:
                'Writes canonical records and maps driver-native uuid.UUID / Decimal types consistently across environments.',
            },
          ],
          edges: [
            { from: 'n-ingest', to: 'n-pydantic', label: '1. Raw Row Dict', animated: true },
            { from: 'n-pydantic', to: 'n-domain', label: '2a. Valid Frozen DTO', animated: true },
            { from: 'n-pydantic', to: 'n-dlq', label: '2b. Poison Pill', dashed: true },
            { from: 'n-domain', to: 'n-port', label: '3. Emit Canonical', animated: true },
            { from: 'n-port', to: 'n-adapter', label: '4. Persist Out', animated: true },
            { from: 'n-adapter', to: 'n-domain', label: '5. Receipt Summary', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Inbound Streaming Adapter',
              activeNodeIds: ['n-ingest', 'n-pydantic'],
              activeEdgeIndices: [0],
              caption:
                'The inbound adapter streams raw CSV/JSONL rows into the Pydantic v2 contract boundary one record at a time.',
            },
            {
              title: 'Step 2: Poison-Pill Quarantine Isolation',
              activeNodeIds: ['n-pydantic', 'n-dlq'],
              activeEdgeIndices: [2],
              caption:
                'Malformed JSON or float-tainted monetary fields trigger ValidationError and route cleanly to Quarantine without crashing healthy records.',
            },
            {
              title: 'Step 3: Pure Domain Core -> Protocol Port',
              activeNodeIds: ['n-pydantic', 'n-domain', 'n-port'],
              activeEdgeIndices: [1, 3],
              caption:
                'Valid frozen DTOs enter the pure domain service, which calls only typed Protocol ports rather than concrete DB/filesystem libraries.',
            },
            {
              title: 'Step 4: Pluggable Concrete Adapter Persistence',
              activeNodeIds: ['n-port', 'n-adapter', 'n-domain'],
              activeEdgeIndices: [4, 5],
              caption:
                'Production Postgres/JSONL adapters or unit-test in-memory fakes satisfy the identical Protocol contract.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Untyped Float Dict Processing vs Frozen Hexagonal Pydantic v2 Contract',
          language: 'python',
          badLabel: 'Float Drift + Coupled I/O + Unsafe Env Override',
          badCode: `from dotenv import load_dotenv
load_dotenv(override=True)  # Clobbers Docker/Cloud Run env vars!

def process_order(raw: dict) -> float:
    total = float(raw["price"]) * int(raw["qty"])  # IEEE-754 drift!
    conn = psycopg.connect(os.environ["DB_URL"])   # Untestable coupling
    conn.execute("INSERT INTO orders VALUES (%s)", (total,))
    return total`,
          goodLabel: 'Frozen Decimal Contract + Protocol Port',
          goodCode: `from decimal import Decimal
from typing import Protocol
from pydantic import BaseModel, ConfigDict, field_validator

class OrderEvent(BaseModel):
    model_config = ConfigDict(frozen=True)
    order_ref: str
    amount: Decimal

    @field_validator("amount", mode="before")
    @classmethod
    def reject_float_money(cls, v: object) -> object:
        if isinstance(v, float):
            raise ValueError("Pass string or Decimal, never binary float")
        return v

class OrderSinkPort(Protocol):
    def write_valid(self, event: OrderEvent) -> None: ...`,
          explanation:
            'Rejecting binary floats before Decimal conversion prevents $0.01 rounding errors, while Protocol ports let you test domain logic completely offline without database mocks drifting from Postgres.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Why IEEE-754 Binary Float Fails Base-10 Money & Why Mock Types Drift',
          summary:
            'Binary base-2 exponents cannot represent `0.10` exactly, and SQLite/dict test fakes silently return `str` where Postgres returns `uuid.UUID`.',
          formula: '0.1_10 = 0.0001100110011..._2  =>  0.1 + 0.2 = 0.30000000000000004',
          deepDive: [
            'Store currency either in integer minor units (`cents: int`, e.g., MYR sen) or fixed-precision `Decimal` backed by SQL `NUMERIC(18, 2)`.',
            'Never initialize `Decimal(0.1)` from a Python float -- that copies the 53-bit binary approximation! Always use `Decimal("0.10")`.',
            'Always convert `uuid.UUID` and `Decimal` explicitly in your serialization/repository adapter so test fakes mirror production driver behavior faithfully.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-0-2-1',
          question:
            'What happens when you initialize `Decimal(0.1)` vs `Decimal("0.1")` in Python for a payment validator?',
          options: [
            {
              id: 'a',
              label: 'Both produce the exact same internal base-10 representation.',
              explanation: 'Incorrect: passing float 0.1 captures its inaccurate binary representation.',
            },
            {
              id: 'b',
              label: '`Decimal(0.1)` preserves the binary float error (`0.10000000000000000555...`), whereas `Decimal("0.1")` is exact.',
              explanation:
                'Correct! Passing a float into Decimal defeats Decimal; reject floats at the Pydantic validator boundary.',
            },
            {
              id: 'c',
              label: 'Pydantic automatically rounds all floats to 2 decimal places.',
              explanation: 'Incorrect: Pydantic does not round monetary values silently unless configured.',
            },
            {
              id: 'd',
              label: '`Decimal("0.1")` raises TypeError under `mypy --strict`.',
              explanation: 'Incorrect: `Decimal("0.1")` is the idiomatic strictly typed constructor.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-0-2-2',
          question:
            'In Hexagonal Architecture, why should domain validation functions depend on `typing.Protocol` ports instead of importing `psycopg` directly?',
          options: [
            {
              id: 'a',
              label: 'Pure domain rules stay fast, deterministic, and testable with typed in-memory adapters while DB driver quirks stay isolated in the adapter shell.',
              explanation:
                'Correct! Ports invert the dependency so storage changes or offline unit tests never touch core domain contracts.',
            },
            {
              id: 'b',
              label: 'Python `Protocol` classes automatically open Postgres connection pools at runtime.',
              explanation: 'Incorrect: Protocols are structural typing contracts checked statically by mypy.',
            },
            {
              id: 'c',
              label: '`psycopg` does not work with Python 3.12.',
              explanation: 'Incorrect: psycopg3 works cleanly on Python 3.12; the goal is architectural decoupling.',
            },
            {
              id: 'd',
              label: 'Protocols disable Pydantic validation for better speed.',
              explanation: 'Incorrect: Protocols describe interfaces between layers, orthogonal to Pydantic validation.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-0-2-3',
          question:
            'Why is `load_dotenv(override=True)` dangerous inside containerized or cloud Python services?',
          options: [
            {
              id: 'a',
              label: 'It deletes `.env` files on startup.',
              explanation: 'Incorrect: it reads `.env` into `os.environ`.',
            },
            {
              id: 'b',
              label: 'If a `.env` file slips into the build context, `override=True` overwrites production environment variables injected by Docker/Cloud Run.',
              explanation:
                'Correct! Keep `.env` in `.gitignore` and `.dockerignore`, and never set `override=True` in app startup.',
            },
            {
              id: 'c',
              label: '`override=True` disables `mypy --strict`.',
              explanation: 'Incorrect: it affects runtime environment variable precedence.',
            },
            {
              id: 'd',
              label: 'It converts all string env vars into `uuid.UUID` objects.',
              explanation: 'Incorrect: `os.environ` stores strings only.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-de-04', 'fc-de-06'],
      relatedDrillIds: ['de-postgres-uuid-mock-drift', 'de-load-dotenv-override'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'de',
    },
    {
      id: 'ch-0-3',
      actId: 'act-0',
      number: '0.3',
      title: 'Deep SQL Internals -- Execution Plans, Indexes, Window Functions & MVCC',
      subtitle: 'EXPLAIN (ANALYZE, BUFFERS), leftmost-prefix B-Trees, window analytics & ON CONFLICT traps',
      estimatedMinutes: 35,
      professions: ['foundations', 'de'],
      painFirst: {
        headline: 'Adding an index leaves queries scanning 18M rows, and ON CONFLICT DO NOTHING silently drops backfill fixes',
        scenario:
          'A dashboard query filtering `WHERE created_at >= now() - interval \'7 days\'` ignores your composite index `(tenant_id, created_at)`, spiking Cloud SQL CPU to 100%. Meanwhile, your engineer fixes a rounding bug and replays yesterday\'s events with deterministic `uuid5` keys + `ON CONFLICT DO NOTHING` -- zero SQL errors appear, yet production balances stay wrong.',
        failureCost:
          'Multi-second query latency stalls OLTP checkout traffic, while `ON CONFLICT DO NOTHING` silently discards bug-fix backfills with zero alerts.',
      },
      sections: [
        {
          heading: '1. Reading `EXPLAIN (ANALYZE, BUFFERS)` Like a Systems Engineer',
          paragraphs: [
            'Plain `EXPLAIN` prints only the query planner\'s cost guesses based on `pg_statistic` histograms. `EXPLAIN (ANALYZE, BUFFERS)` actually runs the statement (always wrap `INSERT`/`UPDATE`/`DELETE` inside `BEGIN; ... ROLLBACK;`) and reveals actual wall-clock milliseconds per node, estimated vs actual row counts, and exact 8-KB buffer page hits vs disk reads.',
            'Watch two key ratios: first, large gaps between `rows=` (planned) and `actual rows=` indicate stale `ANALYZE` statistics or correlated columns causing bad join plans (e.g., Nested Loop on 500k rows instead of Hash Join). Second, `Buffers: shared hit=42 read=98000` tells you whether hot pages sat in Postgres `shared_buffers` RAM or caused heavy storage I/O.',
          ],
          bullets: [
            'Seq Scan: Reads every heap page sequentially -- fastest when reading >15-25% of a small table, catastrophic on point lookups in 50M-row tables.',
            'Index Scan vs Index Only Scan: Index Scan hops from B-Tree leaf -> heap page for MVCC visibility; Index Only Scan skips heap fetches when all selected columns are in the index (`INCLUDE (...)`) AND the Visibility Map says the page is all-visible.',
            'Bitmap Index Scan: Batches random TIDs sorted by heap page order so medium-selectivity range scans avoid random disk thrashing.',
          ],
          takeaway:
            'Never guess why SQL is slow; inspect `EXPLAIN (ANALYZE, BUFFERS)` for plan row-estimate drift, Seq Scans, and `shared read` spikes.',
        },
        {
          heading: '2. Composite B-Tree Leftmost-Prefix Rule & Sargable Predicates',
          paragraphs: [
            'A composite B-Tree index `CREATE INDEX ON orders (tenant_id, created_at DESC)` sorts keys lexicographically: all rows for `tenant_id = A` sit grouped together ordered by `created_at DESC`. Therefore, predicates filtering `tenant_id = ?` or `tenant_id = ? AND created_at >= ?` binary-search straight to the matching leaf slice in O(log N).',
            'Conversely, filtering only `WHERE created_at >= ...` skips the leading key `tenant_id`, forcing either a slow Seq Scan or Index Scan across every tenant. Similarly, wrapping an indexed column in a non-sargable function (`WHERE DATE(created_at) = ...` or `LOWER(email) = ...`) prevents B-Tree traversal unless a matching expression index exists.',
          ],
          bullets: [
            'Column ordering rule: place equality (`=`, `IN`) columns FIRST, range (`>=`, `BETWEEN`) or `ORDER BY` sort columns LAST.',
            'Keep predicates sargable: replace `DATE(created_at) = \'2026-11-22\'` with `created_at >= \'2026-11-22\' AND created_at < \'2026-11-23\'`.',
            'Use `INCLUDE (amount_cents, status)` covering indexes for high-QPS lookups to unlock Index Only Scans without bloating the B-Tree search key.',
          ],
          takeaway:
            'Design composite B-Trees with equality keys before range/sort keys, and never wrap indexed columns in functions inside `WHERE`.',
        },
        {
          heading: '3. Window Functions, PostgreSQL MVCC & Upsert Starvation Traps',
          paragraphs: [
            'SQL window functions (`ROW_NUMBER()`, `LAG()`, `SUM(...) OVER (PARTITION BY ... ORDER BY ...)`) compute rankings, running totals, and prior-row deltas without collapsing rows like `GROUP BY`. They power top-N-per-group queries and SQL deduplication (`QUALIFY` / CTE with `ROW_NUMBER() = 1`) cleanly in one table pass.',
            'Underneath, PostgreSQL implements Multi-Version Concurrency Control (MVCC): readers never block writers and writers never block readers because `UPDATE` inserts a new row tuple (`xmin`) and marks the old tuple expired (`xmax`) rather than overwriting in place. Dead tuples wait for `VACUUM` -- if a stray `idle in transaction` session holds an old snapshot open for hours, `VACUUM` cannot reclaim dead tuples, causing severe table bloat.',
            'Finally, avoid pairing deterministic `uuid5` primary keys with `INSERT ... ON CONFLICT (event_id) DO NOTHING` when building idempotent pipelines. Because deterministic keys intentionally collide on replay, `DO NOTHING` silently drops bug-fix backfills (`de-uuid5-do-nothing-starvation`). Guard updates with monotonic `payload_version` or `source_lsn` using `ON CONFLICT ... DO UPDATE ... WHERE EXCLUDED.payload_version > target.payload_version`.',
          ],
          bullets: [
            'Use `ROW_NUMBER() OVER (PARTITION BY entity_id ORDER BY updated_at DESC, lsn DESC)` to deduplicate CDC streams deterministically.',
            'Set `idle_in_transaction_session_timeout` in Postgres so forgotten interactive sessions cannot pin MVCC `VACUUM` horizons.',
            'Replace blind `DO NOTHING` with version-guarded `DO UPDATE` so true duplicate replays are no-ops while bug-fix backfills update stale state.',
          ],
          takeaway:
            'Use MVCC-friendly short transactions, window functions for deterministic dedup, and monotonic version guards on `ON CONFLICT DO UPDATE`.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'flow-ch-0-3-sql-mvcc',
          title: 'PostgreSQL Planner, B-Tree Leftmost Prefix & MVCC Visibility Pipeline',
          subtitle: 'Compare fast composite B-Tree index seeks against non-sargable Seq Scans, MVCC tuple checks, and window/upsert execution.',
          nodes: [
            {
              id: 'n-sql',
              label: 'SQL Query + Bind Params',
              sublabel: 'WHERE tenant_id=? AND ts>=?',
              lane: 0,
              badge: 'Client',
              accent: 'blue',
              detail:
                'Parameterized SQL reaches PostgreSQL backend. Sargable predicates preserve raw column comparisons.',
            },
            {
              id: 'n-plan',
              label: 'Cost Planner & Stats',
              sublabel: 'pg_statistic histograms',
              lane: 0,
              badge: 'Planner',
              accent: 'purple',
              detail:
                'Estimates selectivity and chooses Index Scan, Bitmap Heap Scan, or Seq Scan. Stale ANALYZE yields misplanned joins.',
            },
            {
              id: 'n-btree',
              label: 'Composite B-Tree Index',
              sublabel: '(tenant_id, created_at DESC)',
              lane: 1,
              badge: 'O(log N)',
              accent: 'green',
              detail:
                'Leftmost prefix (tenant_id) seeks directly to the tenant slice sorted by created_at DESC; zero full-table scan.',
            },
            {
              id: 'n-seq',
              label: 'Full Table Seq Scan',
              sublabel: 'Skips index on DATE(col)',
              lane: 2,
              badge: 'Slow Path',
              accent: 'red',
              detail:
                'Triggered when leading column is omitted or wrapped in DATE()/LOWER(). Reads millions of heap blocks.',
            },
            {
              id: 'n-heap',
              label: 'Heap Pages & MVCC Check',
              sublabel: 'Snapshot xmin/xmax visibility',
              lane: 1,
              badge: 'MVCC',
              accent: 'orange',
              detail:
                'Checks tuple transaction visibility against active snapshot without read-write locks; old open tx blocks VACUUM.',
            },
            {
              id: 'n-window',
              label: 'Window / Versioned Upsert',
              sublabel: 'ROW_NUMBER() / DO UPDATE',
              lane: 0,
              badge: 'Result',
              accent: 'green',
              detail:
                'Executes analytical windows or monotonic payload_version guarded ON CONFLICT DO UPDATE.',
            },
          ],
          edges: [
            { from: 'n-sql', to: 'n-plan', label: '1. Parse & Estimate', animated: true },
            { from: 'n-plan', to: 'n-btree', label: '2a. Sargable Prefix', animated: true },
            { from: 'n-plan', to: 'n-seq', label: '2b. Broken Prefix', dashed: true },
            { from: 'n-btree', to: 'n-heap', label: '3a. Targeted TIDs', animated: true },
            { from: 'n-seq', to: 'n-heap', label: '3b. Scan All Pages', dashed: true },
            { from: 'n-heap', to: 'n-window', label: '4. Visible Tuples', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Query Parsing & Histogram Estimation',
              activeNodeIds: ['n-sql', 'n-plan'],
              activeEdgeIndices: [0],
              caption:
                'PostgreSQL inspects pg_statistic histograms and tests whether predicates match the leftmost prefix of any B-Tree index.',
            },
            {
              title: 'Step 2: Non-Sargable or Missing Leading Column -> Seq Scan',
              activeNodeIds: ['n-plan', 'n-seq', 'n-heap'],
              activeEdgeIndices: [2, 4],
              caption:
                'Omitting `tenant_id` or wrapping `created_at` in `DATE(created_at)` breaks index ordering, forcing a costly Seq Scan across heap buffers.',
            },
            {
              title: 'Step 3: Composite B-Tree Leftmost Prefix Hit',
              activeNodeIds: ['n-plan', 'n-btree', 'n-heap'],
              activeEdgeIndices: [1, 3],
              caption:
                'Filtering `tenant_id = $1 AND created_at >= $2` traverses O(log N) index leaves and fetches only matching heap pages.',
            },
            {
              title: 'Step 4: MVCC Visibility & Version-Guarded Execution',
              activeNodeIds: ['n-heap', 'n-window'],
              activeEdgeIndices: [5],
              caption:
                'Visible tuple versions feed window calculations or version-guarded ON CONFLICT DO UPDATE without blocking concurrent readers.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Composite Index Order & Version-Guarded Upsert vs Starvation Trap',
          language: 'sql',
          badLabel: 'Wrong Index Order + Blind DO NOTHING',
          badCode: `-- Bad: range column first + non-sargable function in query
CREATE INDEX idx_orders_bad ON orders (created_at, tenant_id);
SELECT * FROM orders WHERE DATE(created_at) = '2026-11-22' AND tenant_id = 42;

-- Bad: silently drops bug-fix replay payloads!
INSERT INTO ledger_entries (event_id, amount_cents, payload_version)
VALUES ($1, $2, $3)
ON CONFLICT (event_id) DO NOTHING;`,
          goodLabel: 'Equality-First Index + Monotonic Version Guard',
          goodCode: `-- Good: equality key first, descending range/sort second, INCLUDE for Index-Only Scan
CREATE INDEX idx_orders_tenant_ts ON orders (tenant_id, created_at DESC)
INCLUDE (amount_cents, status);

SELECT order_id, amount_cents, status
FROM orders
WHERE tenant_id = 42
  AND created_at >= TIMESTAMPTZ '2026-11-22 00:00:00Z'
  AND created_at <  TIMESTAMPTZ '2026-11-23 00:00:00Z';

-- Good: ignores duplicate/stale replays, accepts newer bug-fix versions
INSERT INTO ledger_entries AS t (event_id, amount_cents, payload_version)
VALUES ($1, $2, $3)
ON CONFLICT (event_id) DO UPDATE
SET amount_cents = EXCLUDED.amount_cents,
    payload_version = EXCLUDED.payload_version
WHERE EXCLUDED.payload_version > t.payload_version;`,
          explanation:
            'Putting tenant_id first matches the leftmost prefix, half-open UTC bounds allow B-Tree range seek, and comparing payload_version lets replays fix stale rows without overwriting newer state with stale retries.',
        },
      ],
      internalsCallouts: [
        {
          title: 'PostgreSQL MVCC Tuple Headers (`xmin`, `xmax`) & Dead Tuple Bloat',
          summary:
            'Why an innocent `idle in transaction` analytics tab can double OLTP table size and tank p99 throughput.',
          formula: 'Visible(tuple, snap) iff xmin committed < snap.xmax AND (xmax unset OR xmax > snap.xmin)',
          deepDive: [
            'Every Postgres heap row stores `xmin` (inserting transaction ID) and `xmax` (deleting/updating transaction ID).',
            'When a transaction stays open (even read-only), its `xmin` horizon pins the oldest snapshot in the cluster; `VACUUM` cannot mark newer dead tuples as reusable.',
            'Monitor `pg_stat_user_tables.n_dead_tup` and `pg_stat_activity` for `state = \'idle in transaction\'` older than a few minutes.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-0-3-1',
          question:
            'You have `CREATE INDEX idx_ev ON events (tenant_id, event_ts DESC)`. Which query CANNOT efficiently seek the leading prefix of `idx_ev`?',
          options: [
            {
              id: 'a',
              label: '`WHERE tenant_id = 9 AND event_ts >= \'2026-11-01\'`',
              explanation: 'Incorrect: specifies both leading equality key and trailing range key cleanly.',
            },
            {
              id: 'b',
              label: '`WHERE tenant_id = 9 ORDER BY event_ts DESC LIMIT 20`',
              explanation: 'Incorrect: matches the exact leftmost key and sorted descending leaf order.',
            },
            {
              id: 'c',
              label: '`WHERE event_ts >= \'2026-11-01\'` (no `tenant_id` filter)',
              explanation:
                'Correct! Skipping the leftmost column `tenant_id` prevents direct B-Tree seek.',
            },
            {
              id: 'd',
              label: '`WHERE tenant_id = 9`',
              explanation: 'Incorrect: single leading equality column satisfies the leftmost prefix.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-0-3-2',
          question:
            'Why does pairing deterministic `uuid5` keys with `INSERT ... ON CONFLICT (id) DO NOTHING` break correction backfills?',
          options: [
            {
              id: 'a',
              label: 'Deterministic keys collide on replay, so `DO NOTHING` silently drops corrected payload updates with zero errors.',
              explanation:
                'Correct! Use monotonic `payload_version` or `source_lsn` inside `ON CONFLICT ... DO UPDATE ... WHERE EXCLUDED.payload_version > target.payload_version`.',
            },
            {
              id: 'b',
              label: '`uuid5` generates random UUIDs on every Python execution.',
              explanation: 'Incorrect: uuid5 is SHA-1 deterministic, which is why the conflict triggers.',
            },
            {
              id: 'c',
              label: 'PostgreSQL rejects `uuid5` in B-Tree unique constraints.',
              explanation: 'Incorrect: uuid5 outputs standard RFC-4122 UUIDs.',
            },
            {
              id: 'd',
              label: '`DO NOTHING` rolls back the entire transaction on conflict.',
              explanation: 'Incorrect: DO NOTHING silently skips the conflicting row without error.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-0-3-3',
          question:
            'Why should you wrap `EXPLAIN (ANALYZE, BUFFERS) UPDATE ...` inside `BEGIN; ... ROLLBACK;`?',
          options: [
            {
              id: 'a',
              label: '`ANALYZE` actually executes the statement to time real buffers and row counts, so without `ROLLBACK` the write persists.',
              explanation:
                'Correct! Unlike plain `EXPLAIN`, `EXPLAIN ANALYZE` runs the full query plan against live data.',
            },
            {
              id: 'b',
              label: 'PostgreSQL throws a syntax error unless every `EXPLAIN` is inside a transaction.',
              explanation: 'Incorrect: `EXPLAIN` works standalone; the transaction is needed to undo `ANALYZE` writes.',
            },
            {
              id: 'c',
              label: '`BUFFERS` only prints output after `ROLLBACK`.',
              explanation: 'Incorrect: BUFFERS prints immediately as part of the plan output.',
            },
            {
              id: 'd',
              label: '`ROLLBACK` forces PostgreSQL to switch from Seq Scan to Index Only Scan.',
              explanation: 'Incorrect: transaction control does not alter the planner choice.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-de-03', 'fc-de-10', 'fc-de-11'],
      relatedDrillIds: ['de-uuid5-do-nothing-starvation', 'de-postgres-uuid-mock-drift'],
      relatedLabTrack: 'de',
    },
    {
      id: 'ch-0-4',
      actId: 'act-0',
      number: '0.4',
      title: 'Git Part I (Solo) -- Content-Addressable Object Model & Clean Commits',
      subtitle: 'Blobs, trees, commits, symbolic HEAD vs detached HEAD, git add -p, Conventional Commits & reflog',
      estimatedMinutes: 30,
      professions: ['foundations', 'git'],
      painFirst: {
        headline: 'Detached HEAD "loses" 3 hours of work, and a 900-line "wip fixes" commit hides a regression',
        scenario:
          'You check out a release tag to debug a prod issue, make three commits directly while in detached HEAD, then switch back to `main` -- suddenly your commits vanish from `git log`! Worse, your last commit mixed formatting changes, `.env` edits, and a feature refactor under `git add . && git commit -m "stuff"`, making code review and rollback impossible.',
        failureCost:
          'Hours of seemingly lost work, accidental leakage of `.env` credentials into immutable Git history, and unreviewable monolithic commits.',
      },
      sections: [
        {
          heading: '1. Git\'s Content-Addressable Object Graph (Blobs, Trees, Commits)',
          paragraphs: [
            'Git is not a sequential diff recorder -- it is a persistent content-addressable filesystem stored in `.git/objects/`. Every unique file body hashes into a Blob (containing raw bytes, zero filename metadata); every directory hashes into a Tree mapping filenames and Unix permissions to Blob and child Tree SHAs; and every Commit stores a root Tree SHA, zero or more parent Commit SHAs, author/committer metadata, and commit message.',
            'Because objects are addressed strictly by cryptographic hash, identical files across 50 commits share one single Blob on disk, and history forms an immutable Directed Acyclic Graph (DAG). Branch names (`main`, `feat/validator`) are simply mutable 41-byte text files under `.git/refs/heads/` containing a single commit SHA.',
          ],
          bullets: [
            'Inspect raw objects anytime offline with `git cat-file -p HEAD`, `git cat-file -p HEAD^{tree}`, and `git rev-parse HEAD`.',
            'Creating a branch (`git switch -c feat/x`) costs 41 bytes -- zero files are copied on disk.',
            'Modifying an ancestor commit changes its SHA AND every descendant commit SHA downstream in the DAG.',
          ],
          takeaway:
            'Every Git commit points to a complete immutable snapshot tree; branches are just lightweight movable labels over commits.',
        },
        {
          heading: '2. `HEAD`, Detached HEAD & Your Local Safety Net (`git reflog`)',
          paragraphs: [
            'Normally `.git/HEAD` contains a symbolic reference (`ref: refs/heads/feat/x`), so committing advances that branch pointer automatically. Checking out a tag (`git checkout v0.1.0`) or raw SHA writes the literal commit hash into `HEAD`, entering Detached HEAD state -- new commits build onto the DAG, yet no branch ref moves with them.',
            'When you later `git switch main`, those detached commits disappear from `git log` because no branch reaches them. However, Git logs every local movement of `HEAD` and branch tips inside `.git/logs/` for ~90 days. Running `git reflog` reveals the orphaned SHA so `git switch -c rescue-branch <sha>` brings every line back intact.',
          ],
          bullets: [
            'Never discard changes blindly before checking `git reflog` (or `ORIG_HEAD` right after an unwanted reset/rebase).',
            'If you accidentally commit in Detached HEAD, create a branch right there (`git switch -c feat/recovery`) before switching away.',
            'Remember: `git reflog` is strictly local to your machine -- commits never pushed or still in the working index cannot be pulled from remote.',
          ],
          takeaway:
            'Committed work in Git is almost never truly lost locally; `git reflog` tracks every `HEAD` pointer hop for ~90 days.',
        },
        {
          heading: '3. Staging Index (`git add -p`) & Conventional Commits',
          paragraphs: [
            'Git\'s three-zone model (Working Tree -> Staging Index -> Repository Object Store) lets you craft surgical commits. Instead of dumping the whole workspace with `git add .`, use `git add -p` (patch mode) to review and stage individual diff hunks -- separating a bug fix, a test, and an unrelated comment cleanup into distinct commits.',
            'Pair atomic commits with Conventional Commits (`feat(scope): ...`, `fix(scope): ...`, `test:`, `docs:`, `refactor:`, `chore:`). Structured commit messages double as machine-readable audit logs for tools like `capstones/tools/git_audit.py` and keep `git bisect` and `git revert` laser-accurate.',
          ],
          bullets: [
            'Common `git add -p` keys: `y` stage hunk, `n` skip hunk, `s` split larger hunk smaller, `e` manually edit diff.',
            'Verify staged vs unstaged diffs before committing: `git diff --staged` shows exactly what enters the next Tree object.',
            'Format: `<type>(optional-scope): <imperative subject>` -- keep subject lines <= 72 chars and explain *why* in the body.',
          ],
          takeaway:
            'Use `git add -p` + `git diff --staged` + Conventional Commits so every commit represents one clean, revertible logical change.',
        },
      ],
      visuals: [
        {
          kind: 'embedded-sim',
          id: 'sim-ch-0-4-git-dag',
          simId: 'git-dag',
          targetTrack: 'git-cloud',
          title: 'Interactive Git Commit DAG, Branching & Reflog Simulator',
          subtitle: 'Step through commits, branches, resets, and reflog recovery directly inside the embedded Git & Cloud simulator.',
        },
        {
          kind: 'animated-flow',
          id: 'flow-ch-0-4-git-objects',
          title: 'Git 3-Zone Architecture: Working Tree, Index, Object Store & Reflog',
          subtitle: 'Visualize how hunk staging builds immutable Blob/Tree/Commit objects and how reflog rescues detached commits.',
          nodes: [
            {
              id: 'n-wt',
              label: 'Working Tree',
              sublabel: 'Edited files on disk',
              lane: 0,
              badge: 'Zone 1',
              accent: 'blue',
              detail:
                'Files in your checkout directory. May mix feature code, temp debug prints, and untracked artifacts.',
            },
            {
              id: 'n-idx',
              label: 'Staging Index (.git/index)',
              sublabel: 'git add -p curated hunks',
              lane: 0,
              badge: 'Zone 2',
              accent: 'orange',
              detail:
                'Draft snapshot for the next commit. Inspect via `git diff --staged` before committing.',
            },
            {
              id: 'n-blob',
              label: 'Blob Objects',
              sublabel: 'Compressed file bytes (SHA)',
              lane: 1,
              badge: 'Object',
              accent: 'purple',
              detail:
                'Stores file contents keyed purely by content hash. Identical content across versions reuses one blob.',
            },
            {
              id: 'n-tree',
              label: 'Tree Objects',
              sublabel: 'Dir -> Blob/Tree SHA map',
              lane: 1,
              badge: 'Object',
              accent: 'purple',
              detail:
                'Represents directory structure, filenames, and file modes pointing to immutable Blobs.',
            },
            {
              id: 'n-commit',
              label: 'Commit + Branch Ref',
              sublabel: 'Tree + Parent + HEAD -> branch',
              lane: 0,
              badge: 'DAG Node',
              accent: 'green',
              detail:
                'Records snapshot root tree, parent commit(s), author metadata, and advances current branch ref.',
            },
            {
              id: 'n-reflog',
              label: 'Local git reflog',
              sublabel: '90-day HEAD movement log',
              lane: 2,
              badge: 'Safety Net',
              accent: 'yellow',
              detail:
                'Records every HEAD/branch move locally so detached or reset commits remain recoverable via SHA.',
            },
          ],
          edges: [
            { from: 'n-wt', to: 'n-idx', label: 'git add -p (hunks)', animated: true },
            { from: 'n-idx', to: 'n-blob', label: 'Hash file bytes', animated: true },
            { from: 'n-blob', to: 'n-tree', label: 'Build dir tree', animated: true },
            { from: 'n-tree', to: 'n-commit', label: 'git commit', animated: true },
            { from: 'n-commit', to: 'n-reflog', label: 'Log HEAD hop', animated: true },
            { from: 'n-reflog', to: 'n-commit', label: 'Rescue SHA', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Selective Staging with `git add -p`',
              activeNodeIds: ['n-wt', 'n-idx'],
              activeEdgeIndices: [0],
              caption:
                'Filter noisy debug lines out of the Staging Index using hunk-level staging before creating a commit.',
            },
            {
              title: 'Step 2: Content-Addressable Blobs & Trees',
              activeNodeIds: ['n-idx', 'n-blob', 'n-tree'],
              activeEdgeIndices: [1, 2],
              caption:
                'Git hashes staged file contents into Blobs and builds directory Trees mapping paths to immutable hashes.',
            },
            {
              title: 'Step 3: Commit Snapshot & Reflog Recording',
              activeNodeIds: ['n-tree', 'n-commit', 'n-reflog'],
              activeEdgeIndices: [3, 4],
              caption:
                'The new Commit links its root Tree and parent commit, advancing the active branch ref while appending to `git reflog`.',
            },
            {
              title: 'Step 4: Rescuing Orphaned / Detached Commits',
              activeNodeIds: ['n-reflog', 'n-commit'],
              activeEdgeIndices: [5],
              caption:
                'Even after switching away from Detached HEAD or an accidental reset, `git reflog` retrieves the commit SHA to re-attach a branch.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Rescuing Detached HEAD Commits & Crafting Clean Commits',
          language: 'bash',
          badLabel: 'Monolithic Staging + Lost Detached Work Panic',
          badCode: `# Dumps debug prints + secrets + unrelated fixes into one messy commit
git add .
git commit -m "wip fix"

# Switched away from detached HEAD -- panic and delete/re-clone!
git checkout main`,
          goodLabel: 'Hunk Staging + Conventional Commits + Reflog Rescue',
          goodCode: `# Stage only clean validation hunks and inspect before committing
git add -p src/validator.py
git diff --staged
git commit -m "fix(validator): reject float amounts at Pydantic edge"

# Recover commits orphaned during detached HEAD or bad reset:
git reflog -n 8
git switch -c fix/recovered-contract HEAD@{1}`,
          explanation:
            'Patch staging enforces atomic Conventional Commits, while `git reflog` preserves orphaned commits so `git switch -c` re-attaches them cleanly.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Inside `.git/`: How `HEAD` Symbolic Refs Differ from Detached SHAs',
          summary:
            'Inspecting `.git/HEAD` explains instantly why branches advance on commit while detached checkouts do not.',
          formula: 'Symbolic: cat .git/HEAD -> "ref: refs/heads/main"  |  Detached: cat .git/HEAD -> "9f8c2a..."',
          deepDive: [
            'When `.git/HEAD` holds `ref: refs/heads/<branch>`, `git commit` writes the new commit SHA into `.git/refs/heads/<branch>`.',
            'When `.git/HEAD` holds a raw 40-char SHA (detached), `git commit` overwrites `.git/HEAD` directly without updating any file under `refs/heads/`.',
            'Both cases append a line to `.git/logs/HEAD`, which `git reflog` displays in reverse chronological order.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-0-4-1',
          question:
            'You check out tag `v0.1.0`, make two commits, and run `git switch main`. `git log` on `main` does not show those two commits. How do you recover them?',
          options: [
            {
              id: 'a',
              label: 'Run `git reflog` to find the second detached commit SHA, then run `git switch -c feat/rescue <sha>`.',
              explanation:
                'Correct! `git reflog` logs every local `HEAD` update so detached commits remain reachable until garbage-collected.',
            },
            {
              id: 'b',
              label: 'Run `git clean -fdx` to restore orphaned files from `.git`.',
              explanation: 'Incorrect: `git clean -fdx` permanently deletes untracked files on disk.',
            },
            {
              id: 'c',
              label: 'Detached HEAD commits are deleted immediately when switching branches.',
              explanation: 'Incorrect: objects stay in `.git/objects` until `git gc` expires unreferenced items weeks later.',
            },
            {
              id: 'd',
              label: 'Run `git add -p` on `main`.',
              explanation: 'Incorrect: `git add -p` only stages working-tree edits.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-0-4-2',
          question: 'Which statement accurately describes a Git Commit object?',
          options: [
            {
              id: 'a',
              label: 'It stores only a line-by-line text diff against its parent commit.',
              explanation: 'Incorrect: each commit references a complete root Tree snapshot (packfiles compute deltas separately).',
            },
            {
              id: 'b',
              label: 'It stores a root Tree snapshot SHA, parent commit SHA(s), author/committer metadata, and commit message.',
              explanation:
                'Correct! Blobs hold content, Trees map directory entries, and Commits point to a full immutable Tree snapshot plus parent link(s).',
            },
            {
              id: 'c',
              label: 'It mutates its existing SHA hash whenever you add tags.',
              explanation: 'Incorrect: commits are immutable; tags create separate tag refs/objects pointing to the commit SHA.',
            },
            {
              id: 'd',
              label: 'It embeds `.git/index` and `.git/logs` inside every snapshot.',
              explanation: 'Incorrect: staging index and reflogs are strictly local workspace state, not committed objects.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-0-4-3',
          question:
            'Which workflow best isolates two unrelated fixes edited in the same file before opening a PR?',
          options: [
            {
              id: 'a',
              label: '`git add .` followed by `git commit -m "fixes"`',
              explanation: 'Incorrect: mixes unrelated edits and violates Conventional Commits.',
            },
            {
              id: 'b',
              label: 'Stage hunks selectively with `git add -p`, inspect with `git diff --staged`, and commit each fix separately with Conventional Commit subjects.',
              explanation:
                'Correct! Hunk staging keeps every commit atomic, bisectable, and individually revertible.',
            },
            {
              id: 'c',
              label: 'Commit in Detached HEAD so branches stay clean.',
              explanation: 'Incorrect: detached commits do not advance any branch.',
            },
            {
              id: 'd',
              label: 'Edit `.git/objects/` directly.',
              explanation: 'Incorrect: `.git/objects/` files are immutable zlib-compressed objects.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-git-01', 'fc-git-02', 'fc-git-03'],
      relatedDrillIds: ['git-force-push-recovery'],
      relatedLabTrack: 'git-cloud',
    },
    {
      id: 'ch-0-5',
      actId: 'act-0',
      number: '0.5',
      title: 'Git Part I (Advanced Solo) -- rebase -i, git bisect, Stash & Worktrees',
      subtitle: 'Squashing WIP noise cleanly, automated git bisect run, parallel worktrees & secret hygiene',
      estimatedMinutes: 35,
      professions: ['foundations', 'git'],
      painFirst: {
        headline: 'A secret `.env` slips into commit #3, rebase --force wipes a teammate\'s fix, and manual regression hunting wastes an afternoon',
        scenario:
          'You pushed 11 noisy `wip` commits, tried cleaning history with `git rebase -i` + blind `git push --force` (clobbering a CI/teammate commit), and spent 2 hours manually checking out commits to find which patch broke Decimal rounding. Worse, you tried hiding `.env` with `git rm .env` without checking commit history -- and `git_audit.py` flagged a secret exposure.',
        failureCost:
          'Leaked credentials stay permanently inside Git ancestor commits even after `git rm`, blind force pushes destroy remote history, and manual bug hunting wastes engineering hours.',
      },
      sections: [
        {
          heading: '1. Interactive Rebase (`git rebase -i`) & Safe `--force-with-lease`',
          paragraphs: [
            'Before requesting code review on a solo feature branch, `git rebase -i main` turns messy exploration commits into 1-3 crisp, reviewable patches. Marking noisy follow-ups as `fixup` (fold changes, discard message) or `squash` (fold changes, edit combined message) keeps history readable without losing any code.',
            'Because rebasing constructs new commit SHAs, follow the Golden Rule of Rebasing: NEVER rebase commits already merged onto shared branches like `main`. When updating an already-pushed personal PR branch after local rebase, always use `git push --force-with-lease` instead of `--force` so Git refuses to push if anyone else pushed new commits you have not fetched yet.',
          ],
          bullets: [
            '`pick`: keep commit as-is; `reword`: edit commit message; `squash`/`fixup`: fold into previous commit; `drop`: remove commit.',
            'Prefer `git push --force-with-lease` over `--force` whenever updating rebased feature branches.',
            'If a rebase goes wrong mid-flight, `git rebase --abort` restores pre-rebase state cleanly; after completion, `ORIG_HEAD` / `git reflog` recovers the original branch tip.',
          ],
          takeaway:
            'Polish local feature branches with `git rebase -i`, never rewrite shared `main`, and guard feature-branch updates with `--force-with-lease`.',
        },
        {
          heading: '2. Automated Binary Search with `git bisect run`',
          paragraphs: [
            'When tests fail on `HEAD` and you have 128 commits since the last green build, manually checking out commits takes O(N) guesswork. `git bisect` performs exact binary search across the DAG in O(log2 N) -- 128 commits take at most 7 steps!',
            'Better yet, `git bisect run uv run pytest -q tests/test_rounding.py` automates every checkout, test run, and verdict. Your test script reports exit code `0` for good commits, `1..127` (except `125`) for bad commits, and `125` if an intermediate commit cannot build/run (so bisect skips it without poisoning the search).',
          ],
          bullets: [
            'Workflow: `git bisect start` -> `git bisect bad HEAD` -> `git bisect good <known_good_sha>` -> `git bisect run <cmd>` -> `git bisect reset`.',
            'Always run `git bisect reset` when done so HEAD leaves Detached Bisect mode and returns to your branch.',
            'Keep commits atomic and buildable so `git bisect` isolates the exact culprit line change in seconds.',
          ],
          takeaway:
            'Automate regression hunting with `git bisect run pytest`; binary search finds the exact culprit commit in O(log2 N) steps.',
        },
        {
          heading: '3. Parallel Worktrees (`git worktree`) vs `git stash` & Secret Hygiene',
          paragraphs: [
            '`git stash` works for quick 2-minute interruptions, but stacked stashes quickly become forgotten patches with stale merge conflicts. For parallel work -- like testing a hotfix on `main` while your feature branch keeps running a long job -- use `git worktree add ../repo-hotfix -b fix/hotfix main`. Each worktree gets an independent checkout directory sharing one `.git` store.',
            'Finally, enforce repository hygiene BEFORE your first `git add`: commit `.gitignore` covering `.env`, `.env.*` (`!.env.example`), `.venv/`, `__pycache__/`, `.pytest_cache/`, `*.pem`, `*.key`, and `service-account.json`. Remember: running `git rm .env` only deletes the file from future commits while leaving secrets exposed in historical commit blobs -- rotate any leaked credential immediately and scrub history if needed.',
          ],
          bullets: [
            'List active worktrees with `git worktree list` and clean up finished checkouts with `git worktree remove <dir>`.',
            'Keep `.env.example` containing placeholder keys only; keep real `.env` strictly untracked.',
            'Verify solo hygiene offline using `python3 capstones/tools/git_audit.py <repo> --json --require-tag --max-direct-main 0`.',
          ],
          takeaway:
            'Use `git worktree` instead of tangled stashes for parallel checkouts, and enforce `.gitignore` + secret checks before committing.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'flow-ch-0-5-git-bisect',
          title: 'Clean Feature History, Automated `git bisect` & Parallel Worktree Flow',
          subtitle: 'Trace interactive rebase cleanup, O(log2 N) automated bisect isolation, and parallel worktree fix verification.',
          nodes: [
            {
              id: 'n-wip',
              label: 'Noisy Feature Commits',
              sublabel: 'wip / debug / typo commits',
              lane: 0,
              badge: 'Local WIP',
              accent: 'yellow',
              detail:
                'Iterative exploratory commits created during initial implementation on a private feature branch.',
            },
            {
              id: 'n-rebase',
              label: 'git rebase -i main',
              sublabel: 'Squash/fixup -> atomic PR',
              lane: 0,
              badge: 'Clean DAG',
              accent: 'blue',
              detail:
                'Replays edits into crisp Conventional Commits. Push updates only to personal feature branch with --force-with-lease.',
            },
            {
              id: 'n-bug',
              label: 'Regression Detected',
              sublabel: 'pytest fails on HEAD',
              lane: 1,
              badge: 'Incident',
              accent: 'red',
              detail:
                'A subtle bug surfaced after merging multiple commits; manual inspection across dozens of commits would waste hours.',
            },
            {
              id: 'n-bisect',
              label: 'git bisect run pytest',
              sublabel: 'O(log2 N) binary search',
              lane: 1,
              badge: 'Bisect',
              accent: 'orange',
              detail:
                'Checks out midpoint commits automatically: exit 0 = good, 1 = bad, 125 = skip unbuildable state.',
            },
            {
              id: 'n-culprit',
              label: 'Exact Culprit SHA Found',
              sublabel: 'First bad commit isolated',
              lane: 2,
              badge: 'Root Cause',
              accent: 'purple',
              detail:
                'Pinpoints the exact patch introducing the defect; record good/bad/culprit SHAs then run `git bisect reset`.',
            },
            {
              id: 'n-worktree',
              label: 'git worktree + Audit Gate',
              sublabel: 'Parallel fix + git_audit.py',
              lane: 0,
              badge: 'Verified Fix',
              accent: 'green',
              detail:
                'Open a clean worktree for the fix branch, verify tests pass, merge --no-ff, tag release, and pass git_audit.py.',
            },
          ],
          edges: [
            { from: 'n-wip', to: 'n-rebase', label: 'Squash & Reword', animated: true },
            { from: 'n-rebase', to: 'n-bug', label: 'Test Fails Post-Merge', dashed: true },
            { from: 'n-bug', to: 'n-bisect', label: 'Start good..bad', animated: true },
            { from: 'n-bisect', to: 'n-culprit', label: 'log2(N) Checks', animated: true },
            { from: 'n-culprit', to: 'n-worktree', label: 'Fix in Worktree', animated: true },
            { from: 'n-rebase', to: 'n-worktree', label: 'Pass Audit Gate', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Collapse WIP Noise via `git rebase -i`',
              activeNodeIds: ['n-wip', 'n-rebase'],
              activeEdgeIndices: [0],
              caption:
                'Combine exploratory commits into clean Conventional Commits before sharing your feature branch.',
            },
            {
              title: 'Step 2: Regression Surfaces After Feature Merge',
              activeNodeIds: ['n-rebase', 'n-bug'],
              activeEdgeIndices: [1],
              caption:
                'When a test fails on `main` across dozens of commits, identify one known `good` ancestor and `bad` HEAD.',
            },
            {
              title: 'Step 3: Automated `git bisect run pytest`',
              activeNodeIds: ['n-bug', 'n-bisect'],
              activeEdgeIndices: [2],
              caption:
                'Git splits the commit range in half automatically and runs your offline pytest assertion on each midpoint.',
            },
            {
              title: 'Step 4: Culprit Commit Pinpointed',
              activeNodeIds: ['n-bisect', 'n-culprit'],
              activeEdgeIndices: [3],
              caption:
                '`git bisect` outputs `<sha> is the first bad commit` in O(log2 N) steps; always run `git bisect reset` afterwards.',
            },
            {
              title: 'Step 5: Fix in Parallel Worktree & Pass `git_audit.py`',
              activeNodeIds: ['n-culprit', 'n-worktree', 'n-rebase'],
              activeEdgeIndices: [4, 5],
              caption:
                'Implement the fix in a dedicated branch/worktree, merge `--no-ff`, tag `v0.1.0`, and verify zero secrets with `git_audit.py`.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Automated `git bisect` + Safe Feature Branch Update vs Blind Force Push',
          language: 'bash',
          badLabel: 'Blind Force Push & Manual Checkout Guessing',
          badCode: `# DANGEROUS: overwrites un-fetched remote commits without checking
git push --force origin feat/payments

# Wasted manual guessing across 40 commits:
git checkout HEAD~15 && pytest
git checkout HEAD~8 && pytest`,
          goodLabel: 'Automated Bisect + Safe --force-with-lease + Worktree',
          goodCode: `# Binary-search 100+ commits in <= 7 steps automatically:
git bisect start HEAD v0.1.0
git bisect run uv run pytest -q tests/test_money.py
git bisect reset

# Parallel clean checkout for urgent fix without touching current dir:
git worktree add ../cap00-hotfix -b fix/decimal-contract main

# Safe force update on personal feature branch only:
git push --force-with-lease origin feat/payments`,
          explanation:
            '`--force-with-lease` verifies remote tracking state before force-updating a personal feature branch, while `git bisect run` and `git worktree` replace manual checkouts and messy stashes.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Exit Code Semantics in `git bisect run` & Secret Scrubbing Reality',
          summary:
            'Why exit code `125` keeps broken intermediate commits from skewing bisect, and why `git rm .env` leaves secrets exposed.',
          formula: 'Bisect steps = ceil(log2(N))  |  Exit 0: good  |  Exit 125: skip  |  Exit 1..127 (!=125): bad',
          deepDive: [
            'Across 1,024 commits, `git bisect` finds the exact first bad commit in just 10 test runs.',
            'If an intermediate commit fails to import due to an unrelated syntax error, wrap the bisect runner to return `125` so Git tests an adjacent commit instead.',
            'Removing a leaked secret file with `git rm .env` leaves the original Blob intact in parent commits; rotate the leaked secret immediately and rewrite history (`git filter-repo`) before pushing publicly.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-0-5-1',
          question:
            'During `git bisect run ./check.sh`, you hit an intermediate commit that fails to compile for an unrelated reason. Which exit code tells `git bisect` to skip that commit without marking it good or bad?',
          options: [
            { id: 'a', label: '0', explanation: 'Incorrect: 0 marks the commit GOOD.' },
            { id: 'b', label: '1', explanation: 'Incorrect: 1 marks the commit BAD.' },
            {
              id: 'c',
              label: '125',
              explanation:
                'Correct! Exit code 125 instructs `git bisect` to skip an untestable commit cleanly.',
            },
            { id: 'd', label: '137', explanation: 'Incorrect: 137 (>127) aborts the entire bisect session.' },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-0-5-2',
          question:
            'Why is `git push --force-with-lease` strictly safer than `git push --force` on a rebased feature branch?',
          options: [
            {
              id: 'a',
              label: 'It checks that the remote branch tip still matches your local `origin/<branch>` tracking ref before overwriting, aborting if unseen commits exist.',
              explanation:
                'Correct! It protects against silently wiping commits pushed by another collaborator or CI bot since your last fetch.',
            },
            {
              id: 'b',
              label: 'It merges remote commits automatically without creating new SHAs.',
              explanation: 'Incorrect: `--force-with-lease` still performs a force update if the lease check passes.',
            },
            {
              id: 'c',
              label: 'It bypasses GitHub branch protection on `main`.',
              explanation: 'Incorrect: never force-push shared `main`.',
            },
            {
              id: 'd',
              label: 'It strips `.env` secrets automatically during push.',
              explanation: 'Incorrect: secret hygiene must happen before committing.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-0-5-3',
          question:
            'You accidentally committed `.env` containing an API key three commits ago, then ran `git rm .env` and committed again. Why does `git_audit.py` or a security scanner still flag danger?',
          options: [
            {
              id: 'a',
              label: '`.env` remains permanently stored inside the earlier commit\'s Tree/Blob objects in Git history unless scrubbed and the credential is rotated.',
              explanation:
                'Correct! `git rm` only removes the file from future snapshots; Git history still holds the secret blob.',
            },
            {
              id: 'b',
              label: '`git rm` deletes `.gitignore` automatically.',
              explanation: 'Incorrect: `.gitignore` stays untouched.',
            },
            {
              id: 'c',
              label: 'Git encrypts `.env` only after tagging.',
              explanation: 'Incorrect: Git never encrypts blobs by filename.',
            },
            {
              id: 'd',
              label: '`.env.example` also triggers secret failure.',
              explanation: 'Incorrect: `.env.example` with non-secret placeholders is explicitly safe.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-git-04', 'fc-git-05', 'fc-git-06'],
      relatedDrillIds: ['git-force-push-recovery'],
      relatedLabTrack: 'git-cloud',
    },
  ],
};

export const CAPSTONE_0: CapstoneDefinition = {
  id: 'cap-00',
  actId: 'act-0',
  title: 'Hexagonal Data Contract Validator CLI & git bisect Proof',
  mode: 'solo',
  difficulty: 'foundation',
  estimatedHours: '3-5 hours',
  summary:
    'Build a strict, offline Hexagonal Python CLI validating CSV/JSONL financial events with frozen Pydantic v2 + Decimal money contracts, quarantine JSONL routing, mypy --strict, pytest, automated git bisect proof, and clean Git hygiene.',
  asmodeusScaffoldCmd: 'asmodeus new cap-00-contract-validator --flavor python-hex --study-mode',
  gitRequirements: [
    'Initialize `main` cleanly and develop all features/fixes on `feat/...` and `fix/...` branches merged with `--no-ff` (zero direct feature commits on `main`).',
    'Follow Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`) on every non-merge commit.',
    'Seed one intentional regression inside a multi-commit feature branch, isolate it using automated `git bisect run uv run pytest`, document SHAs in `BISECT_REPORT.md`, and fix it cleanly.',
    'Include `.gitignore` + `.env.example` (zero committed `.env`, `.venv`, `__pycache__`, or secrets), create annotated tag `v0.1.0`, and pass `git_audit.py --require-tag --max-direct-main 0`.',
  ],
  acceptanceCriteria: [
    'Hexagonal separation: pure domain models (`frozen=True`, `Decimal` money, deterministic `uuid5`) and `typing.Protocol` ports decoupled from CSV/JSONL/env adapters.',
    'Poison-pill invalid rows emit structured quarantine JSONL diagnostics without crashing healthy records; CLI honors `--strict` exit code 2 vs `--allow-quarantine` exit code 0.',
    '`uv run mypy --strict src tests` passes with 0 errors and `uv run pytest -v` passes 100% offline.',
    '`BISECT_REPORT.md` records real commit SHAs verified in `git log` from automated `git bisect run`.',
  ],
  rubric: [
    {
      id: 'hex-architecture',
      label: 'Hexagonal Architecture & Strict Typing',
      maxScore: 25,
      description:
        'Clean separation of pure domain contracts, Protocol ports, and CLI/file adapters with `mypy --strict` passing zero errors.',
    },
    {
      id: 'validator-correctness',
      label: 'Contract Validation, Quarantine & Edge Cases',
      maxScore: 20,
      description:
        'Frozen Pydantic v2 models using `Decimal` monetary validation, deterministic `uuid5` keys, quarantine JSONL output, and strict exit codes.',
    },
    {
      id: 'pytest-coverage',
      label: 'Automated Pytest Suite & Determinism',
      maxScore: 20,
      description:
        'Offline `pytest` suite covering valid records, malformed rows, floating-point traps, quarantine artifacts, and idempotent repeated runs.',
    },
    {
      id: 'git-bisect-proof',
      label: 'Seeded Regression & `git bisect` Proof',
      maxScore: 20,
      description:
        'Verifiable feature-branch regression caught by automated `git bisect run pytest`, documented in `BISECT_REPORT.md` with bad/good/culprit SHAs and fix commit.',
    },
    {
      id: 'git-hygiene-audit',
      label: 'Solo Git Hygiene & `git_audit.py` Pass',
      maxScore: 15,
      description:
        'Conventional Commits, feature branch merged `--no-ff`, annotated release tag, clean `.gitignore`, zero leaked secrets, and `audit_passed: true`.',
    },
  ],
  localSimCommand:
    'mkdir -p /tmp/beelzebub-cap-00 && git -C /tmp/beelzebub-cap-00 init -b main',
  githubModeSteps: [
    'Create a private GitHub repository (`cap-00-contract-validator`) with Branch Protection enabled on `main` (require PR before merge, block force pushes).',
    'Develop on `feat/validator-core`, `feat/perf-tweak` (with seeded bug), and `fix/bisect-decimal` branches using Conventional Commits.',
    'Merge PRs cleanly (`--no-ff` / "Create a merge commit" on GitHub so `--max-direct-main 0` passes), pull `main` locally, and tag `git tag -a v0.1.0 -m "cap-00 submission"`.',
    'Run `python3 capstones/tools/git_audit.py . --json --require-tag --max-direct-main 0 > GIT_AUDIT.json` and submit to the Solo Grader.',
  ],
  graderPrompt: `You are grading Capstone 0 (cap-00): Hexagonal Data Contract Validator & git bisect Proof.
Run these offline checks against <REPO_PATH>:
1. python3 capstones/tools/git_audit.py <REPO_PATH> --json --require-tag --max-direct-main 0
2. git -C <REPO_PATH> log --graph --oneline --decorate -n 30 && git -C <REPO_PATH> tag -n9
3. cd <REPO_PATH> && uv run mypy --strict src tests && uv run pytest -v
4. Inspect BISECT_REPORT.md and confirm bad/good/culprit SHAs match real history, plus verify pure domain Protocol ports, frozen Pydantic v2 Decimal contracts, and quarantine JSONL handling.
Output ONLY strict JSON matching CapstoneGradeRecord (capstoneId="cap-00", mode="solo", maxScore=100, passed=true iff totalScore>=80 and hygiene.clean=true) using rubric IDs: hex-architecture (25), validator-correctness (20), pytest-coverage (20), git-bisect-proof (20), git-hygiene-audit (15).`,
  specPath: 'capstones/cap-00/SPEC.md',
};
