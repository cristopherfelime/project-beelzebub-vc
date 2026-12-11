import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_0: ActDefinition = {
  id: 'act-0',
  number: 0,
  title: 'Engineering Bedrock & Solo Craft',
  subtitle: 'Linux processes & TLS networking, strict Hexagonal Python, deep SQL internals, solo Git mastery, and HTTP/Auth/testing craft',
  accent: '#38bdf8',
  professions: ['foundations', 'git', 'de', 'systems'],
  summary:
    'Build rock-solid systems intuition before touching distributed pipelines: diagnose Linux OOM kills and TLS corporate proxy errors, enforce strict mypy + Pydantic v2 hexagonal contracts, read PostgreSQL EXPLAIN (ANALYZE, BUFFERS) plans with Window/MVCC fluency, master Git objects/reflog/rebase/bisect/worktrees, and ship tested HTTP/OAuth2 services using live Linux diagnostics.',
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
      intuition: {
        analogy:
          'Think of each Linux container as a metered workshop with a hard circuit breaker (cgroup MemoryMax), a polite closing bell (SIGTERM), and a sealed ID checkpoint (TLS Root CA).',
        plainEnglish:
          'Linux isolates processes by PID, caps physical RAM (anon heap + page cache + kernel slab) through cgroup limits, terminates runaways via the OOM killer (Exit 137), and verifies encrypted network hops against explicit Root CA trust stores.',
        keyTermIds: ['cgroup', 'oom-killer', 'sigterm', 'tls', 'docker-dns'],
      },
      step1AnchorVisualId: 'struct-0-1-cgroup-memory',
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
        {
          kind: 'structural-diagram',
          variant: 'memory-budget',
          id: 'struct-0-1-cgroup-memory',
          title: 'Linux cgroup v2 Memory Budget: MemoryHigh vs MemoryMax (Exit 137)',
          subtitle:
            'Inspect how anon heap, reclaimable OS page cache, and kernel slab sum toward memory.current and trigger cgroup OOM kills.',
          presets: [
            {
              id: 'healthy-bounded',
              label: 'Healthy Bounded Container',
              totalCapacity: 1536,
              unit: 'MiB',
              softThreshold: 1200,
              hardThreshold: 1536,
              softLabel: 'High 1200',
              hardLabel: 'Max 1536',
              status: 'nominal',
              statusLabel: 'Under MemoryHigh',
              caption:
                'Total memory.current (1030 MiB) stays comfortably below MemoryHigh (1200 MiB) and MemoryMax (1536 MiB) with reclaimable OS page cache cushion.',
              segments: [
                {
                  id: 'anon-heap',
                  label: 'Anon Heap & Stack',
                  value: 580,
                  accent: 'blue',
                  detail:
                    'Private Python/Node worker RSS pages (`anon` in memory.stat). Cannot be dropped by reclaim without swap or process exit.',
                },
                {
                  id: 'page-cache',
                  label: 'OS Page Cache',
                  value: 310,
                  accent: 'green',
                  detail:
                    'Clean file-backed buffers (`file` in memory.stat). Reclaimable by the Linux kernel under pressure before OOM kills trigger.',
                },
                {
                  id: 'kernel-slab',
                  label: 'Kernel Slab & Sockets',
                  value: 140,
                  accent: 'purple',
                  detail:
                    'Kernel dentries, inodes, and TCP socket buffers (`kernel` in memory.stat) accounted against the cgroup ceiling.',
                },
              ],
            },
            {
              id: 'leaking-oom-137',
              label: 'Leaking Worker Hitting MemoryMax (Exit 137)',
              totalCapacity: 1536,
              unit: 'MiB',
              softThreshold: 1200,
              hardThreshold: 1536,
              softLabel: 'High 1200',
              hardLabel: 'Max 1536',
              status: 'critical',
              statusLabel: 'Exit 137 (SIGKILL)',
              caption:
                'Unbounded anon heap growth exhausts reclaimable page cache and breaches MemoryMax (1536 MiB), triggering an immediate cgroup-local OOM SIGKILL (128 + 9 = Exit 137).',
              segments: [
                {
                  id: 'anon-heap-leak',
                  label: 'Leaking Anon Heap',
                  value: 1380,
                  accent: 'red',
                  detail:
                    'Unbounded in-memory batch buffer pushes non-reclaimable anon RSS past MemoryHigh and MemoryMax; kernel cannot drop private heap pages.',
                },
                {
                  id: 'page-cache-reclaimed',
                  label: 'Residual Page Cache',
                  value: 220,
                  accent: 'yellow',
                  detail:
                    'Kernel aggressively reclaimed clean file cache past MemoryHigh, leaving only active/dirty pages before reclaim failed.',
                },
                {
                  id: 'kernel-slab-oom',
                  label: 'Kernel Slab & Sockets',
                  value: 260,
                  accent: 'orange',
                  detail:
                    'Active socket buffers and kernel slab overhead push cgroup memory.current to 1860 MiB (+324 MiB over MemoryMax), triggering OOM kill on highest OOMScoreAdjust victim.',
                },
              ],
            },
            {
              id: 'memory-high-stall',
              label: 'MemoryHigh Reclaim Stall (No Cap)',
              totalCapacity: 1536,
              unit: 'MiB',
              softThreshold: 1200,
              softLabel: 'High 1200',
              status: 'watch',
              statusLabel: 'PSI Reclaim Thrash',
              caption:
                'Crossing MemoryHigh (1200 MiB) without a tight MemoryMax forces heavy synchronous kswapd/PSI reclaim throttling, freezing WSL2/worker latency for minutes instead of failing fast.',
              segments: [
                {
                  id: 'anon-heap-watch',
                  label: 'Swelling Anon Heap',
                  value: 1020,
                  accent: 'orange',
                  detail:
                    'Rising private RSS pushes total usage above MemoryHigh while staying under host RAM, inducing continuous allocation stalls.',
                },
                {
                  id: 'page-cache-watch',
                  label: 'Thrashed Page Cache',
                  value: 210,
                  accent: 'yellow',
                  detail:
                    'Pages are repeatedly evicted and faulted back from disk under reclaim pressure, spiking memory PSI.',
                },
                {
                  id: 'kernel-slab-watch',
                  label: 'Kernel Slab & Sockets',
                  value: 170,
                  accent: 'purple',
                  detail:
                    'Set MemoryMax slightly above MemoryHigh and give workers positive OOMScoreAdjust so leaks fail fast before hurting Postgres.',
                },
              ],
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
          formula: 'Exit_137 = 128 + 9 (SIGKILL)  |  memory.current = anon + file + kernel <= memory.max',
          deepDive: [
            'In Linux cgroup v2, `memory.current` sums private anonymous heap/stack (`anon`), reclaimable OS page cache (`file`), and kernel slab/socket buffers (`kernel`) -- inspect exact breakdown in `/sys/fs/cgroup/.../memory.stat`.',
            'When `memory.current` reaches `memory.max` after reclaim fails, the kernel triggers a cgroup-local OOM kill immediately even if the host still has free RAM.',
            'Linux kernel OOM killer ranks victims via `oom_score` + `oom_score_adj` (-1000 immune to +1000 kill first), and bash exit status `137` always encodes `128 + signal 9 (SIGKILL)`.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Run', 'Compute Engine (GCE)', 'Secret Manager', 'Cloud Monitoring'],
        pattern:
          'Cloud Run containers enforce strict cgroup RAM limits (default 512 MiB; Exit 137 on spike) and send SIGTERM with a 10-second shutdown window before SIGKILL. Authenticate workloads using Workload Identity / ADC rather than baked static JSON key files.',
        creditGuardrail:
          'Protect both your $10/mo GDP recurring credits (us-central1) and $300 Trial: set billing budgets at 10%/25%/50%/80%, prefer scale-to-zero Cloud Run Jobs over idle Compute Engine VMs, and delete unused disks/static IPs immediately.',
        cloudCrosswalk: {
          aws: 'AWS ECS Fargate / EC2 (systemd cgroup v2), AWS Secrets Manager & CloudWatch Logs',
          azure: 'Azure Container Apps / Azure VMs, Azure Key Vault & Azure Monitor',
          altDataStack: 'Docker Compose + systemd cgroup v2 + local OpenSSL/Vault on Linux / WSL2',
        },
      },
      quiz: [
        {
          id: 'q-0-1-1',
          question:
            'Inspect this systemd unit running on the same host as PostgreSQL (`OOMScoreAdjust=-200`). What happens when the worker starts leaking heap memory?',
          codeSnippet: `[Service]
ExecStart=/usr/local/bin/batch-worker
MemoryHigh=256M
OOMScoreAdjust=-600`,
          options: [
            {
              id: 'a',
              label: 'The cgroup kills the worker instantaneously at 256 MB while keeping PostgreSQL completely insulated.',
              explanation: 'Incorrect: MemoryHigh only applies reclaim throttling; MemoryMax triggers hard cgroup OOM kills.',
            },
            {
              id: 'b',
              label: 'The host stalls in heavy memory reclaim thrashing, and system OOM kills PostgreSQL before the worker.',
              explanation:
                'Correct! Without MemoryMax, MemoryHigh throttles allocation into severe PSI reclaim thrashing, and -600 makes the worker safer than Postgres (-200).',
            },
            {
              id: 'c',
              label: 'Systemd silently promotes MemoryHigh into swap space on NVMe with zero latency impact on queries.',
              explanation: 'Incorrect: aggressive page reclaim and swapping degrade CPU and I/O PSI severely.',
            },
            {
              id: 'd',
              label: 'OOMScoreAdjust only protects root kernel threads and has no effect on user-space daemons.',
              explanation: 'Incorrect: oom_score_adj directly governs user-space victim selection during OOM kills.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-0-1-2',
          question:
            'Why does `npm install` or `pip install` behind a corporate TLS inspection proxy fail with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, and what is the proper fix?',
          options: [
            {
              id: 'a',
              label: 'Disable IPv6 inside `/etc/wsl.conf` and switch corporate package registries to plain HTTP over port 80.',
              explanation: 'Incorrect: leaf signature failures happen during X.509 TLS verification, and HTTP drops all encryption.',
            },
            {
              id: 'b',
              label: 'Set `npm config set strict-ssl false` and `NODE_TLS_REJECT_UNAUTHORIZED=0` inside container Dockerfiles permanently.',
              explanation: 'Incorrect: disabling TLS validation globally exposes credentials and packages to active MITM attacks.',
            },
            {
              id: 'c',
              label: 'Flush `/etc/resolv.conf` cache because Docker embedded DNS blocks intermediate X.509 certificate downloads.',
              explanation: 'Incorrect: DNS resolves names before TCP connects; TLS certificates arrive during the TLS ServerHello.',
            },
            {
              id: 'd',
              label: 'Append the corporate Root CA PEM and export `SSL_CERT_FILE` / `NODE_EXTRA_CA_CERTS` to trust only that CA.',
              explanation:
                'Correct! Injecting the verified enterprise Root CA into runtime trust bundles preserves full cryptographic verification.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-0-1-3',
          question:
            'In production Kubernetes/Cloud Run logs, why does this container entrypoint consistently terminate with Exit Code 137 after a 10-second shutdown delay?',
          codeSnippet: `FROM python:3.12-slim
COPY worker.py /app/worker.py
CMD ["sh", "-c", "python /app/worker.py"]`,
          options: [
            {
              id: 'a',
              label: '`sh` runs as PID 1 and swallows SIGTERM, so the runtime sends uncatchable SIGKILL after grace timeout.',
              explanation:
                'Correct! `137 = 128 + 9` (SIGKILL). Using `exec python ...` or exec-form `["python", "/app/worker.py"]` delivers SIGTERM straight to Python.',
            },
            {
              id: 'b',
              label: 'CPython automatically ignores SIGTERM inside slim Docker base images unless `signal.SIGKILL` is trapped explicitly.',
              explanation: 'Incorrect: SIGKILL cannot be trapped by any process, and Python handles SIGTERM normally when it receives it.',
            },
            {
              id: 'c',
              label: 'Docker reserves Exit Code 137 exclusively for DNS timeout failures on container shutdown hooks.',
              explanation: 'Incorrect: 137 always means termination by signal 9 (SIGKILL), typically timeout or OOMKill.',
            },
            {
              id: 'd',
              label: 'Shell form automatically drops VSZ virtual address mappings, forcing Python into an unrecoverable page fault.',
              explanation: 'Incorrect: virtual address mappings work identically; signal forwarding by PID 1 `sh` is the issue.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-0-1-4',
          question:
            'A batch worker crashes with OOMKill in a container configured with `memory.max = 1073741824` (1 GiB). Given its cgroup v2 `memory.stat` snapshot below, why did it hit the limit when its heap RSS looked small?',
          codeSnippet: `anon 314572800        # 300 MiB private heap
file 671088640        # 640 MiB cached Parquet reads
kernel 146800640      # 140 MiB kernel slab/buffers`,
          options: [
            {
              id: 'a',
              label: 'Virtual address space (`VSZ`) exceeded 1 GiB when Python imported dynamic C shared libraries.',
              explanation: 'Incorrect: cgroup v2 charges resident memory (`anon + file + kernel`), not unbacked VSZ mappings.',
            },
            {
              id: 'b',
              label: 'cgroup v2 ignores `anon` heap and enforces `memory.max` solely against swap allocation.',
              explanation: 'Incorrect: `anon` is directly counted inside `memory.current`.',
            },
            {
              id: 'c',
              label: '`memory.current` equals `anon + file + kernel` (~1080 MiB total), and unreclaimed page cache plus slab pushed it over 1 GiB.',
              explanation:
                'Correct! Under cgroup v2, `memory.current = anon + file + kernel`; active page cache (`file`) and kernel slab count toward the cap.',
            },
            {
              id: 'd',
              label: 'Kernel OOM killer multiplies `anon` by 4x whenever `file` cache exceeds 500 MiB.',
              explanation: 'Incorrect: cgroup v2 sums actual pages without multiplying `anon`.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-0-1-5',
          question:
            'A Python worker inside Docker Compose fails connecting to `localhost:5432`, even though Postgres runs in a sibling container on port 5432. Which diagnostic sequence isolates the root cause fastest?',
          options: [
            {
              id: 'a',
              label: 'Increase `OOMScoreAdjust` to +500 and reinstall `certifi` inside the worker virtual environment.',
              explanation: 'Incorrect: neither OOM priority nor TLS CA stores cause container loopback routing failures.',
            },
            {
              id: 'b',
              label: 'Target service DNS (`postgres:5432`), verify `getent hosts postgres`, test TCP with `nc -zv`, then check TLS chain.',
              explanation:
                'Correct! `localhost` inside a container points to its own loopback namespace; debugging DNS -> TCP -> TLS isolates the boundary cleanly.',
            },
            {
              id: 'c',
              label: 'Run `openssl s_client -connect localhost:5432` first because PostgreSQL connections fail on missing corporate Root CAs.',
              explanation: 'Incorrect: TCP to `localhost:5432` refuses immediately before TLS can start because Postgres lives in another container.',
            },
            {
              id: 'd',
              label: 'Send `SIGHUP` to PID 1 inside the Postgres container so Docker merges loopback interfaces across containers.',
              explanation: 'Incorrect: container network namespaces never merge loopback via signals.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-de-01', 'fc-de-07', 'fc-gcp-01', 'fc-theory-16'],
      relatedDrillIds: ['vm-systemd-memoryhigh-oomscore', 'de-load-dotenv-override'],
      relatedIncidentPaths: ['incidents/inc-01-oom-exit137'],
      relatedDsaKatas: ['CircularRingBuffer'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'de',
      relatedLabTab: 'dns',
    },
    {
      id: 'ch-0-2',
      actId: 'act-0',
      number: '0.2',
      title: 'Modern Python, uv, Strict Typing, Pydantic v2 & Hexagonal Architecture',
      subtitle: 'Reproducible uv lockfiles, mypy --strict, frozen Decimal contracts & Ports/Adapters isolation',
      estimatedMinutes: 35,
      professions: ['foundations', 'de', 'systems'],
      intuition: {
        analogy:
          'Treat your domain core like a cleanroom assembly line: a strict customs desk (Pydantic v2 + Decimal) inspects every inbound crate and diverts damaged poison pills to quarantine before they touch pure business math.',
        plainEnglish:
          'Pin dependencies with uv lockfiles, enforce mypy --strict with exact Decimal money, validate payloads once at system edges into frozen Pydantic contracts, and isolate pure domain logic behind typing.Protocol ports so tests run in milliseconds without live databases.',
        keyTermIds: ['pydantic', 'hexagonal-architecture', 'data-contract', 'dlq', 'idempotency'],
      },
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
            'Given this Pydantic v2 financial model, why does passing `{"order_ref": "ord_1", "amount": 19.99}` raise a validation error rather than accepting `float` directly into `Decimal`?',
          codeSnippet: `class OrderEvent(BaseModel):
    model_config = ConfigDict(frozen=True)
    order_ref: str
    amount: Decimal

    @field_validator("amount", mode="before")
    @classmethod
    def reject_float_money(cls, v: object) -> object:
        if isinstance(v, float):
            raise ValueError("Pass string or Decimal, never binary float")
        return v`,
          options: [
            {
              id: 'a',
              label: 'Pydantic v2 `frozen=True` prohibits `Decimal` fields unless `arbitrary_types_allowed=True` is set.',
              explanation: 'Incorrect: Pydantic v2 supports `Decimal` natively with `frozen=True`.',
            },
            {
              id: 'b',
              label: '`mode="before"` validators execute only after Pydantic converts raw strings into IEEE-754 doubles.',
              explanation: 'Incorrect: `mode="before"` inspects the raw input object prior to type coercion.',
            },
            {
              id: 'c',
              label: 'Binary `float` cannot represent `19.99` exactly; passing a float copies rounding error into `Decimal`.',
              explanation:
                'Correct! Always pass string `"19.99"`, exact `Decimal("19.99")`, or integer minor units (`1999`), never binary `float`.',
            },
            {
              id: 'd',
              label: 'JSON parsers only allow base-10 fixed-point numbers when `mypy --strict` disables strict float coercion.',
              explanation: 'Incorrect: standard JSON parses floats into IEEE-754 unless `parse_float=Decimal` or string fields are used.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-0-2-2',
          question:
            'In Hexagonal Architecture, why should domain validation functions depend on `typing.Protocol` ports instead of importing `psycopg` directly?',
          options: [
            {
              id: 'a',
              label: 'Core rules stay pure and testable with typed in-memory fakes while DB driver types stay isolated in adapters.',
              explanation:
                'Correct! Ports invert dependencies so unit tests run in milliseconds without database mocks drifting from Postgres types.',
            },
            {
              id: 'b',
              label: 'Python `Protocol` classes automatically spin up pooled `psycopg` connections lazily when `mypy --strict` passes.',
              explanation: 'Incorrect: Protocols are purely structural type contracts checked statically and never open DB pools.',
            },
            {
              id: 'c',
              label: 'Importing `psycopg` inside domain modules disables Pydantic `ConfigDict(frozen=True)` immutability checks.',
              explanation: 'Incorrect: Pydantic immutability is independent of imports; the goal is isolating I/O and testability.',
            },
            {
              id: 'd',
              label: '`Protocol` ports bypass `ValidationError` parsing so invalid CSV rows propagate straight to PostgreSQL.',
              explanation: 'Incorrect: boundary validation runs inside adapters/entry DTOs before calling domain services.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-0-2-3',
          question:
            'Look at this staging startup snippet. Why can it pass local tests cleanly yet trigger an outage after deploying to Cloud Run or Kubernetes?',
          codeSnippet: `import os
from dotenv import load_dotenv

load_dotenv(override=True)
DB_URL = os.environ["DB_URL"]`,
          options: [
            {
              id: 'a',
              label: '`load_dotenv(override=True)` deletes `.env` files inside the container layer upon process exit code 0.',
              explanation: 'Incorrect: `load_dotenv` reads files into `os.environ` without deleting them.',
            },
            {
              id: 'b',
              label: '`os.environ["DB_URL"]` converts connection strings into frozen Pydantic models silently.',
              explanation: 'Incorrect: `os.environ` stores plain strings only.',
            },
            {
              id: 'c',
              label: 'Calling `load_dotenv` disables `uv.lock` cryptographic wheel verification during container runtime.',
              explanation: 'Incorrect: `uv.lock` resolves packages at build/install time, unrelated to runtime `.env` loading.',
            },
            {
              id: 'd',
              label: 'A stray `.env` in the image clobbers production env vars injected by Cloud Run/K8s.',
              explanation:
                'Correct! Keep `.env` out of images via `.dockerignore` and never pass `override=True` in production code.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-0-2-4',
          question:
            'When an ingestion batch of 50,000 CSV rows hits 3 malformed records mid-file, what is the resilient Hexagonal behavior?',
          options: [
            {
              id: 'a',
              label: 'Abort the entire batch immediately with an unhandled `ValidationError` and delete partial output files.',
              explanation: 'Incorrect: crashing on one poison pill stalls 49,997 healthy events unless `--strict` fail-fast mode is explicitly requested.',
            },
            {
              id: 'b',
              label: 'Catch `ValidationError` per row, emit diagnostics to quarantine sink, and commit healthy rows.',
              explanation:
                'Correct! Per-record quarantine isolates poison pills with full diagnostics while keeping valid pipeline throughput moving.',
            },
            {
              id: 'c',
              label: 'Coerce invalid amounts silently to `Decimal("0.00")` and generate random `uuid4()` keys so database inserts succeed.',
              explanation: 'Incorrect: silent zero coercion corrupts ledgers and `uuid4()` breaks deterministic replay traceability.',
            },
            {
              id: 'd',
              label: 'Disable `frozen=True` on `OrderEvent` so downstream pure transforms can patch missing fields in place.',
              explanation: 'Incorrect: mutating unvalidated DTOs spreads schema bugs downstream rather than fixing or quarantining bad input.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-0-2-5',
          question:
            'Why do teams pair `uv.lock` with `mypy --strict` and deterministic `uuid5` keys in Python data pipelines?',
          options: [
            {
              id: 'a',
              label: 'Identical package hashes, static `None`/`Any` type guards, and repeatable surrogate IDs across replays.',
              explanation:
                'Correct! `uv.lock` ensures deterministic environments, `mypy --strict` catches boundary type bugs early, and `uuid5` makes retries traceable.',
            },
            {
              id: 'b',
              label: '`uv.lock` compiles Python bytecode into native Rust LLVM binaries to bypass the CPython GIL automatically.',
              explanation: 'Incorrect: `uv` manages reproducible Python packages and environments, not native compilation.',
            },
            {
              id: 'c',
              label: '`mypy --strict` enforces runtime schema validation on incoming JSON payloads without requiring Pydantic.',
              explanation: 'Incorrect: `mypy` is purely static compile-time checking; Pydantic validates untrusted runtime data.',
            },
            {
              id: 'd',
              label: '`uuid5` relies on `datetime.now()` entropy so repeated runs produce distinct keys for deduplication.',
              explanation: 'Incorrect: `uuid5` hashes a namespace plus natural keys deterministically so identical inputs always yield the same UUID.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-de-04', 'fc-de-06'],
      relatedDrillIds: ['de-postgres-uuid-mock-drift', 'de-load-dotenv-override'],
      relatedExercisePath: 'exercises/python',
      relatedDsaKatas: ['BoundedTTLCache', 'SlidingWindowRateLimiter'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'de',
      relatedLabTab: 'kafka',
    },
    {
      id: 'ch-0-3',
      actId: 'act-0',
      number: '0.3',
      title: 'Deep SQL Internals -- Execution Plans, Indexes, Window Functions & MVCC',
      subtitle: 'EXPLAIN (ANALYZE, BUFFERS), leftmost-prefix B-Trees, window analytics & ON CONFLICT traps',
      estimatedMinutes: 35,
      professions: ['foundations', 'de'],
      intuition: {
        analogy:
          'A composite B-Tree is a phonebook sorted strictly by city then last name, while MVCC gives every reader a timestamped photograph of the ledger so concurrent writers never stall queries.',
        plainEnglish:
          'Read EXPLAIN (ANALYZE, BUFFERS) to spot Seq Scans and row-estimate drift, order composite B-Tree keys with equality before range/sort using sargable predicates, compute rankings with window functions, and keep transactions short so MVCC VACUUM reclaims dead tuples cleanly.',
        keyTermIds: ['mvcc', 'sargable', 'covering-index', 'btree', 'window-function', 'vacuum'],
      },
      step1AnchorVisualId: 'struct-0-3-mvcc-snapshot',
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
          subtitle: 'Compare fast composite B-Tree index seeks against non-sargable Seq Scans, MVCC tuple checks, and window/upsert execution — then practice live queries in Data Engineering Lab -> SQL & Design Crucible.',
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
        {
          kind: 'structural-diagram',
          variant: 'timeline-lanes',
          id: 'struct-0-3-mvcc-snapshot',
          title: 'PostgreSQL MVCC Snapshot Visibility (xmin / xmax)',
          subtitle:
            'Inspect how concurrent readers evaluate tuple xmin/xmax headers against their snapshot horizon without blocking writers.',
          presets: [
            {
              id: 'snapshot-blocks-torn-reads',
              label: 'Snapshot Blocks Torn Reads',
              xAxisLabel: 'Transaction ID (XID) & Commit Timeline ->',
              status: 'nominal',
              statusLabel: 'Consistent Snapshot',
              caption:
                'Tx 101 captures snapshot horizon xid<=101 at BEGIN. Even after Tx 102 commits v2 (xmin=102) and stamps v1 xmax=102, Tx 101 keeps reading v1 cleanly without row locks.',
              lanes: [
                { id: 'lane-reader', label: 'Tx 101 (Reader)' },
                { id: 'lane-writer', label: 'Tx 102 (Writer)' },
                { id: 'lane-v1', label: 'Tuple v1 ($100)' },
                { id: 'lane-v2', label: 'Tuple v2 ($150)' },
              ],
              events: [
                {
                  id: 'r-snap',
                  laneIndex: 0,
                  label: 'BEGIN (snap<=101)',
                  startPct: 4,
                  endPct: 30,
                  accent: 'blue',
                  detail:
                    'Tx 101 opens a REPEATABLE READ snapshot recording active xids; only tuples committed with xmin<=101 are visible.',
                },
                {
                  id: 'r-read',
                  laneIndex: 0,
                  label: 'SELECT -> sees v1 ($100)',
                  startPct: 62,
                  endPct: 96,
                  accent: 'green',
                  detail:
                    'Tx 101 skips v2 because xmin=102 is newer than its snapshot, and still reads v1 because xmax=102 was not committed in its snapshot.',
                },
                {
                  id: 'w-upd',
                  laneIndex: 1,
                  label: 'UPDATE + COMMIT (xid=102)',
                  startPct: 24,
                  endPct: 58,
                  accent: 'orange',
                  detail:
                    'Tx 102 appends heap tuple v2 (xmin=102), stamps v1 xmax=102, flushes WAL, and commits without waiting on Tx 101.',
                },
                {
                  id: 'v1-live',
                  laneIndex: 2,
                  label: 'xmin=90, xmax=0 (live)',
                  startPct: 0,
                  endPct: 58,
                  accent: 'green',
                  detail:
                    'Original committed tuple written by xid=90; visible to every active snapshot.',
                },
                {
                  id: 'v1-exp',
                  laneIndex: 2,
                  label: 'xmax=102 (pinned by 101)',
                  startPct: 58,
                  endPct: 96,
                  accent: 'yellow',
                  detail:
                    'Expired for future snapshots by Tx 102, yet VACUUM cannot reclaim this tuple until Tx 101 finishes.',
                },
                {
                  id: 'v2-new',
                  laneIndex: 3,
                  label: 'xmin=102, xmax=0 (future)',
                  startPct: 34,
                  endPct: 96,
                  accent: 'purple',
                  detail:
                    'Committed replacement version visible to snapshots started after Tx 102 commits, invisible to Tx 101.',
                },
              ],
              markers: [
                { id: 'm-snap', label: 'Snap xid<=101', atPct: 16, accent: 'blue' },
                { id: 'm-commit', label: 'Tx 102 COMMIT', atPct: 58, accent: 'orange' },
                { id: 'm-end', label: 'Tx 101 END', atPct: 90, accent: 'green' },
              ],
            },
            {
              id: 'uncommitted-aborted-invisible',
              label: 'Uncommitted / Aborted Tuple Invisible',
              xAxisLabel: 'Transaction ID (XID) & Rollback Timeline ->',
              status: 'watch',
              statusLabel: 'Dead Tuple Bloat',
              caption:
                'Tx 103 writes tuple v2 (xmin=103) then hits ROLLBACK. Concurrent readers never observe dirty uncommitted data, and the aborted tuple becomes dead bloat awaiting VACUUM.',
              lanes: [
                { id: 'lane-reader', label: 'Tx 104 (Reader)' },
                { id: 'lane-writer', label: 'Tx 103 (Writer)' },
                { id: 'lane-v1', label: 'Tuple v1 ($100)' },
                { id: 'lane-v2', label: 'Tuple v2 ($999)' },
              ],
              events: [
                {
                  id: 'r-dirty-check',
                  laneIndex: 0,
                  label: 'SELECT (ignores xid=103)',
                  startPct: 30,
                  endPct: 62,
                  accent: 'green',
                  detail:
                    'While Tx 103 is in flight, pg_xact marks xid=103 in-progress, so Tx 104 ignores v2 and reads committed v1 ($100).',
                },
                {
                  id: 'r-post-abort',
                  laneIndex: 0,
                  label: 'SELECT -> still v1',
                  startPct: 68,
                  endPct: 98,
                  accent: 'blue',
                  detail:
                    'After ROLLBACK, tuple hint bits mark v2 aborted so subsequent readers skip v2 without checking pg_xact again.',
                },
                {
                  id: 'w-in-flight',
                  laneIndex: 1,
                  label: 'BEGIN + UPDATE (uncommitted)',
                  startPct: 6,
                  endPct: 50,
                  accent: 'orange',
                  detail:
                    'Tx 103 writes tentative heap version v2 (xmin=103) and marks v1 xmax=103 before encountering a failure.',
                },
                {
                  id: 'w-abort',
                  laneIndex: 1,
                  label: 'ROLLBACK',
                  startPct: 52,
                  endPct: 74,
                  accent: 'red',
                  detail:
                    'PostgreSQL records xid=103 as ABORTED in pg_xact; v1 xmax=103 is invalidated and v1 remains live.',
                },
                {
                  id: 'v1-survives',
                  laneIndex: 2,
                  label: 'xmin=90 (xmax=103 aborted -> stays LIVE)',
                  startPct: 0,
                  endPct: 98,
                  accent: 'green',
                  detail:
                    'Because xid=103 rolled back, Postgres ignores xmax=103 and keeps Tuple v1 visible to every transaction.',
                },
                {
                  id: 'v2-inprog',
                  laneIndex: 3,
                  label: 'xmin=103 (invisible)',
                  startPct: 16,
                  endPct: 52,
                  accent: 'yellow',
                  detail:
                    'Uncommitted heap tuple is strictly invisible to concurrent transactions, preventing dirty reads.',
                },
                {
                  id: 'v2-dead',
                  laneIndex: 3,
                  label: 'DEAD tuple -> VACUUM reclaims',
                  startPct: 54,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'Aborted tuple consumes heap bytes until autovacuum reclaims it; long idle-in-transaction sessions delay cleanup and drive bloat.',
                },
              ],
              markers: [
                { id: 'm-dirty', label: 'No Dirty Read', atPct: 38, accent: 'green' },
                { id: 'm-abort', label: 'xid=103 ABORT', atPct: 62, accent: 'red' },
              ],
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
INCLUDE (order_id, amount_cents, status);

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
        {
          title: 'Correlated Subqueries vs CTE + Window Functions (Dedup, Gaps-and-Islands & Running Balance)',
          language: 'sql',
          badLabel: 'O(N^2) Correlated Subquery + Ambiguous Default RANGE Frame',
          badCode: `-- Slow correlated scan + fails on duplicate timestamps without tie-breakers!
SELECT a.account_id, a.event_ts,
       (SELECT SUM(b.delta_cents)
        FROM ledger b
        WHERE b.account_id = a.account_id AND b.event_ts <= a.event_ts) AS running_cents
FROM ledger a;`,
          goodLabel: 'Single-Pass CTEs: ROW_NUMBER Dedup + LAG Session Gaps + ROWS Running Sum',
          goodCode: `WITH deduped AS (
    SELECT *,
           ROW_NUMBER() OVER (
               PARTITION BY account_id, event_id
               ORDER BY updated_at DESC, source_lsn DESC
           ) AS rn
    FROM raw_ledger_events
),
session_flagged AS (
    SELECT account_id, event_id, event_ts, delta_cents,
           CASE
               WHEN LAG(event_ts) OVER (PARTITION BY account_id ORDER BY event_ts, event_id) IS NULL
                 OR event_ts - LAG(event_ts) OVER (PARTITION BY account_id ORDER BY event_ts, event_id)
                    > INTERVAL '30 minutes'
               THEN 1 ELSE 0
           END AS is_new_island
    FROM deduped
    WHERE rn = 1
)
SELECT account_id,
       event_id,
       SUM(is_new_island) OVER (
           PARTITION BY account_id ORDER BY event_ts, event_id
           ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
       ) AS session_island_id,
       SUM(delta_cents) OVER (
           PARTITION BY account_id ORDER BY event_ts, event_id
           ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
       ) AS running_balance_cents
FROM session_flagged;`,
          explanation:
            'CTEs decompose complex transformations cleanly: `ROW_NUMBER()` deduplicates per entity key in one sort pass, `LAG()` + cumulative `SUM(is_new_island)` assigns gaps-and-islands session IDs, and `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` prevents SQL default `RANGE` mode from lumping equal timestamps together.',
        },
      ],
      internalsCallouts: [
        {
          title: 'PostgreSQL MVCC Tuple Headers (`xmin`, `xmax`) & Dead Tuple Bloat',
          summary:
            'Why an innocent `idle in transaction` analytics tab can double OLTP table size and tank p99 throughput.',
          formula:
            'Visible(tuple, snap) iff (xmin committed AND xmin < snap.xmax AND xmin not in snap.xip[]) AND (xmax unset OR xmax aborted OR xmax >= snap.xmax OR xmax in snap.xip[])',
          deepDive: [
            'Every Postgres heap row stores `xmin` (inserting transaction ID) and `xmax` (deleting/updating transaction ID). A snapshot records `snap.xmin`, `snap.xmax` (first unassigned txid), and `snap.xip[]` (concurrent in-flight txids below `snap.xmax`).',
            'A tuple is visible to `snap` only if its creator `xmin` committed strictly before `snap.xmax` and is NOT in `snap.xip[]`, AND its deleter `xmax` is either unset, aborted, `>= snap.xmax`, or still in `snap.xip[]`.',
            'When a transaction stays open (even read-only), its `snap.xmin` pins the oldest active horizon in the cluster; `VACUUM` cannot mark newer dead tuples as reusable. Monitor `pg_stat_user_tables.n_dead_tup` and `pg_stat_activity` for `state = \'idle in transaction\'`.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-0-3-1',
          question:
            'You create the composite index below on a 50M-row table. Which `WHERE` clause CANNOT binary-seek the leading prefix of `idx_ev`?',
          codeSnippet: `CREATE INDEX idx_ev ON events (tenant_id, event_ts DESC);`,
          options: [
            {
              id: 'a',
              label: '`WHERE tenant_id = 9 AND event_ts >= \'2026-11-01\' AND event_ts < \'2026-11-08\'`',
              explanation: 'Incorrect: leading equality key `tenant_id` plus half-open range on `event_ts` seeks the B-Tree cleanly.',
            },
            {
              id: 'b',
              label: '`WHERE tenant_id = 9 ORDER BY event_ts DESC LIMIT 20`',
              explanation: 'Incorrect: matches the exact leading prefix and descending leaf order without sorting.',
            },
            {
              id: 'c',
              label: '`WHERE event_ts >= \'2026-11-01\'` (filtering without `tenant_id`)',
              explanation:
                'Correct! Omitting the leftmost key `tenant_id` prevents B-Tree prefix seek across the sorted composite index.',
            },
            {
              id: 'd',
              label: '`WHERE tenant_id = 9 AND status = \'PAID\'`',
              explanation: 'Incorrect: the leftmost equality predicate `tenant_id = 9` still uses `idx_ev` before filtering `status`.',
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
              label: '`uuid5` derives random Version-4 entropy on each run, creating duplicate primary rows instead of updating.',
              explanation: 'Incorrect: `uuid5` hashes inputs deterministically via SHA-1, which is why replays collide on `id`.',
            },
            {
              id: 'b',
              label: 'PostgreSQL B-Tree unique indexes reject RFC-4122 `uuid5` values whenever `ON CONFLICT` targets `id`.',
              explanation: 'Incorrect: PostgreSQL handles `uuid5` values identically to any other `UUID` column.',
            },
            {
              id: 'c',
              label: '`DO NOTHING` immediately aborts the enclosing transaction and rolls back earlier inserts in the same batch.',
              explanation: 'Incorrect: `DO NOTHING` quietly skips conflicting rows with zero SQL errors.',
            },
            {
              id: 'd',
              label: 'Deterministic keys collide on replay, so `DO NOTHING` drops updated payloads silently.',
              explanation:
                'Correct! Guard upserts via `ON CONFLICT (id) DO UPDATE ... WHERE EXCLUDED.payload_version > target.payload_version`.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-0-3-3',
          question:
            'Compare `SUM(delta_cents) OVER (PARTITION BY acct ORDER BY event_ts)` (default frame) vs adding `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` when two rows share the exact same `event_ts`. What differs?',
          codeSnippet: `-- Row 1: acct=1, ts='2026-11-22T10:00:00Z', id='a', delta=500
-- Row 2: acct=1, ts='2026-11-22T10:00:00Z', id='b', delta=200`,
          options: [
            {
              id: 'a',
              label: 'Default SQL windowing uses `ROWS`, whereas adding `ROWS BETWEEN` converts the query into a `GROUP BY` aggregate.',
              explanation: 'Incorrect: default frame with `ORDER BY` is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, not `ROWS`.',
            },
            {
              id: 'b',
              label: 'Default `RANGE` merges equal timestamps (700/700), whereas `ROWS` with tie-breaker outputs 500 then 700.',
              explanation:
                'Correct! `RANGE` merges ties on `ORDER BY` keys; explicit `ORDER BY event_ts, id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` gives deterministic step balances.',
            },
            {
              id: 'c',
              label: '`ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` forces a PostgreSQL `Seq Scan` by disabling B-Tree indexes.',
              explanation: 'Incorrect: window frame modes control peer inclusion, not index sargability.',
            },
            {
              id: 'd',
              label: 'Both frames throw a PostgreSQL runtime error whenever two rows within a partition share identical `event_ts`.',
              explanation: 'Incorrect: SQL allows duplicate `ORDER BY` timestamps cleanly under both `RANGE` and `ROWS`.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-0-3-4',
          question:
            'Under PostgreSQL MVCC, transaction `tx=105` holds a snapshot where `snap.xmax = 110` and `snap.xip = [104, 108]`. A heap tuple has `xmin = 104` (already committed after `snap` was taken) and `xmax = 0`. Is this tuple visible to `tx=105`?',
          codeSnippet: `Snapshot (tx=105): snap.xmin = 104, snap.xmax = 110, snap.xip = [104, 108]
Tuple header:      xmin = 104 (committed after snap start), xmax = 0`,
          options: [
            {
              id: 'a',
              label: 'No -- `xmin = 104` is listed in `snap.xip[]` as still active when the snapshot was acquired.',
              explanation:
                'Correct! `Visible(tuple, snap)` requires `xmin < snap.xmax` AND `xmin not in snap.xip[]`; concurrent tx 104 was uncommitted at snapshot time.',
            },
            {
              id: 'b',
              label: 'Yes -- any committed transaction with `xmin < snap.xmax` becomes visible to open snapshots immediately.',
              explanation: 'Incorrect: ignoring `snap.xip[]` would cause dirty/non-repeatable reads of concurrent transactions.',
            },
            {
              id: 'c',
              label: 'Yes -- `xmax = 0` overrides `snap.xip[]` checks for newly inserted tuples during `Index Only Scan`.',
              explanation: 'Incorrect: `xmax = 0` only means the row was not deleted; `xmin` visibility must still pass.',
            },
            {
              id: 'd',
              label: 'No -- `xmin = 104` is rejected solely because `104 >= snap.xmin` triggers a deadlock rollback.',
              explanation: 'Incorrect: `snap.xmin` marks the oldest active xid in `xip`, not a visibility exclusion cutoff.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-0-3-5',
          question:
            'Why should engineers wrap `EXPLAIN (ANALYZE, BUFFERS) DELETE FROM events WHERE ...` inside `BEGIN; ... ROLLBACK;`?',
          options: [
            {
              id: 'a',
              label: 'PostgreSQL raises a syntax error unless every `EXPLAIN` statement executes inside an explicit transaction block.',
              explanation: 'Incorrect: `EXPLAIN` runs standalone without explicit `BEGIN`; `ANALYZE` side effects require rollback.',
            },
            {
              id: 'b',
              label: '`BUFFERS` only prints `shared hit`/`shared read` counts after `ROLLBACK` flushes shared buffers.',
              explanation: 'Incorrect: buffer telemetry prints immediately inside the plan output before commit or rollback.',
            },
            {
              id: 'c',
              label: '`ANALYZE` runs the write against live tables to measure real timing, so `ROLLBACK` undoes it.',
              explanation:
                'Correct! Plain `EXPLAIN` only estimates costs, whereas `EXPLAIN (ANALYZE, BUFFERS)` runs the query for real.',
            },
            {
              id: 'd',
              label: 'Wrapping in `ROLLBACK` instructs the cost planner to prefer `Index Only Scan` over `Bitmap Index Scan`.',
              explanation: 'Incorrect: transaction rollback does not change planner costing rules.',
            },
          ],
          correctOptionId: 'c',
        },
      ],
      unlocksFlashcardIds: ['fc-de-03', 'fc-de-10', 'fc-de-11', 'fc-de-16', 'fc-de-17'],
      relatedDrillIds: ['de-uuid5-do-nothing-starvation', 'de-postgres-uuid-mock-drift'],
      relatedExercisePath: 'exercises/sql-de',
      relatedIncidentPaths: ['incidents/inc-02-sql-seqscan-scd2'],
      relatedDsaKatas: ['asof_binary_search', 'merge_session_intervals'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'de',
      relatedLabTab: 'crucible',
    },
    {
      id: 'ch-0-4',
      actId: 'act-0',
      number: '0.4',
      title: 'Git Part I (Solo) -- Content-Addressable Object Model & Clean Commits',
      subtitle: 'Blobs, trees, commits, symbolic HEAD vs detached HEAD, git add -p, Conventional Commits & reflog',
      estimatedMinutes: 30,
      professions: ['foundations', 'git'],
      intuition: {
        analogy:
          'Git is not a linear tape of text diffs -- it is an immutable vault of sealed snapshot photographs linked by cryptographic hashes, with sticky-note branch labels and a 90-day local black-box recorder (reflog).',
        plainEnglish:
          'Every commit freezes a full directory Tree of content-addressed Blobs; branches and HEAD are tiny movable pointers, git add -p curates atomic Conventional Commits through the staging index, and git reflog rescues detached HEAD commits locally.',
        keyTermIds: ['git-object-model', 'reflog', 'conventional-commits', 'git-revert', 'git-bisect'],
      },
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
            'Look at this terminal sequence. Why did `git log` on `main` suddenly stop showing the two commits you just authored?',
          codeSnippet: `$ git checkout v0.1.0
Note: switching to 'v0.1.0'. You are in 'detached HEAD' state.
$ git commit -m "fix(cli): handle empty lines"
$ git commit -m "test(cli): add empty line regression"
$ git switch main
$ git log -n 3 --oneline   # Neither commit appears!`,
          options: [
            {
              id: 'a',
              label: 'Tag checkouts disable `.git/objects/` compression, causing `git switch` to discard uncommitted Tree blobs automatically.',
              explanation: 'Incorrect: Git wrote valid commit objects; `HEAD` simply moved back to `main` without moving any branch ref over them.',
            },
            {
              id: 'b',
              label: '`git switch main` runs `git clean -fdx` when leaving a tag, wiping detached commits permanently off disk.',
              explanation: 'Incorrect: `git switch` never invokes `git clean` and detached commits survive in `.git/objects/` and `git reflog`.',
            },
            {
              id: 'c',
              label: 'Commits made on tags attach directly to `.git/refs/tags/v0.1.0` rather than appearing inside `git log main`.',
              explanation: 'Incorrect: tags stay immutable; detached commits moved `HEAD` directly without updating any tag or branch ref.',
            },
            {
              id: 'd',
              label: 'Detached HEAD has no branch ref; run `git reflog` and `git switch -c fix/rescue <sha>` to recover.',
              explanation:
                'Correct! `git reflog` logs every local `HEAD` movement for ~90 days so orphaned commits can be re-attached cleanly.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-0-4-2',
          question: 'Which statement accurately describes a Git Commit object inside `.git/objects/`?',
          codeSnippet: `$ git cat-file -p HEAD
tree 4b825dc642cb6eb9a060e54bf8d69288fbee4904
parent 91a3d8c219c8e12b4f212d39ac0e08a7d6f12b11
author Jeremie <jeremie@local> 1763900000 +0800
committer Jeremie <jeremie@local> 1763900000 +0800

feat(domain): enforce Decimal rounding scale`,
          options: [
            {
              id: 'a',
              label: 'It stores solely a unified line-by-line diff patch relative to its parent commit SHA.',
              explanation: 'Incorrect: every commit points to a complete immutable root Tree snapshot (packfiles compute deltas internally later).',
            },
            {
              id: 'b',
              label: 'It points to an immutable root Tree snapshot, parent commit SHA(s), metadata, and message.',
              explanation:
                'Correct! Blobs store raw file bytes, Trees map filenames/modes, and Commits point to a full Tree snapshot plus parent pointers.',
            },
            {
              id: 'c',
              label: 'It embeds `.git/index` staging markers and local `.git/logs/HEAD` reflog lines inside the commit payload.',
              explanation: 'Incorrect: the staging index and reflog are strictly local workspace state and are never stored inside commit objects.',
            },
            {
              id: 'd',
              label: 'It mutates its own SHA-1/SHA-256 commit hash whenever an annotated tag is later created pointing to it.',
              explanation: 'Incorrect: commits are immutable; annotated tags create a separate tag object pointing to the unchanging commit SHA.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-0-4-3',
          question: 'Which staging workflow isolates two unrelated fixes edited in the same Python module before committing?',
          options: [
            {
              id: 'a',
              label: 'Run `git add .` followed by `git commit -m "wip fixes"` so both patches stay grouped cleanly.',
              explanation: 'Incorrect: staging the entire file mixes unrelated edits and breaks Conventional Commit atomicity.',
            },
            {
              id: 'b',
              label: 'Switch into Detached HEAD for the second bug fix so `main` avoids receiving mixed hunks.',
              explanation: 'Incorrect: Detached HEAD does not split working-tree hunks and orphans commits from branch refs.',
            },
            {
              id: 'c',
              label: 'Stage hunks via `git add -p`, verify `git diff --staged`, and commit each fix separately.',
              explanation:
                'Correct! Hunk staging (`y`, `n`, `s`) keeps every Conventional Commit atomic, reviewable, and safely bisectable.',
            },
            {
              id: 'd',
              label: 'Edit zlib blobs inside `.git/objects/` manually before calling `git rev-parse HEAD` to rebuild trees.',
              explanation: 'Incorrect: `.git/objects/` entries are immutable content-addressed blobs and must never be edited by hand.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-0-4-4',
          question:
            'Why does creating 20 branches in a 500 MB repository via `git switch -c feat/experiment` cost almost zero disk space and execute instantaneously?',
          options: [
            {
              id: 'a',
              label: 'A Git branch under `.git/refs/heads/` is just a 41-byte file holding a commit SHA, copying zero workspace files.',
              explanation:
                'Correct! Branches are tiny mutable pointers over the shared immutable object graph in `.git/objects/`.',
            },
            {
              id: 'b',
              label: 'Git leaves new branches empty until `git push` allocates remote Tree objects on GitHub.',
              explanation: 'Incorrect: local branches immediately point to the current commit SHA locally without remote round-trips.',
            },
            {
              id: 'c',
              label: 'Git deduplicates branches by replacing working-tree directories with read-only OS hardlinks inside `.git/index`.',
              explanation: 'Incorrect: `.git/index` is a single staging snapshot; creating a branch writes only the 41-byte ref pointer.',
            },
            {
              id: 'd',
              label: 'Branch creation triggers an automatic `git gc` packfile rewrite across all Blob objects on disk.',
              explanation: 'Incorrect: creating a branch touches zero packfiles or Blob objects.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-0-4-5',
          question:
            'What happens to descendant commits if you amend (`git commit --amend`) an older ancestor commit on a branch?',
          options: [
            {
              id: 'a',
              label: 'Only the amended commit message updates while all commit SHAs downstream stay unchanged in `.git/objects/`.',
              explanation: 'Incorrect: commit hashes incorporate parent SHA, tree SHA, timestamps, and message.',
            },
            {
              id: 'b',
              label: 'Git overwrites the original commit blob in place while keeping identical parent pointers across teammates.',
              explanation: 'Incorrect: Git objects are immutable; rewriting history constructs brand-new commit SHAs.',
            },
            {
              id: 'c',
              label: 'Branches sharing that ancestor automatically fast-forward across remotes without needing push operations.',
              explanation: 'Incorrect: local history rewrites diverge from remote branches until explicitly updated.',
            },
            {
              id: 'd',
              label: 'Its content-addressable SHA changes and every descendant commit gets a brand-new SHA downstream in the DAG.',
              explanation:
                'Correct! Because every commit hash commits over its parent SHA, rewriting an ancestor changes all descendant SHAs.',
            },
          ],
          correctOptionId: 'd',
        },
      ],
      unlocksFlashcardIds: ['fc-git-01', 'fc-git-02', 'fc-git-03'],
      relatedDrillIds: ['git-force-push-recovery'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'git-cloud',
      relatedLabTab: 'git',
    },
    {
      id: 'ch-0-5',
      actId: 'act-0',
      number: '0.5',
      title: 'Git Part I (Advanced Solo) -- rebase -i, git bisect, Stash & Worktrees',
      subtitle: 'Squashing WIP noise cleanly, automated git bisect run, parallel worktrees & secret hygiene',
      estimatedMinutes: 35,
      professions: ['foundations', 'git'],
      intuition: {
        analogy:
          'Interactive rebase polishes rough draft notes before publishing, git bisect plays a binary-search guessing game across commit history, and git worktree opens a second workbench sharing the same tool chest.',
        plainEnglish:
          'Squash noisy local feature commits with git rebase -i and update personal PR branches safely via --force-with-lease, isolate regressions in O(log2 N) steps with automated git bisect run, and use parallel worktrees plus pre-commit .gitignore hygiene instead of tangled stashes.',
        keyTermIds: ['git-rebase', 'git-bisect', 'git-worktree', 'reflog', 'conventional-commits'],
      },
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
            'Look at this `git bisect run` check wrapper. When an intermediate commit fails to import due to an unrelated syntax error, which exit code tells `git bisect` to skip that commit without marking it good or bad?',
          codeSnippet: `#!/usr/bin/env bash
set -u
python3 -m py_compile src/validator.py || exit ???
uv run pytest -q tests/test_money.py`,
          options: [
            {
              id: 'a',
              label: '`exit 0` so Git advances the midpoint toward `HEAD` cleanly.',
              explanation: 'Incorrect: exit code `0` tells `git bisect` the commit is GOOD, misclassifying broken states.',
            },
            {
              id: 'b',
              label: '`exit 1` so Git inspects earlier ancestors before the syntax error.',
              explanation: 'Incorrect: exit code `1` marks the commit BAD, blaming the wrong commit as the regression.',
            },
            {
              id: 'c',
              label: '`exit 125` so Git skips that untestable commit and picks an adjacent revision.',
              explanation:
                'Correct! Exit `125` is reserved in `git bisect run` for untestable commits; `0` = good, `1..127 (!=125)` = bad.',
            },
            {
              id: 'd',
              label: '`exit 137` so Git aborts only the current midpoint and continues searching.',
              explanation: 'Incorrect: exit codes `>127` (like `137`) abort the entire `git bisect run` session immediately.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-0-5-2',
          question: 'Why is `git push --force-with-lease` strictly safer than `git push --force` on a rebased feature branch?',
          options: [
            {
              id: 'a',
              label: 'It verifies remote tip matches your local `origin/<branch>` ref first, aborting if unseen commits exist.',
              explanation:
                'Correct! `--force-with-lease` prevents overwriting a teammate or CI commit pushed since your last `git fetch`.',
            },
            {
              id: 'b',
              label: 'It merges unseen remote commits into your feature branch automatically without generating new commit SHAs.',
              explanation: 'Incorrect: `--force-with-lease` still performs a force update when the lease matches; it aborts if divergent.',
            },
            {
              id: 'c',
              label: 'It creates an annotated SemVer tag automatically on `main` whenever `git rebase -i` squashes WIP commits.',
              explanation: 'Incorrect: tags are never created by `--force-with-lease`, and you should never force-push shared `main`.',
            },
            {
              id: 'd',
              label: 'It strips ignored `.env` credentials from historical Tree objects on the fly during remote upload.',
              explanation: 'Incorrect: Git push transfers committed blobs verbatim; secret hygiene must happen prior to commit.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-0-5-3',
          question:
            'Look at this interactive rebase plan. How do you collapse `fix typo` into `feat(core): parse decimal amounts` while discarding its redundant message?',
          codeSnippet: `pick 3a11f02 feat(core): parse decimal amounts
???? 8c91d44 wip: fix decimal typo`,
          options: [
            {
              id: 'a',
              label: 'Replace `????` with `drop` so the typo fix diff is removed cleanly from `feat(core)`.',
              explanation: 'Incorrect: `drop` throws away the commit changes completely, reintroducing the typo bug.',
            },
            {
              id: 'b',
              label: 'Replace `????` with `reword` so both commits stay separate with formatted Conventional Commit subjects.',
              explanation: 'Incorrect: `reword` keeps two separate commits instead of collapsing the WIP fix into its parent.',
            },
            {
              id: 'c',
              label: 'Replace `????` with `edit` and run `git clean -fdx` while paused inside Detached HEAD.',
              explanation: 'Incorrect: `git clean -fdx` deletes untracked local files and does not fold commits together.',
            },
            {
              id: 'd',
              label: 'Replace `????` with `fixup` (`f`), folding changes into `3a11f02` while keeping only the first message.',
              explanation:
                'Correct! `fixup` merges the diff into the previous commit and discards the noisy WIP commit message.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-0-5-4',
          question:
            'You accidentally committed `.env` containing an API key three commits ago, then ran `git rm .env && git commit -m "chore: remove env"`. Why do secret scanners still flag a leak?',
          options: [
            {
              id: 'a',
              label: '`git rm .env` appends the secret value into `.gitignore` comments automatically during staging.',
              explanation: 'Incorrect: `git rm` updates only the index and working tree without modifying `.gitignore`.',
            },
            {
              id: 'b',
              label: 'The secret Blob stays inside ancestor commit Trees unless you rotate the key and scrub history.',
              explanation:
                'Correct! Every historical Git snapshot remains immutable; rotate exposed credentials immediately and scrub with `git filter-repo` if unpushed.',
            },
            {
              id: 'c',
              label: 'Adding `.env.example` with dummy placeholder keys causes `git_audit.py` to treat `.env` as unencrypted.',
              explanation: 'Incorrect: `.env.example` with non-secret placeholders is encouraged and never leaks real secrets.',
            },
            {
              id: 'd',
              label: 'Git retains deleted `.env` secrets inside `.git/refs/tags/` even when zero tags exist.',
              explanation: 'Incorrect: the secret persists inside the ancestor Commit/Tree/Blob DAG in `.git/objects/`.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-0-5-5',
          question:
            'You are mid-feature with uncommitted changes and need to test an urgent hotfix on `main` without tangling `git stash` patches. Which command gives a clean isolated checkout?',
          options: [
            {
              id: 'a',
              label: 'Run `git commit -am "wip"` followed by `git rebase --onto main HEAD~1` in the same folder.',
              explanation: 'Incorrect: rebasing mid-feature moves your branch tip and mixes workspace state in one directory.',
            },
            {
              id: 'b',
              label: 'Run `git checkout --detach main` over your dirty working tree so uncommitted files carry across cleanly.',
              explanation: 'Incorrect: carrying dirty feature edits onto Detached `main` risks conflicts and polluting the hotfix.',
            },
            {
              id: 'c',
              label: 'Run `git worktree add ../repo-hotfix -b fix/urgent main`, share `.git`, and remove it afterward.',
              explanation:
                'Correct! `git worktree` creates an independent directory for `fix/urgent` sharing one local `.git` store.',
            },
            {
              id: 'd',
              label: 'Copy `.git/index` manually into a sibling directory and run `git bisect reset` inside both checkouts.',
              explanation: 'Incorrect: copying `.git/index` manually corrupts working-tree assumptions; `git worktree` manages linked checkouts natively.',
            },
          ],
          correctOptionId: 'c',
        },
      ],
      unlocksFlashcardIds: ['fc-git-04', 'fc-git-05', 'fc-git-06'],
      relatedDrillIds: ['git-force-push-recovery'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'git-cloud',
      relatedLabTab: 'git',
    },
    {
      id: 'ch-0-6',
      actId: 'act-0',
      number: '0.6',
      title: 'Testing Discipline, HTTP/REST & Auth (OAuth2/JWT) and Live Linux Diagnostics',
      subtitle: 'pytest fixtures/Hypothesis/Testcontainers fidelity, HTTP timeouts/idempotency/JWT JWKS & strace/ss/lsof/tcpdump/Bash safety',
      estimatedMinutes: 35,
      professions: ['foundations', 'systems', 'de'],
      intuition: {
        analogy:
          'An Idempotency-Key is a unique receipt number so retried payments never double-charge, while offline JWKS verification checks a tamper-proof passport stamp against a public registry over a verified TLS tunnel.',
        plainEnglish:
          'Combine fast Hexagonal pytest and Hypothesis property tests with real Postgres Testcontainers, enforce explicit HTTP timeouts and Idempotency-Key headers on retries, validate JWT signatures against cached JWKS keys with an explicit algorithm allowlist, and triage live sockets with ss, lsof, strace, and strict Bash guards.',
        keyTermIds: ['jwt', 'tls', 'idempotency', 'hexagonal-architecture', 'exactly-once'],
      },
      step1AnchorVisualId: 'struct-0-6-tls-jwt-flow',
      painFirst: {
        headline: 'SQLite Mocks Hide Postgres Failures, Retries Double-Bill Without Idempotency-Key & Unquoted Bash Wipes Data',
        scenario:
          'A team passes 100% of unit tests mocking Postgres with SQLite dicts, only to crash in prod on `UUID`/`NUMERIC` drift (`de-postgres-uuid-mock-drift`). Meanwhile their HTTP client omits timeouts and `Idempotency-Key` (double-charging on retry), their auth verifier skips checking JWT `alg` against an allowlist (`alg: "none"`), and a cleanup Bash script missing `set -euo pipefail` expands an empty `$TARGET_DIR` inside `rm -rf`.',
        failureCost:
          'Duplicate customer billing on transient network retries, trivial authentication bypasses, silent test blind spots, and stalled production sockets with zero live diagnostic visibility.',
      },
      sections: [
        {
          heading: '1. Testing Discipline: pytest Fixtures, Property Tests (Hypothesis) & Testcontainers Fidelity',
          paragraphs: [
            'Good tests do not just assert happy-path dictionary returns--they isolate edge cases fast and match real driver semantics. Use `@pytest.fixture` with `tmp_path` / `monkeypatch` for clean per-test isolation and `@pytest.mark.parametrize` to cover negative amounts, null keys, Unicode, and rounding boundaries concisely without copy-pasting test functions.',
            'For invariants that must hold across all inputs (like round-trip serialization, decimal quantization, or consistent hashing balance), **Hypothesis** property-based testing generates hundreds of adversarial edge cases (`Decimal("0.00")`, empty strings, surrogate boundaries) automatically. Finally, never trust SQLite/dict mocks for SQL dialect, `uuid.UUID`, `ON CONFLICT`, or constraint fidelity: run adapter integration tests against real PostgreSQL/Redpanda containers via **Testcontainers** (or Docker Compose) cleanly.',
          ],
          bullets: [
            'Keep unit tests in milliseconds via Hexagonal Protocol in-memory fakes that return exact `uuid.UUID` and `Decimal` types.',
            'Add a targeted Testcontainers suite for SQL migrations, `EXPLAIN` plans, and `ON CONFLICT` upserts.',
          ],
          takeaway:
            'Pair parameterized pytest + Hypothesis property tests in pure domain cores with Testcontainers adapter tests against real Postgres.',
        },
        {
          heading: '2. HTTP/REST Timeouts, Retries with Idempotency-Key & OAuth2 / JWT JWKS Verification',
          paragraphs: [
            'Every outbound HTTP client (`httpx.Client` / `requests`) MUST declare explicit connect and read timeouts (`httpx.Timeout(connect=2.0, read=10.0, write=5.0, pool=2.0)`)--defaulting to infinite timeouts wedges worker pools when upstream servers hang silently. When retrying `POST`/`PUT` mutations on `429`/`502`/`503`/`504` (never retry `400`/`401`/`403`/`422`!), generate ONE deterministic `Idempotency-Key` per logical operation so server retries return the cached result instead of double-billing.',
            'For OAuth2 / OIDC authentication, APIs verify bearer **JWT** tokens (`header.payload.signature`) fetched against the identity provider **JWKS** public keys. Always enforce an explicit `algorithms=["RS256"]` (or `["EdDSA"]`) allowlist, verify `exp`, `nbf`, `iss`, and `aud` claims strictly, and NEVER trust the token\'s unverified `alg` header (`alg: "none"` or RS256-to-HS256 key-confusion attacks).',
          ],
          bullets: [
            'Pass `Idempotency-Key` outside retry loops so every retry attempt shares the exact same key.',
            'Separate `401 Unauthorized` (missing/expired/invalid token) from `403 Forbidden` (valid identity lacking required scope/role).',
          ],
          takeaway:
            'Bound every HTTP call with explicit timeouts + `Idempotency-Key` on retries, and verify JWTs strictly against pinned JWKS keys and an explicit `algorithms` allowlist.',
        },
        {
          heading: '3. Live Linux Diagnostics (`ss`, `lsof`, `strace`, `tcpdump`, `jq`) & Safe Bash',
          paragraphs: [
            'When containers stall or refuse connections in staging, reach straight for kernel/socket diagnostics rather than guessing: `ss -tulpn` inspects listening TCP/UDP sockets and owning PIDs; `lsof -i :5432` or `lsof -p <pid>` reveals open files, leaked sockets, and deleted-but-unclosed disk hogs; `strace -f -e trace=network,file -p <pid>` traces exact failing syscalls (`ECONNREFUSED`, `ENOENT`, `EACCES`); `tcpdump -ni any port 5432` verifies raw packet flow; and `jq` parses structured JSON logs cleanly.',
            'When writing operational Bash wrappers, ALWAYS start with `set -euo pipefail`, set `IFS=$\'\\n\\t\'`, double-quote every expansion (`"\${var}"`, especially `rm -rf "\${DIR:?}/sub"`), and clean temp files via `trap cleanup EXIT`. Remember without `pipefail`, `cmd_that_fails | tee log` exits `0` and hides CI/ETL failures!',
          ],
          bullets: [
            '`ss -tan state time-wait` / `established` diagnoses port exhaustion or upstream keep-alive leaks immediately.',
            '`set -euo pipefail`: `-e` exits on error, `-u` fails on unset variables, `-o pipefail` propagates failures across pipes.',
          ],
          takeaway:
            'Diagnose stalled sockets and failing syscalls with `ss`, `lsof`, `strace`, `tcpdump`, and `jq`, and harden Bash scripts with `set -euo pipefail` + quoted expansions.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'flow-ch-0-6-http-auth-diag',
          title: 'Hardened HTTP/REST Request, JWT JWKS Auth & Linux Socket Diagnostic Path',
          subtitle: 'Trace bounded HTTP retries with Idempotency-Key, strict JWT/JWKS validation, and ss/lsof/strace debugging.',
          nodes: [
            {
              id: 'n-client',
              label: 'Bounded HTTP Client',
              sublabel: 'Timeout + Idempotency-Key',
              lane: 0,
              badge: 'Client',
              accent: 'blue',
              detail:
                'Sets explicit connect/read timeouts and attaches a stable Idempotency-Key across jittered retries on 429/5xx.',
            },
            {
              id: 'n-jwks',
              label: 'OAuth2 JWKS Gate',
              sublabel: 'alg=["RS256"] + aud/iss/exp',
              lane: 0,
              badge: 'AuthN/AuthZ',
              accent: 'purple',
              detail:
                'Verifies asymmetric RS256/EdDSA signature against cached JWKS public keys; rejects alg="none" or HS256 confusion attacks.',
            },
            {
              id: 'n-api',
              label: 'Idempotent API + DB',
              sublabel: 'Dedup key + Testcontainers',
              lane: 0,
              badge: 'Service',
              accent: 'green',
              detail:
                'Stores idempotency outcome atomically in Postgres; adapter verified via Testcontainers + pytest/Hypothesis.',
            },
            {
              id: 'n-diag',
              label: 'Live Linux Triage',
              sublabel: 'ss / lsof / strace / tcpdump',
              lane: 2,
              badge: 'Diagnostics',
              accent: 'orange',
              detail:
                'Inspects bound sockets (`ss -tulpn`), leaked FDs (`lsof`), failing syscalls (`strace`), and JSON logs (`jq`).',
            },
            {
              id: 'n-bash',
              label: 'Safe Bash Ops Wrapper',
              sublabel: 'set -euo pipefail + trap',
              lane: 1,
              badge: 'Shell Guard',
              accent: 'yellow',
              detail:
                'Prevents silent pipe failures and empty-variable expansion disasters inside CI/cron wrappers.',
            },
          ],
          edges: [
            { from: 'n-client', to: 'n-jwks', label: '1. Bearer JWT + Timeout', animated: true },
            { from: 'n-jwks', to: 'n-api', label: '2. Verified Claims + Key', animated: true },
            { from: 'n-api', to: 'n-client', label: '3. Cached Idempotent Resp', animated: true },
            { from: 'n-client', to: 'n-diag', label: '4a. Timeout / RST Triage', dashed: true },
            { from: 'n-bash', to: 'n-client', label: '4b. Hardened Cron Invoke', animated: true },
            { from: 'n-bash', to: 'n-diag', label: '4c. Pipe Fail Caught', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Timeout-Bounded Request + Idempotency-Key',
              activeNodeIds: ['n-client', 'n-jwks'],
              activeEdgeIndices: [0],
              caption:
                'Outbound HTTP sets explicit connect/read limits and stamps one stable `Idempotency-Key` before any retry loop.',
            },
            {
              title: 'Step 2: Strict JWKS Signature & Claims Gate',
              activeNodeIds: ['n-jwks', 'n-api'],
              activeEdgeIndices: [1],
              caption:
                'Server enforces an explicit `algorithms=["RS256"]` allowlist plus `iss`, `aud`, and `exp` checks before touching state.',
            },
            {
              title: 'Step 3: Safe Retry Deduplication & Adapter Fidelity',
              activeNodeIds: ['n-api', 'n-client'],
              activeEdgeIndices: [2],
              caption:
                'Network timeouts retrying the same `Idempotency-Key` return the recorded outcome without duplicating ledger rows.',
            },
            {
              title: 'Step 4: Live Triage (`ss`, `lsof`, `strace`, `tcpdump`) & Safe Bash',
              activeNodeIds: ['n-client', 'n-diag', 'n-bash'],
              activeEdgeIndices: [3, 4, 5],
              caption:
                'When links stall, inspect live sockets/syscalls and wrap automation in `set -euo pipefail` so failures surface immediately.',
            },
          ],
        },
        {
          kind: 'structural-diagram',
          variant: 'timeline-lanes',
          id: 'struct-0-6-tls-jwt-flow',
          title: 'TLS 1.3 Handshake, Trust Store Verification & Offline JWKS Gate',
          subtitle:
            'Compare end-to-end verified TLS 1.3 + RS256 JWKS auth against missing proxy Root CA fail-closed aborts and unsafe strict-ssl=false downgrades.',
          presets: [
            {
              id: 'verified-tls-jwks',
              label: 'Verified TLS 1.3 + JWKS',
              xAxisLabel: 'Request Handshake & Verification Sequence ->',
              status: 'nominal',
              statusLabel: 'End-to-End Verified',
              caption:
                'TLS verifies server identity against explicit Root CA PEMs before any Bearer JWT leaves the client; the API then verifies RS256 signatures offline via cached JWKS keys.',
              lanes: [
                { id: 'lane-client', label: 'HTTP Client' },
                { id: 'lane-tls', label: 'TLS / CA Store' },
                { id: 'lane-jwks', label: 'API JWKS Gate' },
                { id: 'lane-api', label: 'Ledger Service' },
              ],
              events: [
                {
                  id: 'c-hello',
                  laneIndex: 0,
                  label: 'TCP + ClientHello',
                  startPct: 2,
                  endPct: 26,
                  accent: 'blue',
                  detail:
                    'Client sets explicit connect/read timeouts and initiates TCP + TLS 1.3 ClientHello with SNI hostname.',
                },
                {
                  id: 't-chain',
                  laneIndex: 1,
                  label: 'Verify X.509 Chain',
                  startPct: 22,
                  endPct: 48,
                  accent: 'green',
                  detail:
                    'Validates server leaf cert and intermediates against OS/SSL_CERT_FILE Root CA bundle and SAN hostname.',
                },
                {
                  id: 'c-req',
                  laneIndex: 0,
                  label: 'Bearer JWT + Key',
                  startPct: 48,
                  endPct: 72,
                  accent: 'blue',
                  detail:
                    'Transmits Authorization: Bearer <JWT> and stable Idempotency-Key strictly inside the verified TLS session.',
                },
                {
                  id: 'j-verify',
                  laneIndex: 2,
                  label: 'RS256 + Claims OK',
                  startPct: 62,
                  endPct: 86,
                  accent: 'purple',
                  detail:
                    'Verifies JWT signature offline against cached JWKS public key with pinned algorithms=["RS256"], plus iss, aud, and exp.',
                },
                {
                  id: 'a-commit',
                  laneIndex: 3,
                  label: 'Dedup Commit',
                  startPct: 78,
                  endPct: 96,
                  accent: 'green',
                  detail:
                    'Commits mutation and Idempotency-Key atomically in Postgres so retries return the recorded outcome without double-charging.',
                },
                {
                  id: 'c-ok',
                  laneIndex: 0,
                  label: '200 OK',
                  startPct: 84,
                  endPct: 98,
                  accent: 'green',
                  detail:
                    'Receives verified idempotent response; safe to retry on 503 with the same Idempotency-Key.',
                },
              ],
              markers: [
                { id: 'm-tls-ok', label: 'TLS 1.3 Verified', atPct: 46, accent: 'green' },
                { id: 'm-jwks-ok', label: 'Offline JWKS Pass', atPct: 78, accent: 'purple' },
              ],
            },
            {
              id: 'proxy-root-ca-missing',
              label: 'Proxy Root CA Missing (Handshake Abort)',
              xAxisLabel: 'Fail-Closed TLS Abort Sequence ->',
              status: 'watch',
              statusLabel: 'Fail-Closed Abort',
              caption:
                'When a corporate proxy re-signs TLS traffic with an unlisted Root CA, strict verification aborts before transmitting Bearer JWTs. Inject SSL_CERT_FILE / NODE_EXTRA_CA_CERTS instead of disabling SSL.',
              lanes: [
                { id: 'lane-client', label: 'HTTP Client' },
                { id: 'lane-tls', label: 'TLS / CA Store' },
                { id: 'lane-jwks', label: 'API JWKS Gate' },
                { id: 'lane-api', label: 'Ledger Service' },
              ],
              events: [
                {
                  id: 'c-hello-2',
                  laneIndex: 0,
                  label: 'TCP + ClientHello',
                  startPct: 2,
                  endPct: 28,
                  accent: 'blue',
                  detail:
                    'Client initiates HTTPS through a corporate TLS-inspecting proxy.',
                },
                {
                  id: 't-resign',
                  laneIndex: 1,
                  label: 'Unknown Proxy Root CA',
                  startPct: 24,
                  endPct: 54,
                  accent: 'red',
                  detail:
                    'Proxy re-signs the leaf certificate using an internal CA absent from certifi/Node trust store; verification fails closed.',
                },
                {
                  id: 'c-abort',
                  laneIndex: 0,
                  label: 'ABORT: JWT Never Transmitted',
                  startPct: 54,
                  endPct: 94,
                  accent: 'yellow',
                  detail:
                    'Client closes the socket immediately with CERTIFICATE_VERIFY_FAILED / UNABLE_TO_VERIFY_LEAF_SIGNATURE. Fix by mounting org Root CA via SSL_CERT_FILE / NODE_EXTRA_CA_CERTS.',
                },
                {
                  id: 'j-idle',
                  laneIndex: 2,
                  label: 'No Request Reaches Gate',
                  startPct: 54,
                  endPct: 94,
                  accent: 'yellow',
                  detail:
                    'Fail-closed TLS prevents bearer tokens and credentials from crossing an unverified channel.',
                },
                {
                  id: 'a-idle',
                  laneIndex: 3,
                  label: 'State Untouched',
                  startPct: 54,
                  endPct: 94,
                  accent: 'blue',
                  detail:
                    'Zero writes occur. Inspect the chain with openssl s_client -showcerts and inject the verified corporate Root CA bundle.',
                },
              ],
              markers: [
                { id: 'm-fail-closed', label: 'Fail-Closed Abort', atPct: 54, accent: 'red' },
              ],
            },
            {
              id: 'strict-ssl-downgrade',
              label: 'strict-ssl=false Downgrade (MITM Risk)',
              xAxisLabel: 'Downgraded TLS & Token Replay Sequence ->',
              status: 'critical',
              statusLabel: 'MITM + Token Theft',
              caption:
                'Setting strict-ssl=false or verify=False skips X.509 validation globally: an on-path attacker presents any self-signed cert, harvests valid Bearer JWTs, and replays them against the API.',
              lanes: [
                { id: 'lane-client', label: 'HTTP Client' },
                { id: 'lane-tls', label: 'TLS / CA Store' },
                { id: 'lane-jwks', label: 'API JWKS Gate' },
                { id: 'lane-api', label: 'Ledger Service' },
              ],
              events: [
                {
                  id: 'c-unsafe',
                  laneIndex: 0,
                  label: 'verify=False / no SSL',
                  startPct: 2,
                  endPct: 30,
                  accent: 'red',
                  detail:
                    'Disabling TLS checks (`strict-ssl=false`, `NODE_TLS_REJECT_UNAUTHORIZED=0`) accepts any forged or self-signed certificate.',
                },
                {
                  id: 't-bypass',
                  laneIndex: 1,
                  label: 'MITM Self-Signed OK',
                  startPct: 24,
                  endPct: 52,
                  accent: 'red',
                  detail:
                    'Certificate chain and hostname verification are skipped; an active on-path attacker terminates TLS silently.',
                },
                {
                  id: 'c-leak',
                  laneIndex: 0,
                  label: 'Leaks Bearer JWT!',
                  startPct: 48,
                  endPct: 76,
                  accent: 'red',
                  detail:
                    'Client transmits live Authorization Bearer JWT straight into the attacker-controlled TLS tunnel.',
                },
                {
                  id: 'j-replay',
                  laneIndex: 2,
                  label: 'Stolen JWT Replayed',
                  startPct: 68,
                  endPct: 98,
                  accent: 'orange',
                  detail:
                    'Even a strict RS256 JWKS verifier cannot distinguish a stolen bearer token replayed before exp expires.',
                },
                {
                  id: 'a-breach',
                  laneIndex: 3,
                  label: 'Rogue Mutation',
                  startPct: 74,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'Attacker replays the stolen token to invoke privileged API calls or injects tampered dependencies.',
                },
              ],
              markers: [
                { id: 'm-mitm', label: 'Cert Check Skipped', atPct: 38, accent: 'red' },
                { id: 'm-stolen', label: 'Token Exfiltrated', atPct: 72, accent: 'orange' },
              ],
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Unbounded HTTP + Vulnerable JWT Verify vs Timeouts, Idempotency & Strict JWKS',
          language: 'python',
          badLabel: 'Infinite Timeout + Duplicate Retry + Unsafe JWT Decode',
          badCode: `import jwt, requests

# 1. Hangs worker forever if upstream drops packets; retries create duplicate charges!
resp = requests.post("https://pay.internal/charges", json={"order_id": "o_9", "cents": 500})

# 2. Accepts alg="none" or trusts unverified header algorithm!
claims = jwt.decode(token, options={"verify_signature": False})`,
          goodLabel: 'Bounded httpx Timeout + Idempotency-Key + Strict RS256 JWKS',
          goodCode: `import httpx, jwt

TIMEOUT = httpx.Timeout(connect=2.0, read=5.0, write=5.0, pool=2.0)

def charge_idempotent(client: httpx.Client, order_id: str, cents: int) -> dict:
    # Same Idempotency-Key across transient 502/503/429 retries prevents double charge
    resp = client.post(
        "https://pay.internal/charges",
        headers={"Idempotency-Key": f"charge:{order_id}:v1"},
        json={"order_id": order_id, "cents": cents},
        timeout=TIMEOUT,
    )
    resp.raise_for_status()
    return resp.json()

def verify_bearer(token: str, jwks_client: jwt.PyJWKClient) -> dict:
    signing_key = jwks_client.get_signing_key_from_jwt(token)
    return jwt.decode(
        token,
        signing_key.key,
        algorithms=["RS256"],           # Explicit allowlist blocks alg="none" & HS256 swap!
        audience="beelzebub-api",
        issuer="https://auth.internal",
    )`,
          explanation:
            'Explicit `httpx.Timeout` bounds stalled sockets, a deterministic `Idempotency-Key` makes transient retries safe, and pinning `algorithms=["RS256"]` with `audience` + `issuer` shuts down JWT algorithm-confusion bypasses.',
        },
        {
          title: 'Fragile Bash Script vs `set -euo pipefail` + Live Socket Diagnostics',
          language: 'bash',
          badLabel: 'Swallowed Pipe Failures + Unquoted Empty Variable Hazard',
          badCode: `#!/usr/bin/env bash
# Missing set -euo pipefail!
python3 export.py | tee export.log     # Exit code 0 even if export.py crashed!
rm -rf $BUILD_DIR/tmp                  # If BUILD_DIR unset -> rm -rf /tmp !!`,
          goodLabel: 'Strict Bash Safety + Live Kernel/Network Diagnostics',
          goodCode: `#!/usr/bin/env bash
set -euo pipefail
IFS=$'\\n\\t'
trap 'echo "failed near line $LINENO" >&2' ERR

: "\${BUILD_DIR:?BUILD_DIR must be set}"
python3 export.py | jq -c '.event' > "\${BUILD_DIR}/events.jsonl"
rm -rf "\${BUILD_DIR}/tmp"

# Live Linux troubleshooting commands (never guess blindly):
# ss -tulpn | grep 5432               # Check listening sockets & owning PIDs
# lsof -nP -iTCP:5432                 # Active client connections to Postgres
# strace -f -e trace=connect,openat -p <pid>   # Exact failing syscall + errno
# sudo tcpdump -ni any port 5432 -c 20         # Confirm packets leave/arrive`,
          explanation:
            '`set -euo pipefail` turns silent unset variables and broken pipes into immediate non-zero exits, while `ss`, `lsof`, `strace`, `tcpdump`, and `jq` pinpoint network/FD failures directly from the OS.',
        },
      ],
      internalsCallouts: [
        {
          title: 'JWT Algorithm-Confusion Attacks & Bash `pipefail` Mechanics',
          summary:
            'Why verifying JWT signatures without an explicit algorithm allowlist enables forged admin tokens, and why Bash pipelines lie by default.',
          formula: 'JWT = base64url(header).base64url(claims).sig   |   Bash default pipeline exit = exit_of_LAST_cmd',
          deepDive: [
            'If a server reads `header.alg` straight from an untrusted token, an attacker can either set `"alg": "none"` (empty signature) or grab the server\'s public RSA cert and sign an `"alg": "HS256"` HMAC using the public key bytes as the symmetric secret!',
            'Pinning `algorithms=["RS256"]` (plus `iss`, `aud`, `exp`) inside `jwt.decode` blocks both attacks completely.',
            'In plain Bash without `set -o pipefail`, `failing_etl | gzip > out.gz` returns `0` (from `gzip`), tricking cron/CI into marking a broken run green.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-0-6-1',
          question:
            'Inspect this PyJWT authentication check. Why does an attacker with only the server public RSA certificate manage to forge an admin token?',
          codeSnippet: `pub_pem = load_public_key_pem()
unverified_hdr = jwt.get_unverified_header(token)
claims = jwt.decode(token, pub_pem, algorithms=[unverified_hdr["alg"]])`,
          options: [
            {
              id: 'a',
              label: 'Trusting header `alg` permits HS256 key-confusion tokens signed with the public PEM.',
              explanation:
                'Correct! Never pass `unverified_hdr["alg"]` to `jwt.decode`; pin an explicit server-controlled allowlist like `algorithms=["RS256"]`.',
            },
            {
              id: 'b',
              label: 'PyJWT disables expiration (`exp`) timestamp checks whenever `load_public_key_pem()` returns raw PEM bytes.',
              explanation: 'Incorrect: `exp` remains verified by default; trusting the attacker-controlled `alg` header causes the bypass.',
            },
            {
              id: 'c',
              label: 'Base64url decoding strips signature bytes unless `verify_aud=False` is configured alongside `RS256`.',
              explanation: 'Incorrect: base64url preserves full signature bytes; audience verification is an independent claims check.',
            },
            {
              id: 'd',
              label: '`jwt.get_unverified_header` caches decoded claims globally across threads, leaking prior user sessions.',
              explanation: 'Incorrect: `get_unverified_header` parses only the header JSON without global state caching.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-0-6-2',
          question:
            'Why did a CI/cron step running `python3 pipeline.py | tee run.log` report exit status `0` (green) even though `pipeline.py` raised an unhandled exception and exited with `1`?',
          codeSnippet: `#!/usr/bin/env bash
python3 pipeline.py | tee run.log
echo "Finished with status $?"`,
          options: [
            {
              id: 'a',
              label: 'Python suppresses exit code `1` whenever standard output connects to an interactive Linux TTY.',
              explanation: 'Incorrect: Python exits `1` on unhandled exceptions; the shell pipeline masked it.',
            },
            {
              id: 'b',
              label: 'The `tee` command converts stderr exception traces into exit status `0` unless invoked as `tee -a`.',
              explanation: 'Incorrect: `tee` exits `0` because writing stdin succeeded regardless of `-a`; `pipefail` is required.',
            },
            {
              id: 'c',
              label: 'Adding `#!/usr/bin/env bash` automatically turns on POSIX `errexit` only for the rightmost pipe stage.',
              explanation: 'Incorrect: the shebang enables neither `-e` nor `-o pipefail`.',
            },
            {
              id: 'd',
              label: 'Without `set -o pipefail`, a pipe returns the last stage exit code (`tee` = `0`), masking upstream errors.',
              explanation:
                'Correct! Always start operational scripts with `set -euo pipefail` so any failing command in a pipe propagates non-zero.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-0-6-3',
          question:
            'Your Python payment worker retries a `POST /charges` request twice after `httpx.ReadTimeout` occurs on a slow server response. Which practice prevents double-charging the customer?',
          options: [
            {
              id: 'a',
              label: 'Remove `timeout=` on `httpx.post` so the socket blocks indefinitely until the server writes a response.',
              explanation: 'Incorrect: infinite timeouts freeze worker threads permanently on dead TCP connections.',
            },
            {
              id: 'b',
              label: 'Pass one stable `Idempotency-Key` across retries on transient `5xx`/`429`/timeouts.',
              explanation:
                'Correct! Keeping the same `Idempotency-Key` across retries lets the server replay the first recorded charge instead of billing twice.',
            },
            {
              id: 'c',
              label: 'Generate a fresh random `uuid4()` `Idempotency-Key` inside each retry attempt so load balancers route cleanly.',
              explanation: 'Incorrect: regenerating a new key per attempt defeats deduplication and causes duplicate charges.',
            },
            {
              id: 'd',
              label: 'Also retry HTTP `400 Bad Request` and `422 Unprocessable Entity` responses with exponential backoff + jitter.',
              explanation: 'Incorrect: `4xx` client validation errors (aside from `429`/`408`) are deterministic failures and must never retry.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-0-6-4',
          question:
            'Why do production Python teams supplement SQLite unit mocks with Testcontainers PostgreSQL adapter tests and Hypothesis property tests?',
          options: [
            {
              id: 'a',
              label: 'Hypothesis automatically compiles Pydantic v2 validators into native Rust PyO3 binaries during `pytest`.',
              explanation: 'Incorrect: Hypothesis generates randomized test inputs to verify domain invariants, without compiling Rust.',
            },
            {
              id: 'b',
              label: 'Testcontainers speeds up pure unit tests by running SQLite inside an isolated Linux cgroup container.',
              explanation: 'Incorrect: Testcontainers spins up real Postgres/Redpanda engines to catch dialect and driver fidelity bugs.',
            },
            {
              id: 'c',
              label: 'SQLite masks Postgres driver/dialect bugs, while Hypothesis explores adversarial edge inputs automatically.',
              explanation:
                'Correct! Real driver containers close mock drift gaps while Hypothesis uncovers boundary inputs like `Decimal` precision edges.',
            },
            {
              id: 'd',
              label: '`@pytest.mark.parametrize` cannot run against async `httpx` endpoints unless real containers run inside every unit test.',
              explanation: 'Incorrect: `@pytest.mark.parametrize` works cleanly with both fast unit fakes and container integration tests.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-0-6-5',
          question:
            'A containerized API reports `PermissionError` or `ConnectionRefusedError` intermittently in staging. Which Linux diagnostic command inspects the exact failing syscall and `errno` on a running PID?',
          options: [
            {
              id: 'a',
              label: '`strace -f -e trace=network,file -p <pid>` (with `ss -tulpn` / `lsof` for sockets and open FDs)',
              explanation:
                'Correct! `strace` logs real syscalls (`connect`, `openat`) and exact `errno` values (`EACCES`, `ECONNREFUSED`, `ENOENT`) live.',
            },
            {
              id: 'b',
              label: '`jq -r .errno /proc/<pid>/cmdline` to dump recent HTTP response codes from the kernel socket queue.',
              explanation: 'Incorrect: `/proc/<pid>/cmdline` holds only process argv strings, not JSON socket logs.',
            },
            {
              id: 'c',
              label: '`tcpdump -D` to inspect open Python file descriptors and deleted unclosed temporary Parquet files.',
              explanation: 'Incorrect: `tcpdump -D` lists network interfaces; `lsof -p <pid>` inspects open/deleted file descriptors.',
            },
            {
              id: 'd',
              label: '`ss --kill-fd` to terminate hung syscalls without checking which port or service PID owns the socket.',
              explanation: 'Incorrect: use `ss -tulpn` to inspect socket bindings and PIDs safely before acting.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-de-04', 'fc-de-07', 'fc-de-23', 'fc-gcp-14', 'fc-theory-15', 'fc-theory-16'],
      relatedDrillIds: ['de-postgres-uuid-mock-drift', 'vm-systemd-memoryhigh-oomscore'],
      relatedExercisePath: 'exercises/python',
      relatedIncidentPaths: ['incidents/inc-01-oom-exit137'],
      relatedDsaKatas: ['PrefixRouteTrie', 'SlidingWindowRateLimiter'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'de',
      relatedLabTab: 'dns',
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
  passingScore: 80,
  verifierCmd: 'python3 capstones/tools/verify_capstone.py --capstone cap-00 --repo /tmp/beelzebub-cap-00 --json --out VERIFY_REPORT.json',
  asmodeusScaffoldCmd:
    'mkdir -p /tmp/beelzebub-cap-00 && cd /tmp/beelzebub-cap-00 && git init -b main && uv init --python 3.12 && uv add pydantic && uv add --dev pytest mypy',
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
