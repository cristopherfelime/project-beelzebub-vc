import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_2: ActDefinition = {
  id: 'act-2',
  number: 2,
  title: 'Distributed Systems, Streaming, Spark & Database Scaling',
  subtitle:
    'PACELC, Raft consensus, Kafka/PubSub DLQs, Flink/Dataflow watermarks, Scala/Spark, Git Part II & sharded DR',
  accent: '#a855f7',
  professions: ['de', 'gcp', 'git', 'systems'],
  summary:
    'Move from single-node pipelines to fault-tolerant distributed streaming, JVM/Spark execution plans, collaborative Git rebasing, consistent-hash sharding, read-replica consistency, and continuous WAL PITR recovery.',
  prerequisites: [
    'Act 0: Engineering Foundations & Git Part I',
    'Act 1: Storage, Lakehouse & Orchestration',
  ],
  capstoneId: 'cap-02',
  chapters: [
    {
      id: 'ch-2-1',
      actId: 'act-2',
      number: '2.1',
      title: 'Distributed Systems Theory — CAP, PACELC, Raft Consensus, Clocks & Delivery Guarantees',
      subtitle:
        'Network partitions vs healthy-state latency, quorum split-brain prevention, monotonic vs Lamport clocks, and idempotent sinks',
      estimatedMinutes: 30,
      professions: ['de', 'systems', 'gcp'],
      painFirst: {
        headline: 'Silent Split-Brain Double Billing After a 12-Second Cross-AZ Network Blip',
        scenario:
          'A naive 2-node primary-backup billing service experiences an inter-rack packet drop. Both halves assume the peer died, promote themselves as active writer, and trust NTP wall-clock timestamps to resolve conflicts—while one host NTP daemon steps backward by 400ms.',
        failureCost:
          'Dual-accepted invoices overwrite newer ledger states, non-idempotent payment retries double-charge customers, and reconciling corrupted balances locks finance ops for days.',
      },
      sections: [
        {
          heading: '1. From CAP to PACELC: Healthy-State Latency vs Consistency',
          paragraphs: [
            'CAP states that when a network Partition (P) splits nodes, a system must choose between returning errors/stalling writes to preserve linearizable Consistency (C) or serving potentially stale/divergent responses to preserve Availability (A). Because partitions are transient, real architectures spend 99.9% of their life outside partitions.',
            'PACELC extends CAP to everyday operation: If there is a Partition (P), choose Availability (A) or Consistency (C); Else (E) when the network is healthy, choose Latency (L) or Consistency (C). Synchronous consensus stores like Cloud Spanner or Raft quorums are PC/EC (paying round-trip coordination latency even when healthy). Dynamo/Cassandra defaults are PA/EL (answering from local nodes immediately and converging asynchronously).',
          ],
          bullets: [
            'Linearizability (strong single-object consistency): once a write completes, every subsequent read across any node observes that value or a newer one.',
            'Eventual consistency: replicas converge only after writes stop and gossip/anti-entropy finishes, risking stale reads immediately after a commit.',
            'Never pick PC/EC blindly for telemetry counters or PA/EL blindly for bank ledger debits.',
          ],
          takeaway:
            'Design every stateful service explicitly on the PACELC spectrum: know what breaks when a rack drops AND what cross-AZ RTT tax you pay while healthy.',
        },
        {
          heading: '2. Raft Leader Election, Term Numbers & Split-Brain Quorums',
          paragraphs: [
            'Consensus protocols such as Raft (and Kafka KRaft metadata controllers) prevent split-brain by coupling monotonically increasing term numbers with strict majority quorums: floor(N / 2) + 1 votes.',
            'If a 5-node Raft cluster splits 3-vs-2 during a network partition, only the 3-node majority holds >= 3 votes to elect a Term 5 leader and commit log entries. The isolated 2-node minority—even if it still holds the old Term 4 leader—cannot obtain 3 acks, so client writes stall safely instead of creating a split brain. As soon as the link heals and Term 4 sees a higher Term 5 heartbeat, it steps down immediately.',
          ],
          bullets: [
            'Always deploy odd consensus cluster sizes (3, 5, 7). A 4-node cluster requires quorum=3 and tolerates only 1 failure—strictly worse availability than 3 nodes (quorum=2, tolerates 1 failure).',
            'Stale reads can still happen if an isolated old leader answers GETs from local memory without ReadIndex quorum check or valid leader leases.',
          ],
          takeaway:
            'Two disjoint majorities cannot mathematically exist simultaneously; that overlap invariant is what kills split-brain corruption.',
        },
        {
          heading: '3. Wall Clocks vs Monotonic Clocks vs Lamport Clocks',
          paragraphs: [
            'Physical wall clocks (CLOCK_REALTIME synced via NTP) are non-monotonic: leap seconds, VM live-migration pauses, or aggressive ntpd steps can jump wall time backward or put two servers tens of milliseconds apart.',
            'Use monotonic clocks (time.monotonic() in Python, time.Now() monotonic reading in Go, Instant::now() in Rust) for timeouts, SLA budgets, and lease durations on a single machine. Across distributed machines where causal happened-before order matters, pair entity sequence numbers or Lamport logical clocks (C = max(C_local, C_incoming) + 1) rather than raw wall timestamps.',
          ],
          bullets: [
            'Cloud Spanner TrueTime bounds clock uncertainty [earliest, latest] via GPS + atomic clocks in every datacenter and waits out epsilon (~1-7ms) before releasing commit visibility.',
            'Without TrueTime or logical sequences, naive Last-Write-Wins (LWW) on NTP timestamps silently drops newer updates from slightly slower-clocked nodes.',
          ],
          takeaway:
            'Wall clocks measure calendar time for humans; monotonic clocks measure elapsed intervals; logical sequences/LSNs establish causal ordering.',
        },
        {
          heading: '4. Delivery Guarantees & End-to-End Idempotency',
          paragraphs: [
            'Distributed transport offers three guarantees: At-Most-Once (fire-and-forget; loses messages on crash), At-Least-Once (retry until ack; produces duplicates on timeout after commit), and Exactly-Once Processing (effective end-to-end equivalence).',
            'True cross-system exactly-once across Kafka, Python/Go workers, and Postgres or HTTP billing APIs cannot rely solely on broker transactions. Instead, build At-Least-Once delivery (commit offsets AFTER sink commit) combined with deterministic Idempotency Keys and monotonic version/LSN guards at the sink.',
          ],
          bullets: [
            'Pair retries with exponential backoff + full jitter so recovering dependencies are not flattened by synchronized retry storms.',
            'Prefer ON CONFLICT (id) DO UPDATE ... WHERE EXCLUDED.version > target.version over silent DO NOTHING so legitimate schema/backfill corrections apply cleanly.',
          ],
          takeaway:
            'At-Least-Once transport + Idempotent version-guarded sink = practical Exactly-Once outcomes across heterogeneous infrastructure.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-2-1-raft-partition',
          title: 'Raft Quorum & Network Partition Split-Brain Prevention',
          subtitle:
            'Watch a 5-node Raft cluster isolate a stale Term 4 leader during a 3-vs-2 split and heal cleanly',
          nodes: [
            {
              id: 'client',
              label: 'Client Write',
              sublabel: 'SET balance=500',
              lane: 0,
              badge: 'REQUEST',
              accent: 'blue',
              detail:
                'Client sends mutating requests with an idempotency key. Writes commit only after majority replication.',
            },
            {
              id: 'n1',
              label: 'Node 1 (Old Leader)',
              sublabel: 'Term 4 -> Isolated',
              lane: 1,
              badge: 'MINORITY',
              accent: 'red',
              detail:
                'During the partition, Node 1 and Node 2 form a 2-node minority (< quorum 3). New writes sent to Node 1 cannot commit.',
            },
            {
              id: 'n2',
              label: 'Node 2 (Follower)',
              sublabel: 'Partition Side B',
              lane: 2,
              badge: 'MINORITY',
              accent: 'red',
              detail:
                'Stuck on Side B with Node 1. Even together they hold only 2/5 votes, preventing split-brain.',
            },
            {
              id: 'n3',
              label: 'Node 3 (New Leader)',
              sublabel: 'Elected Term 5',
              lane: 1,
              badge: 'QUORUM 3/5',
              gcpService: 'Cloud Spanner',
              accent: 'green',
              detail:
                'Election timeout fires on Side A; Node 3 collects votes from N3, N4, N5 (3/5 >= quorum) and leads Term 5.',
            },
            {
              id: 'n4',
              label: 'Node 4 (Voter)',
              sublabel: 'Side A Log Synced',
              lane: 0,
              badge: 'MAJORITY',
              accent: 'green',
              detail:
                'Appends Term 5 entries and returns AppendEntries ACK to Node 3.',
            },
            {
              id: 'n5',
              label: 'Node 5 (Voter)',
              sublabel: 'Side A Log Synced',
              lane: 2,
              badge: 'MAJORITY',
              accent: 'green',
              detail:
                'Completes the 3/5 quorum overlap invariant so uncommitted Term 4 diverges are safely rolled back on heal.',
            },
          ],
          edges: [
            { from: 'client', to: 'n1', label: 'Pre-split write', dashed: true },
            { from: 'n1', to: 'n2', label: '2/5 < quorum 3', dashed: true },
            { from: 'client', to: 'n3', label: 'Redirect to Term 5', animated: true },
            { from: 'n3', to: 'n4', label: 'AppendEntries T5', animated: true },
            { from: 'n3', to: 'n5', label: 'AppendEntries T5', animated: true },
            { from: 'n3', to: 'n1', label: 'Heal: Term 5 step-down', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Partition Cuts Cluster 2-vs-3',
              activeNodeIds: ['client', 'n1', 'n2'],
              activeEdgeIndices: [0, 1],
              caption:
                'Network partition isolates Nodes 1 & 2 from Nodes 3, 4, 5. Node 1 cannot gather 3 acks, so client writes to Node 1 stall safely.',
            },
            {
              title: 'Step 2: Majority Side A Elects Term 5 Leader',
              activeNodeIds: ['n3', 'n4', 'n5'],
              activeEdgeIndices: [3, 4],
              caption:
                'Nodes 3, 4, and 5 hold 3/5 votes (majority quorum = floor(5/2)+1). Node 3 wins Term 5 election and commits new entries.',
            },
            {
              title: 'Step 3: Client Routes to Healthy Majority Leader',
              activeNodeIds: ['client', 'n3', 'n4', 'n5'],
              activeEdgeIndices: [2, 3, 4],
              caption:
                'Client retries with the same idempotency key against Term 5 Leader (Node 3), committing safely with 3/5 replication.',
            },
            {
              title: 'Step 4: Network Heals -> Stale Term 4 Steps Down',
              activeNodeIds: ['n3', 'n1', 'n2'],
              activeEdgeIndices: [1, 5],
              caption:
                'When the link recovers, Node 1 receives Node 3 Term 5 heartbeat, steps down to follower, discards uncommitted logs, and catches up.',
            },
          ],
        },
        {
          kind: 'embedded-sim',
          id: 'vis-2-1-dist-sim',
          simId: 'dist-systems',
          title: 'Distributed Consensus & Delivery Simulator',
          subtitle:
            'Explore quorum sizes, network partitions, and retry jitter behavior inside the Data Engineering Lab',
          targetTrack: 'de',
        },
      ],
      codeComparisons: [
        {
          title: 'Monotonic Timing & Version-Guarded Idempotency vs Wall-Clock / DO NOTHING',
          language: 'python',
          badLabel: 'NTP wall-clock elapsed check + DO NOTHING drops corrections',
          badCode: `import time

start = time.time()  # Vulnerable to NTP backward clock jumps!
if time.time() - start > lease_seconds:
    raise TimeoutError("lease expired")

# Sink write silently drops later schema/backfill corrections:
cur.execute(
    """
    INSERT INTO ledger_balance (account_id, version, balance_cents)
    VALUES (%s, %s, %s)
    ON CONFLICT (account_id) DO NOTHING
    """,
    (acct_id, version, cents),
)`,
          goodLabel: 'Monotonic lease timer + monotonic version/LSN upsert guard',
          goodCode: `import time

start = time.monotonic()  # Strictly non-decreasing kernel clock
if time.monotonic() - start > lease_seconds:
    raise TimeoutError("lease expired")

# Replay-safe AND allows newer corrected versions without stale overwrites:
cur.execute(
    """
    INSERT INTO ledger_balance (account_id, version, balance_cents)
    VALUES (%s, %s, %s)
    ON CONFLICT (account_id) DO UPDATE
      SET version = EXCLUDED.version,
          balance_cents = EXCLUDED.balance_cents
    WHERE EXCLUDED.version > ledger_balance.version
    """,
    (acct_id, version, cents),
)`,
          explanation:
            'time.monotonic() prevents NTP steps from distorting lease timeouts, and WHERE EXCLUDED.version > target.version rejects stale out-of-order replays while permitting legitimate higher-version updates.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Quorum Overlap Proof & Odd Cluster Sizing Math',
          summary: 'Why any two Raft majorities must share at least one node and why N=4 hurts availability.',
          formula: 'Quorum(N) = floor(N / 2) + 1\nFaultTolerance(N) = N - Quorum(N) = floor((N - 1) / 2)',
          deepDive: [
            'N = 3 -> Quorum = 2 -> tolerates 1 failed node (33% outage).',
            'N = 4 -> Quorum = 3 -> ALSO tolerates only 1 failed node (25% outage), while losing 2 nodes kills quorum!',
            'N = 5 -> Quorum = 3 -> tolerates 2 simultaneous node failures (40% outage).',
            'Overlap invariant: Q1 + Q2 = 2*(floor(N/2)+1) >= N + 1 > N, so at least 1 node voted in both.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Spanner', 'Cloud Firestore', 'Bigtable'],
        pattern:
          'Choose Cloud Spanner (PC/EC via Paxos + TrueTime) when global relational ACID transactions and external consistency are mandatory; choose Bigtable or Firestore for high-throughput low-latency workloads that tolerate region-local eventual reads.',
        creditGuardrail:
          'Cloud Spanner bills hourly per processing unit/node even when idle (~$0.90/hr per node). Practice locally with the free Spanner Emulator container or the 90-day Free Trial Instance (100 PUs) and tear down paid instances immediately after experiments.',
      },
      quiz: [
        {
          id: 'q-2-1-1',
          question: 'Why does a 4-node Raft/KRaft cluster have worse fault-tolerance efficiency than a 3-node cluster?',
          options: [
            {
              id: 'a',
              label: 'Raft refuses to run on even numbers at startup.',
              explanation: 'Incorrect: Raft permits even node counts, though they are operationally suboptimal.',
            },
            {
              id: 'b',
              label: 'Both N=3 and N=4 tolerate at most 1 node failure (quorums 2 and 3), while N=4 increases write ack count and split-tie risk.',
              explanation:
                'Correct! N=4 needs quorum=3 so 2 dead nodes stall writes—identical fault tolerance to N=3 (1 failure) with higher network cost.',
            },
            {
              id: 'c',
              label: 'N=4 doubles disk replication bandwidth linearly.',
              explanation: 'Incorrect: leader sends 1 extra AppendEntries stream, not 2x.',
            },
            {
              id: 'd',
              label: 'N=4 disables term increments during elections.',
              explanation: 'Incorrect: terms increment normally on every candidate election.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-1-2',
          question: 'Under PACELC, what trade-off does a PC/EC system like Cloud Spanner accept even when zero partitions exist?',
          options: [
            {
              id: 'a',
              label: 'Higher write/read coordination Latency (C over L) to maintain linearizable Consistency.',
              explanation:
                'Correct! Even on healthy networks (E = Else), PC/EC systems pay quorum round-trips and TrueTime commit-wait latency rather than serving uncoordinated local writes.',
            },
            {
              id: 'b',
              label: 'Dropping durability until nightly batch compaction.',
              explanation: 'Incorrect: Spanner flushes Paxos WAL synchronously to disk across zones.',
            },
            {
              id: 'c',
              label: 'Allowing split-brain leaders in every zone.',
              explanation: 'Incorrect: Paxos quorums strictly forbid split-brain leaders.',
            },
            {
              id: 'd',
              label: 'Bypassing monotonic terms on NTP skew.',
              explanation: 'Incorrect: Spanner uses TrueTime uncertainty intervals alongside Paxos ballot numbers.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-1-3',
          question: 'Which strategy achieves effective Exactly-Once state updates from Kafka into an external PostgreSQL sink?',
          options: [
            {
              id: 'a',
              label: 'Set enable.auto.commit=True and insert rows blindly.',
              explanation: 'Incorrect: auto-commit drops rows on crash and blind inserts duplicate on retry.',
            },
            {
              id: 'b',
              label: 'Use At-Least-Once offset commits AFTER sink commit paired with deterministic entity keys and version-guarded UPSERTs.',
              explanation:
                'Correct! Committing offsets only after Postgres commits prevents data loss, while deterministic keys + monotonic version guards prevent duplicate or stale overwrites on replay.',
            },
            {
              id: 'c',
              label: 'Use time.time() timestamps as sole primary keys.',
              explanation: 'Incorrect: collisions and NTP clock steps make wall timestamps unsafe.',
            },
            {
              id: 'd',
              label: 'Set retries=0 on producers and consumers.',
              explanation: 'Incorrect: disabling retries drops events on transient network glitches.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: [
        'fc-theory-04',
        'fc-theory-06',
        'fc-theory-10',
        'fc-theory-11',
        'fc-theory-12',
      ],
      relatedDrillIds: ['de-cdc-unkeyed-out-of-order'],
      relatedExercisePath: 'exercises/python',
      relatedLabTrack: 'de',
    },
    {
      id: 'ch-2-2',
      actId: 'act-2',
      number: '2.2',
      title: 'Event Streaming — Kafka, Redpanda, GCP Pub/Sub, DLQ & Split-Listener DNS',
      subtitle:
        'Partition ordering keys, rebalance storms, poison-pill DLQs, Docker INTERNAL/EXTERNAL listeners & Pub/Sub ack deadlines',
      estimatedMinutes: 35,
      professions: ['de', 'gcp', 'systems'],
      painFirst: {
        headline: 'One Corrupt JSON Payload Freezes 400k Healthy Orders Behind an Endless Consumer Rewind',
        scenario:
          'At 02:14 AM, an upstream service emits a malformed UTF-8 record to orders-events. The Python consumer hits ValidationError, crashes before committing offset 48,192, triggers a consumer-group rebalance, re-reads offset 48,192 every 5 seconds, and leaves the partition stalled until morning—while local Docker devs simultaneously fail connecting to "kafka:9092".',
        failureCost:
          'Downstream billing SLAs breach by hours, healthy orders queue behind one poison pill, and unguarded retry loops hammer CPU and broker metadata logs.',
      },
      sections: [
        {
          heading: '1. Partition Logs, Ordering Keys & Consumer Group Rebalances',
          paragraphs: [
            'Kafka and Redpanda scale by sharding topics into append-only ordered partition logs. Strict order exists ONLY inside a single partition—never across partitions.',
            'Therefore, any event stream mutating shared entity state (CDC order lifecycle, wallet balance, user profile) MUST pass a deterministic partition key (entity primary key). Dropping keys or using null keys round-robins consecutive mutations across partitions so a slow consumer on partition 0 can overwrite newer state already applied from partition 2.',
          ],
          bullets: [
            'Max active consumers in one consumer group equals partition count; extra consumers sit idle.',
            'Use CooperativeStickyAssignor instead of stop-the-world eager rebalances, and tune max.poll.interval.ms above worst-case batch duration so slow workers are not falsely kicked out.',
            'Redpanda implements the Kafka wire protocol in C++ Seastar (thread-per-core, zero JVM GC pauses, single binary without ZooKeeper) while obeying the exact same partitioning and advertised-listener rules.',
          ],
          takeaway:
            'Always key stateful topics by entity ID and tune poll intervals above processing latency to avoid rebalance storms.',
        },
        {
          heading: '2. Poison-Pill Livelock vs Dead-Letter Queue (DLQ) Routing',
          paragraphs: [
            'Failures split into two radically different classes: transient infrastructure errors (network blip, DB timeout—retryable with exponential backoff + jitter) and non-retryable data errors (malformed JSON, schema violation, invalid negative decimal—poison pills).',
            'Crashing the consumer on a poison pill without advancing the offset traps the partition in an infinite ConsumerRewind loop. Instead, catch parse/validation errors per message, serialize the original raw bytes, topic, partition, offset, headers, and exception summary to a DLQ topic, wait for DLQ ack, and advance the main offset so healthy traffic flows.',
          ],
          bullets: [
            'Never convert money to binary float in ingestion schemas; validate integer minor units (cents) or strict Decimal.',
            'Alert on DLQ write rate > 0 and provide a deterministic replay tool once upstream schemas are fixed.',
          ],
          takeaway:
            'Retry transient infra faults with jittered backoff; quarantine poison-pill data faults immediately to a DLQ with raw payload and offset metadata.',
        },
        {
          heading: '3. Docker Split-Listener DNS: INTERNAL vs EXTERNAL Listeners',
          paragraphs: [
            'A classic Kafka/Redpanda Docker failure happens when bootstrap connects on localhost:9092 and immediately errors with UnknownTopicOrPartitionError or connection refused to "kafka:9092".',
            'Bootstrap only fetches Cluster Metadata, which returns KAFKA_ADVERTISED_LISTENERS. If the broker advertises "kafka:9092", containers inside Docker Compose resolve "kafka", while host processes outside Docker fail DNS resolution. The fix is split listeners: bind INTERNAL://0.0.0.0:29092 (advertised as broker:29092 for containers) and EXTERNAL://0.0.0.0:9092 (advertised as localhost:9092 for host tools), mapped via KAFKA_LISTENER_SECURITY_PROTOCOL_MAP.',
          ],
          bullets: [
            'KAFKA_LISTENERS = sockets the broker binds inside its container.',
            'KAFKA_ADVERTISED_LISTENERS = host:port strings handed back to clients in Metadata responses.',
          ],
          takeaway:
            'Whenever clients cross Docker network boundaries, separate INTERNAL (service DNS) from EXTERNAL (localhost/LAN IP) advertised listeners.',
        },
        {
          heading: '4. GCP Pub/Sub: Pull vs Push, Ack Deadlines & Dead-Letter Topics',
          paragraphs: [
            'On Google Cloud, Pub/Sub abstracts broker partitions behind Topics and Subscriptions. Pull subscribers stream batches and auto-extend leases (modifyAckDeadline), whereas Push subscribers deliver HTTP POSTs directly to Cloud Run / GKE endpoints.',
            'If a pull worker holds a batch longer than ackDeadlineSeconds (default 10s) without extending leases, Pub/Sub redelivers duplicates even while the first worker is still running. Pub/Sub also supports ordering keys per region and native Dead-Letter Topics (DLT) after maxDeliveryAttempts—provided the GCP-managed Pub/Sub service agent holds publisher IAM on the DLT and subscriber IAM on the source subscription.',
          ],
          bullets: [
            'Ordering keys in Pub/Sub are regional: set the exact regional endpoint matching your publisher so keys route deterministically.',
            'Missing service-agent IAM bindings silently breaks DLT forwarding once maxDeliveryAttempts expires.',
          ],
          takeaway:
            'Keep Pub/Sub processing inside ack deadlines (or use streaming pull lease renewal) and verify DLT service-agent IAM permissions in Terraform.',
        },
      ],
      visuals: [
        {
          kind: 'embedded-sim',
          id: 'vis-2-2-kafka-sim',
          simId: 'de-kafka',
          title: 'Interactive Kafka / Redpanda Partition Lag & DLQ Simulator',
          subtitle:
            'Inject poison-pill DataError vs transient OperationalError events and inspect DLQ routing vs rewind livelock',
          targetTrack: 'de',
        },
        {
          kind: 'embedded-sim',
          id: 'vis-2-2-dns-sim',
          simId: 'de-dns',
          title: 'Docker Split-Listener DNS & Env Precedence Trace',
          subtitle:
            'Trace host vs container metadata hops across INTERNAL://broker:29092 and EXTERNAL://localhost:9092',
          targetTrack: 'de',
        },
        {
          kind: 'animated-flow',
          id: 'vis-2-2-dlq-pubsub-flow',
          title: 'Outbox CDC -> Keyed Broker/PubSub -> Idempotent Sink & DLQ Flow',
          subtitle:
            'Trace how healthy keyed events commit while malformed poison pills isolate cleanly into a Dead-Letter Topic',
          nodes: [
            {
              id: 'outbox',
              label: 'DB + Outbox Relay',
              sublabel: 'ACID WAL -> key=order_id',
              lane: 1,
              badge: 'CDC KEYED',
              accent: 'blue',
              detail:
                'Reads committed Postgres WAL/outbox rows and sets message partition key = entity primary key so mutations stay ordered.',
            },
            {
              id: 'broker',
              label: 'Kafka / PubSub Topic',
              sublabel: 'Partition / Ordering Key',
              lane: 1,
              badge: 'DURABLE LOG',
              gcpService: 'Pub/Sub',
              accent: 'purple',
              detail:
                'Appends records deterministically to the same partition (Kafka) or ordering-key stream (Pub/Sub).',
            },
            {
              id: 'worker',
              label: 'Consumer / Subscriber',
              sublabel: 'Schema + Decimal Check',
              lane: 1,
              badge: 'VALIDATE',
              accent: 'orange',
              detail:
                'Validates payload strictly; retries transient DB blips with jittered backoff while catching non-retryable parse errors.',
            },
            {
              id: 'sink',
              label: 'Idempotent Sink',
              sublabel: 'WHERE v > target.v',
              lane: 0,
              badge: 'COMMITTED',
              accent: 'green',
              detail:
                'Applies version-guarded UPSERT first, then commits Kafka offset / sends Pub/Sub ACK.',
            },
            {
              id: 'dlq',
              label: 'Dead-Letter Topic',
              sublabel: 'Raw bytes + offset + err',
              lane: 2,
              badge: 'QUARANTINE',
              gcpService: 'Pub/Sub DLT',
              accent: 'red',
              detail:
                'Stores poison pills safely with stack context and source offset; consumer advances offset so healthy traffic never stalls.',
            },
          ],
          edges: [
            { from: 'outbox', to: 'broker', label: 'Publish keyed event', animated: true },
            { from: 'broker', to: 'worker', label: 'Poll / lease ackDeadline', animated: true },
            { from: 'worker', to: 'sink', label: 'Valid -> Upsert & Ack', animated: true },
            { from: 'worker', to: 'dlq', label: 'Poison pill -> DLT & Ack', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Outbox Emits Keyed Mutation',
              activeNodeIds: ['outbox', 'broker'],
              activeEdgeIndices: [0],
              caption:
                'CDC/Outbox emits order mutations keyed by order_id so CREATED -> PAID -> SHIPPED land in exact LSN order on one partition.',
            },
            {
              title: 'Step 2: Worker Validates Under Active Lease',
              activeNodeIds: ['broker', 'worker'],
              activeEdgeIndices: [1],
              caption:
                'Consumer pulls record within max.poll.interval.ms / ackDeadlineSeconds and runs strict schema + integer-cent validation.',
            },
            {
              title: 'Step 3: Valid Event -> Idempotent Sink + Offset Commit',
              activeNodeIds: ['worker', 'sink'],
              activeEdgeIndices: [2],
              caption:
                'Sink executes version-guarded UPSERT before committing offset/ACK—guaranteeing no lost committed writes on crash.',
            },
            {
              title: 'Step 4: Poison Pill Quarantined -> Main Partition Keeps Moving',
              activeNodeIds: ['worker', 'dlq'],
              activeEdgeIndices: [3],
              caption:
                'Corrupt JSON routes to DLQ with raw payload + offset metadata and is acked on the main partition, preventing rewind livelock.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Kafka Consumer Poison-Pill Crash Loop vs DLQ Isolation + Versioned Sink',
          language: 'python',
          badLabel: 'Uncaught parse error loops forever + float money',
          badCode: `for msg in consumer:
    data = json.loads(msg.value)  # Poison pill crashes worker loop!
    amount = float(data["amount"])  # Binary float drift!
    upsert_order(data["id"], amount)
    consumer.commit(msg)`,
          goodLabel: 'Per-record validation, raw-bytes DLQ emit, Decimal/cents, commit after sink',
          goodCode: `from decimal import Decimal, InvalidOperation

for msg in consumer:
    try:
        payload = json.loads(msg.value.decode("utf-8"))
        cents = int((Decimal(str(payload["amount"])) * 100).quantize(Decimal("1")))
        upsert_order_guarded(payload["id"], int(payload["version"]), cents)
    except (UnicodeDecodeError, json.JSONDecodeError, KeyError, InvalidOperation, ValueError) as exc:
        dlq_producer.send(
            "orders.dlq",
            key=msg.key,
            value=msg.value,
            headers=[("offset", str(msg.offset).encode()), ("error", repr(exc).encode())],
        ).get(timeout=5)
    consumer.commit(msg, asynchronous=False)`,
          explanation:
            'Only deterministic poison-pill data/validation errors route to DLQ while transient DB/network exceptions raise and trigger retry with backoff before offset commit.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Kafka Protocol Bootstrap vs Broker Metadata Redirects',
          summary: 'Why publishing port 9092 on Docker is insufficient without KAFKA_ADVERTISED_LISTENERS.',
          formula:
            '1) Client -> localhost:9092 (MetadataRequest)\n2) Broker -> Client: Leader(partition=0) is at <ADVERTISED_HOST>:<PORT>\n3) Client -> <ADVERTISED_HOST>:<PORT> (ProduceRequest)',
          deepDive: [
            'Bootstrap servers only serve initial topology discovery; actual Produce and Fetch RPCs open new TCP connections to the host:port string returned in MetadataResponse.',
            'Split listeners require distinct ports: e.g., INTERNAL://0.0.0.0:29092 (for other Docker containers via service name) and EXTERNAL://0.0.0.0:9092 (for host processes via localhost).',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Pub/Sub', 'Cloud Run Push Subscribers', 'Dead-Letter Topics'],
        pattern:
          'Publish domain events to Cloud Pub/Sub with regional ordering keys when per-entity order matters; attach a Dead-Letter Topic (`max_delivery_attempts=5`) and grant the GCP Pub/Sub service agent `roles/pubsub.publisher` on the DLT and `roles/pubsub.subscriber` on the subscription.',
        creditGuardrail:
          'Pub/Sub includes 10 GB/month free data volume. Under the $300 trial budget, keep message retention at 1 day during tests, bound batch processing inside `ack_deadline_seconds`, and attach a DLT so broken messages never loop infinitely generating egress charges.',
      },
      quiz: [
        {
          id: 'q-2-2-1',
          question: 'Why does a host Python script connect to localhost:9092 and then fail trying to reach "broker:9092"?',
          options: [
            {
              id: 'a',
              label: 'Bootstrap succeeded on 9092, then the broker returned KAFKA_ADVERTISED_LISTENERS ("broker:9092") which the host OS cannot resolve.',
              explanation:
                'Correct! Clients reconnect to the advertised listener returned by MetadataResponse. Separate INTERNAL://broker:29092 and EXTERNAL://localhost:9092 listeners fix both environments.',
            },
            {
              id: 'b',
              label: 'Redpanda and Kafka reject Python clients unless SASL_SSL is enabled.',
              explanation: 'Incorrect: PLAINTEXT listeners work locally without SASL_SSL.',
            },
            {
              id: 'c',
              label: 'Docker Desktop blocks TCP connections after the first frame.',
              explanation: 'Incorrect: Docker forwards ports cleanly once advertised properly.',
            },
            {
              id: 'd',
              label: 'Topics with >1 partition disable localhost connections.',
              explanation: 'Incorrect: partition count does not alter listener resolution.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-2-2',
          question: 'When should a Kafka consumer send a failing record to a Dead-Letter Queue (DLQ) and advance its offset?',
          options: [
            {
              id: 'a',
              label: 'Whenever PostgreSQL returns a brief connection timeout.',
              explanation: 'Incorrect: transient infra timeouts should retry with backoff, not immediately drop valid orders to a DLQ.',
            },
            {
              id: 'b',
              label: 'On non-retryable deserialization/schema errors (poison pills) after safely flushing the raw payload + offset + error metadata to the DLQ.',
              explanation:
                'Correct! Replaying corrupt JSON will never succeed; isolating it to a DLQ lets healthy records behind it proceed.',
            },
            {
              id: 'c',
              label: 'Before opening the DLQ producer connection so commits run faster.',
              explanation: 'Incorrect: committing before DLQ publish acks risks silent data loss if DLQ write fails.',
            },
            {
              id: 'd',
              label: 'Only if enable.auto.commit is true.',
              explanation: 'Incorrect: manual commits after sink/DLQ confirmation are safer than auto-commit.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-2-3',
          question: 'In GCP Pub/Sub, why can messages fail to reach a configured Dead-Letter Topic after max_delivery_attempts?',
          options: [
            {
              id: 'a',
              label: 'The Pub/Sub service agent lacks roles/pubsub.publisher on the DLT and roles/pubsub.subscriber on the source subscription.',
              explanation:
                'Correct! Pub/Sub dead-letter forwarding runs under the managed GCP Pub/Sub service agent identity and requires explicit IAM bindings on both resources.',
            },
            {
              id: 'b',
              label: 'Dead-Letter Topics require Kafka Connect bridges.',
              explanation: 'Incorrect: Pub/Sub forwards natively when IAM is granted.',
            },
            {
              id: 'c',
              label: 'Pull subscriptions do not support dead-letter policies.',
              explanation: 'Incorrect: both pull and push subscriptions support dead-letter policies.',
            },
            {
              id: 'd',
              label: 'Ordering keys disable dead-letter delivery automatically.',
              explanation: 'Incorrect: ordering keys work with dead-letter topics.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-theory-05', 'fc-theory-07', 'fc-de-06', 'fc-gcp-05'],
      relatedDrillIds: [
        'de-kafka-advertised-listeners',
        'de-consumer-rewind-poison-pill',
        'de-cdc-unkeyed-out-of-order',
        'gcp-pubsub-ack-deadline',
      ],
      relatedExercisePath: 'exercises/python',
      relatedLabTrack: 'de',
    },
    {
      id: 'ch-2-3',
      actId: 'act-2',
      number: '2.3',
      title: 'Stream Processing — Apache Flink, GCP Dataflow (Apache Beam), Windows & Watermarks',
      subtitle:
        'Event time vs processing time, watermark heuristics, allowed lateness, late side outputs, RocksDB checkpoints & Dataflow Engine',
      estimatedMinutes: 30,
      professions: ['de', 'gcp'],
      painFirst: {
        headline: 'Mobile App Offline Events Corrupt Yesterday Hourly Revenue & OOM RocksDB',
        scenario:
          'A ride-hailing stream processor groups payments using processing-time windows (when Kafka received them) and keeps unbounded stateful session keys with no watermark or state TTL. After a 2-hour subway outage reconnects 180,000 phones, delayed events dump into the wrong hour while unbounded state exhausts RocksDB memory.',
        failureCost:
          'Financial hourly dashboards fail reconciliation, legitimate late mobile receipts vanish or pollute current hours, and the streaming cluster enters a checkpoint-timeout crash loop.',
      },
      sections: [
        {
          heading: '1. Event Time vs Processing Time & Watermark Heuristics',
          paragraphs: [
            'Processing time is the wall clock of the Flink/Beam worker when it reads a message; Event time is the timestamp embedded inside the record when the user or sensor actually acted. Real pipelines suffer network jitter, mobile offline queues, and Kafka partition skew—so events regularly arrive out of order.',
            'A Watermark W(t) is a monotonic assertion flowing inline with the stream declaring: "No more events with event_time < t are expected." Bounded-out-of-orderness watermarks compute W = max_seen_event_ts - delta (for example, max_ts - 30s). A tumbling 10:00-10:05 window triggers firing once W crosses 10:05.',
          ],
          bullets: [
            'Idle partitions freeze minimum watermarks across parallel subtasks unless withIdleness(...) / watermark idle timeouts are enabled.',
            'Too-small delta fires windows prematurely and increases late data; too-large delta raises end-to-end window output latency.',
          ],
          takeaway:
            'Aggregate business metrics on Event Time driven by bounded-out-of-orderness Watermarks rather than Processing Time.',
        },
        {
          heading: '2. Windows, Allowed Lateness & Late-Data Side Outputs',
          paragraphs: [
            'Even well-tuned watermarks cannot wait hours for one disconnected phone without exploding in-memory window buffers. Streaming engines bound state with Allowed Lateness plus Late-Data Side Outputs.',
            'When W reaches window_end, the window fires its main result. If Allowed Lateness (e.g., 5 minutes) is configured, the window state remains retained until W >= window_end + allowed_lateness, emitting updated corrections for slightly tardy events. Any event arriving AFTER window_end + allowed_lateness is evicted from main state and routed cleanly to a Late Side Output tag for backfill/reconciliation without inflating state indefinitely.',
          ],
          bullets: [
            'Tumbling windows: fixed non-overlapping slices (e.g., 5 min).',
            'Sliding/Hopping windows: overlapping moving aggregates (e.g., 10 min size, 1 min slide).',
            'Session windows: activity bursts closed after an inactivity gap.',
          ],
          takeaway:
            'Always pair watermarks with finite allowedLateness + a sideOutputLateData sink so state expires deterministically.',
        },
        {
          heading: '3. RocksDB Incremental Checkpoints & GCP Dataflow Streaming Engine',
          paragraphs: [
            'Stateful operators in Apache Flink maintain keyed state either on JVM heap (fast, limited by RAM/GC) or in embedded RocksDB (LSM-tree on local NVMe/SSD supporting multi-TB keyed state with incremental SSTable checkpoints via Chandy-Lamport barriers).',
            'On GCP, Cloud Dataflow runs Apache Beam pipelines using the same event-time, watermark, and side-output semantics. Enabling Dataflow Streaming Engine moves shuffle state and window timers off worker VM disks into Google managed storage—letting Dataflow autoscale compute cleanly and cutting worker disk/RAM overhead.',
          ],
          bullets: [
            'Configure Flink State TTL on keyed join/dedup state so cold historical keys expire automatically.',
            'In Beam/Dataflow, write late side-output PCollections to a separate GCS/BigQuery audit table.',
          ],
          takeaway:
            'Use RocksDB incremental checkpoints in Flink (or Dataflow Streaming Engine on GCP) plus State TTL to keep terabyte streaming state recoverable and bounded.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-2-3-flink-watermarks',
          title: 'Flink / Dataflow Event-Time Watermark, Window & Side-Output Pipeline',
          subtitle:
            'Trace out-of-order events, bounded watermark advancement, RocksDB checkpoints, and late side outputs',
          nodes: [
            {
              id: 'stream',
              label: 'Out-of-Order Events',
              sublabel: 't=10:04, 10:06, 10:01',
              lane: 1,
              badge: 'EVENT TIME',
              accent: 'blue',
              detail:
                'Events carry producer event_ts and arrive skewed across Kafka/PubSub partitions.',
            },
            {
              id: 'wm',
              label: 'Watermark Generator',
              sublabel: 'W = max_ts - 30s',
              lane: 1,
              badge: 'HEURISTIC',
              accent: 'purple',
              detail:
                'Tracks max seen event_ts minus lag tolerance (plus idleness timeout for quiet partitions) and emits monotonic Watermarks.',
            },
            {
              id: 'win',
              label: 'Keyed Window Operator',
              sublabel: '5m Tumbling + Lateness',
              lane: 1,
              badge: 'STATEFUL',
              gcpService: 'Dataflow',
              accent: 'orange',
              detail:
                'Accumulates panes per key until W >= window_end; retains state briefly for allowedLateness updates.',
            },
            {
              id: 'rocksdb',
              label: 'RocksDB / Streaming Eng',
              sublabel: 'Incremental Checkpoint',
              lane: 0,
              badge: 'STATE BACKEND',
              accent: 'yellow',
              detail:
                'Stores keyed state in local RocksDB SSTables (Flink) or managed Streaming Engine backend (Dataflow) with periodic GCS/S3 snapshots.',
            },
            {
              id: 'main_sink',
              label: 'Main Window Sink',
              sublabel: 'On-time + Lat. Updates',
              lane: 1,
              badge: 'PRIMARY OUT',
              accent: 'green',
              detail:
                'Receives timely window outputs and allowed-lateness corrections via idempotent upsert.',
            },
            {
              id: 'late_side',
              label: 'Late-Data Side Output',
              sublabel: 't < W - allowedLate',
              lane: 2,
              badge: 'SIDE OUTPUT',
              accent: 'red',
              detail:
                'Captures ultra-late records safely after window purge for audit/backfill without unbounded state growth.',
            },
          ],
          edges: [
            { from: 'stream', to: 'wm', label: 'Assign event_ts', animated: true },
            { from: 'wm', to: 'win', label: 'Events + Watermark W', animated: true },
            { from: 'win', to: 'rocksdb', label: 'Barrier SSTable snap', dashed: true },
            { from: 'win', to: 'main_sink', label: 'W >= window_end', animated: true },
            { from: 'win', to: 'late_side', label: 'Past allowedLateness', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Skewed Event-Time Stream Enters Watermark Assigner',
              activeNodeIds: ['stream', 'wm'],
              activeEdgeIndices: [0],
              caption:
                'Assigner extracts event_ts from payload (never worker wall time) and tracks W = max_ts - lag.',
            },
            {
              title: 'Step 2: Keyed Operator Buffers & Checkpoints State',
              activeNodeIds: ['wm', 'win', 'rocksdb'],
              activeEdgeIndices: [1, 2],
              caption:
                'Events route by entity key to RocksDB / Streaming Engine state; Chandy-Lamport barriers snapshot incremental state to GCS.',
            },
            {
              title: 'Step 3: Watermark Crosses Window End -> Main Sink Emits',
              activeNodeIds: ['win', 'main_sink'],
              activeEdgeIndices: [3],
              caption:
                'Once W passes window_end, aggregated metrics fire downstream; updates within allowedLateness amend the pane.',
            },
            {
              title: 'Step 4: Expired Ultra-Late Event Routes to Side Output',
              activeNodeIds: ['win', 'late_side'],
              activeEdgeIndices: [4],
              caption:
                'After window_end + allowedLateness, state purges cleanly and overdue events divert to late_side for separate reconciliation.',
            },
          ],
        },
        {
          kind: 'embedded-sim',
          id: 'vis-2-3-flink-sim',
          simId: 'de-airflow-flink',
          title: 'Interactive Stream Watermarks & Lateness Simulator',
          subtitle:
            'Inspect event-time watermarks, late-arrival classification, and window firing inside the Data Engineering Lab',
          targetTrack: 'de',
        },
      ],
      codeComparisons: [
        {
          title: 'Unbounded Processing-Time Window vs Event-Time Watermark + Side Output',
          language: 'python',
          badLabel: 'Apache Beam processing-time window dropping/misbucketing late events',
          badCode: `# Naive Beam pipeline without explicit event timestamps or late side outputs:
(
    p
    | "ReadPubSub" >> beam.io.ReadFromPubSub(subscription=sub)
    | "Parse" >> beam.Map(json.loads)
    | "Window5m" >> beam.WindowInto(beam.window.FixedWindows(300))
    | "Sum" >> beam.CombinePerKey(sum)
)`,
          goodLabel: 'Timestamped event-time events + allowed_lateness + with_outputs late tag',
          goodCode: `from apache_beam.transforms.window import FixedWindows, TimestampedValue
from apache_beam.transforms.trigger import AccumulationMode, AfterWatermark, AfterProcessingTime

events = (
    p
    | "ReadPubSub" >> beam.io.ReadFromPubSub(subscription=sub)
    | "AssignEventTime" >> beam.Map(lambda raw: (
        (rec := json.loads(raw))["merchant_id"],
        TimestampedValue(rec["amount_cents"], rec["event_ts_sec"]),
    ))
    | "WindowWithLateness" >> beam.WindowInto(
        FixedWindows(300),
        trigger=AfterWatermark(late=AfterProcessingTime(30)),
        accumulation_mode=AccumulationMode.ACCUMULATING,
        allowed_lateness=600,
    )
    | "AggregateAndSplitLate" >> beam.ParDo(SafeWindowAgg()).with_outputs("late", main="on_time")
)`,
          explanation:
            'Assigning explicit TimestampedValue from business event_ts alongside allowed_lateness and a late side-output tag keeps hourly metrics accurate under mobile/network delays without infinite state growth.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Chandy-Lamport Asynchronous Checkpoint Barriers & Idle Partition Trap',
          summary: 'Why one silent Kafka partition can freeze every downstream Flink window.',
          formula: 'Operator_Watermark = min(Watermark(input_partition_0), ..., Watermark(input_partition_k))',
          deepDive: [
            'A multi-input operator advances its event-time clock to the MINIMUM watermark across all upstream partitions.',
            'If partition 3 receives zero traffic overnight, its watermark stays frozen at -infinity, blocking ALL windows on active partitions 0-2 unless .withIdleness(Duration.ofMinutes(1)) is configured.',
            'Checkpoints align (or unaligned-snapshot) barriers inline with data records so operator state + Kafka offsets snapshot atomically without halting the entire pipeline.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Dataflow (Apache Beam)', 'Dataflow Streaming Engine', 'Cloud Storage'],
        pattern:
          'Enable `--experiments=enable_streaming_engine` and explicit `--max_num_workers=2` on Cloud Dataflow streaming pipelines; write late side outputs and dead-letter PCollections directly to GCS or BigQuery tables.',
        creditGuardrail:
          'Streaming Dataflow bills continuously per worker vCPU + Streaming Engine data processed. Always run Beam `DirectRunner` unit tests offline first, cap `--max_num_workers=2` in cloud smoke tests, and run `gcloud dataflow jobs drain` / `cancel` as soon as verification finishes.',
      },
      quiz: [
        {
          id: 'q-2-3-1',
          question: 'Why did a Flink tumbling event-time window never fire even though 99% of partitions saw events 2 hours past window_end?',
          options: [
            {
              id: 'a',
              label: 'One idle partition never received events and lacked an idleness timeout, pinning min(partition_watermarks) in the past.',
              explanation:
                'Correct! Operators advance watermarks to the minimum across all input channels; configuring withIdleness() lets idle partitions drop out of watermark computation.',
            },
            {
              id: 'b',
              label: 'RocksDB deletes watermarks after 10 seconds.',
              explanation: 'Incorrect: watermarks flow as control markers in the stream, not RocksDB state.',
            },
            {
              id: 'c',
              label: 'Event time automatically falls back to processing time after 1 minute.',
              explanation: 'Incorrect: event-time pipelines wait deterministically for watermarks.',
            },
            {
              id: 'd',
              label: 'Tumbling windows require 100% sorted Kafka inputs.',
              explanation: 'Incorrect: bounded-out-of-orderness watermarks explicitly tolerate bounded skew.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-3-2',
          question: 'What happens to a record whose event_ts falls BEFORE (current_watermark - allowed_lateness)?',
          options: [
            {
              id: 'a',
              label: 'It forces Flink to recompute all historical checkpoints since startup.',
              explanation: 'Incorrect: purged windows are dropped from active window state.',
            },
            {
              id: 'b',
              label: 'It is dropped unless routed to a configured Late-Data Side Output for separate audit/backfill.',
              explanation:
                'Correct! Side outputs capture late stragglers cleanly while allowing main operator state to bound memory.',
            },
            {
              id: 'c',
              label: 'It overwrites the next future window timestamp automatically.',
              explanation: 'Incorrect: event timestamps are never silently rewritten to future windows.',
            },
            {
              id: 'd',
              label: 'RocksDB blocks all checkpoints forever.',
              explanation: 'Incorrect: late data does not stall checkpoint barriers.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-3-3',
          question: 'How does GCP Dataflow Streaming Engine reduce worker resource pressure compared to legacy Dataflow streaming?',
          options: [
            {
              id: 'a',
              label: 'It offloads window state, timers, and streaming shuffle out of worker VM disks/RAM into managed Google backend storage.',
              explanation:
                'Correct! Offloading state from worker VMs enables smaller compute-focused workers and faster autoscaling.',
            },
            {
              id: 'b',
              label: 'It converts Beam pipelines into single-threaded Python scripts.',
              explanation: 'Incorrect: Streaming Engine runs parallel distributed state backends.',
            },
            {
              id: 'c',
              label: 'It eliminates the need for watermarks or Pub/Sub acks.',
              explanation: 'Incorrect: Beam event-time watermarks and Pub/Sub acks remain core.',
            },
            {
              id: 'd',
              label: 'It disables autoscaling to save network hops.',
              explanation: 'Incorrect: Streaming Engine specifically improves autoscaling responsiveness.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-scala-07', 'fc-theory-03', 'fc-gcp-06'],
      relatedDrillIds: ['de-consumer-rewind-poison-pill', 'gcp-pubsub-ack-deadline'],
      relatedExercisePath: 'exercises/scala',
      relatedLabTrack: 'de',
    },
    {
      id: 'ch-2-4',
      actId: 'act-2',
      number: '2.4',
      title: 'Scala 2.13/3 & JVM Foundations — ADTs, Option/Either & G1GC Tuning',
      subtitle:
        'Sealed Algebraic Data Types, pure transforms vs SparkSession side effects, closure serialization traps & JVM G1GC sizing',
      estimatedMinutes: 30,
      professions: ['de', 'systems'],
      painFirst: {
        headline: 'Spark Driver Throws NotSerializableException Before Stage 1 & Executors Freeze in Full GC',
        scenario:
          'A Scala Spark job compiles cleanly, passes local unit tests, then crashes immediately on cluster launch with Task not serializable pointing to a non-serializable JDBC audit client—meanwhile another executor node stalls 18 seconds in Stop-The-World G1GC evacuation failures.',
        failureCost:
          'Production ETL batches fail at launch, long GC pauses trigger Spark heartbeat timeouts and speculative task duplicates, and null/unchecked exceptions hide partial data corruption.',
      },
      sections: [
        {
          heading: '1. Algebraic Data Types (ADTs), Exhaustive Pattern Matching & Scala 3 Enums',
          paragraphs: [
            'In Scala 2.13 (`sealed trait` + `case class` / `case object`) and Scala 3 (`enum`), closing a type hierarchy inside one file unlocks compiler-checked exhaustiveness on every `match` expression.',
            'Instead of throwing runtime `IllegalArgumentException` or returning `null`, model domain outcomes explicitly as closed ADTs. When a teammate adds a new `RefundRequested` or `RateLimited` case months later, `scalac` immediately flags every switch/match site missing that branch at compile time—unless you defeated the compiler with a lazy catch-all `case _ =>`.',
          ],
          bullets: [
            'Avoid `case _ =>` on `sealed trait` / `enum` matches so new domain variants become compile-time refactoring guides.',
            'Prefer immutable `case class` value types over mutable `var` DTOs inside distributed transforms.',
          ],
          takeaway:
            'Closed ADTs + exhaustive `match` turn missing business-case bugs from midnight runtime outages into instant compiler errors.',
        },
        {
          heading: '2. Option, Try, Either & Separating Pure Core from Spark Side Effects',
          paragraphs: [
            'Scala splits missing values and failure semantics cleanly: `Option[T]` (`Some`/`None`) for optional presence, `Try[T]` (`Success`/`Failure`) for catching throwing Java libraries, and `Either[DomainError, T]` (`Left`/`Right`) for typed business errors composable via `for`-comprehensions.',
            'Equally crucial for Spark and Flink: keep domain business logic as pure referentially transparent functions inside top-level `object` singletons (zero `SparkSession`, zero DB pools), and keep `SparkSession` I/O strictly in a thin orchestration shell. Pure functions unit-test in milliseconds without booting a local JVM Spark cluster.',
          ],
          bullets: [
            'Never call `.get` on `Option`, `Try`, or `Either`; use `.fold`, `.getOrElse`, or `match`.',
            'Pure `object` transforms are automatically safe from accidental outer-class closure capture.',
          ],
          takeaway:
            'Model failures with `Option`/`Either` and isolate pure transforms in stateless `object` modules away from `SparkSession` I/O.',
        },
        {
          heading: '3. The JVM Closure Serialization Trap & G1GC Pause Tuning',
          paragraphs: [
            'When a lambda inside `dataset.map(...)` or `rdd.filter(...)` references even a simple `Int` or `String` field of an enclosing `class`, the JVM compiler compiles that reference as `this.threshold`—capturing the entire enclosing object graph! If that class also holds a `SparkSession`, logger, or JDBC client, Spark throws `java.io.NotSerializableException` before sending tasks to executors.',
            'Once tasks run on executors, JVM garbage collection matters. G1GC splits the heap into regions and aims for bounded pause targets (`-XX:MaxGCPauseMillis=200`). Avoid stuffing 64 GB JVM heaps with huge `HashMap` caches (prefer Spark Tungsten off-heap binary memory + native SQL expressions), and enable `-XX:+UseG1GC` with explicit `-XX:InitiatingHeapOccupancyPercent` tuning when running stateful JVM workers.',
          ],
          bullets: [
            'Fix closure capture in 2 lines: bind `val localLimit = threshold` locally before the transformation, or move functions into a stateless `object`.',
            'Tungsten stores Spark DataFrame/SQL rows in compact off-heap byte arrays, bypassing JVM object header overhead (12-16 bytes per boxed object) and G1GC scanning.',
          ],
          takeaway:
            'Never let distributed lambdas close over `this`; prefer Tungsten off-heap DataFrame expressions over boxed JVM collections.',
        },
      ],
      visuals: [
        {
          kind: 'embedded-sim',
          id: 'vis-2-4-scala-sim',
          simId: 'scala-types',
          title: 'Interactive Scala ADT Exhaustiveness & Option/Either Pipeline Simulator',
          subtitle:
            'Test sealed trait pattern matches, Either error short-circuiting, and closure serialization rules',
          targetTrack: 'scala-spark',
        },
        {
          kind: 'animated-flow',
          id: 'vis-2-4-jvm-closure-gc',
          title: 'JVM Closure Serialization & Tungsten Off-Heap vs G1GC Heap Path',
          subtitle:
            'Compare how outer `this` capture crashes task dispatch vs stateless object + Tungsten execution',
          nodes: [
            {
              id: 'adt',
              label: 'Pure Domain ADT',
              sublabel: 'object + Either[Err,T]',
              lane: 1,
              badge: 'STATELESS',
              accent: 'green',
              detail:
                'Top-level object holds pure transforms; local val primitives detach completely from service classes.',
            },
            {
              id: 'ser',
              label: 'Closure Serializer',
              sublabel: 'Java / Kryo Check',
              lane: 1,
              badge: 'DRIVER GATE',
              accent: 'purple',
              detail:
                'Serializes task lambda + captured environment. Fails immediately with NotSerializableException if outer `this` with DB pool sneaks in.',
            },
            {
              id: 'driver',
              label: 'Spark Driver DAG',
              sublabel: 'Dispatches Bytecode',
              lane: 0,
              badge: 'COORDINATOR',
              accent: 'blue',
              detail:
                'Ships serialized task closures to worker executors once serialization checks pass.',
            },
            {
              id: 'g1gc',
              label: 'Executor G1GC Heap',
              sublabel: 'JVM Objects / UDF Risk',
              lane: 2,
              badge: 'GC REGION',
              accent: 'red',
              detail:
                'Boxed Scala/Java objects inside naive RDDs or row UDFs inflate heap and trigger Stop-The-World G1GC evacuation pauses.',
            },
            {
              id: 'tungsten',
              label: 'Tungsten Off-Heap',
              sublabel: 'Binary Columns, 0 GC',
              lane: 1,
              badge: 'FAST PATH',
              accent: 'green',
              detail:
                'Spark Catalyst SQL expressions operate directly on packed binary memory outside G1GC object graphs.',
            },
          ],
          edges: [
            { from: 'adt', to: 'ser', label: 'No outer `this` ref', animated: true },
            { from: 'ser', to: 'driver', label: 'Closure bytes valid', animated: true },
            { from: 'driver', to: 'tungsten', label: 'Catalyst codegen', animated: true },
            { from: 'driver', to: 'g1gc', label: 'Row UDF / RDD bloat', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Pure Object Captures Zero Service Handles',
              activeNodeIds: ['adt', 'ser'],
              activeEdgeIndices: [0],
              caption:
                'Copying class fields into local `val`s or placing helpers on an `object` ensures the closure references zero DB clients or SparkSessions.',
            },
            {
              title: 'Step 2: Driver Ships Serialized Tasks Safely',
              activeNodeIds: ['ser', 'driver'],
              activeEdgeIndices: [1],
              caption:
                'Kryo/Java serialization completes cleanly without throwing NotSerializableException before Stage 1.',
            },
            {
              title: 'Step 3: Tungsten Off-Heap Avoids G1GC Evacuation Spikes',
              activeNodeIds: ['driver', 'tungsten'],
              activeEdgeIndices: [2],
              caption:
                'Built-in DataFrame expressions execute whole-stage codegen over raw binary buffers—zero per-row GC pressure.',
            },
            {
              title: 'Step 4: Boxed RDD / Row-UDF Fallback Triggers G1GC Pauses',
              activeNodeIds: ['driver', 'g1gc'],
              activeEdgeIndices: [3],
              caption:
                'Materializing huge JVM HashMaps or boxed RDD tuples stresses G1GC humongous regions and risks heartbeat timeouts.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Outer `this` Closure Serialization Trap vs Local `val` / Pure `object`',
          language: 'scala',
          badLabel: 'Captures `this` (including non-serializable JdbcAuditClient)',
          badCode: `class OrderPipeline(auditClient: JdbcAuditService, minCents: Long) {
  def filterValid(ds: Dataset[Order]): Dataset[Order] = {
    // References \`this.minCents\` -> serializes entire OrderPipeline!
    ds.filter(o => o.amountCents >= minCents)
  }
}`,
          goodLabel: 'Pure companion object + local val binding + Either ADT',
          goodCode: `sealed trait ParseError
case object NegativeAmount extends ParseError

object OrderRules {
  def validate(o: Order, threshold: Long): Either[ParseError, Order] =
    if (o.amountCents < 0) Left(NegativeAmount)
    else Right(o).filterOrElse(_.amountCents >= threshold, NegativeAmount)
}

class OrderPipeline(auditClient: JdbcAuditService, minCents: Long) {
  def filterValid(ds: Dataset[Order]): Dataset[Order] = {
    val limit = minCents // Detaches primitive from \`this\`
    ds.filter(o => OrderRules.validate(o, limit).isRight)
  }
}`,
          explanation:
            'Binding `val limit = minCents` locally and placing pure rules inside a stateless `object` eliminates any hidden `this` reference, preventing `Task not serializable` while keeping domain errors strongly typed.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Why JVM Objects Cost 2-4x More RAM Than Tungsten Binary Rows',
          summary: '12-16 byte object headers, pointer indirection, and G1GC evacuation reserve.',
          formula: 'JVM String("hello") ~= 16B header + 8B ref + 4B hash + 24B byte[] ~= 52 bytes\nTungsten UTF8String ~= 4B len + 5B payload = 9 bytes',
          deepDive: [
            'Every boxed Java/Scala object pays a Mark Word + Klass pointer header plus 8-byte alignment padding.',
            'G1GC splits the heap into ~2048 regions and keeps ~10% (`-XX:G1ReservePercent`) free to avoid to-space exhaustion during evacuation pauses.',
            'Objects larger than 50% of one G1 region become Humongous Allocations in Old Gen directly—a classic hazard of caching huge broadcast arrays in Scala.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-2-4-1',
          question: 'Why does `ds.filter(e => e.amount >= threshold)` throw `NotSerializableException: JdbcClient` when `threshold: Long` is a class constructor parameter?',
          options: [
            {
              id: 'a',
              label: 'Scala Long does not implement java.io.Serializable.',
              explanation: 'Incorrect: primitive Long is trivially serializable.',
            },
            {
              id: 'b',
              label: 'Reading a member field inside the lambda compiles to `this.threshold`, forcing Spark to serialize the enclosing class and its `JdbcClient` field.',
              explanation:
                'Correct! JVM inner closures capture the enclosing `this` reference whenever any instance field/method is accessed.',
            },
            {
              id: 'c',
              label: 'Dataset.filter forbids numeric comparisons in Scala.',
              explanation: 'Incorrect: numeric comparisons work once detached from non-serializable outer objects.',
            },
            {
              id: 'd',
              label: 'Spark always requires Kryo registration for Long primitives.',
              explanation: 'Incorrect: primitives serialize natively.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-4-2',
          question: 'What is the danger of putting `case _ => Left("unknown")` at the bottom of a `match` over a `sealed trait`?',
          options: [
            {
              id: 'a',
              label: 'It suppresses compiler exhaustiveness warnings when new ADT cases are added later.',
              explanation:
                'Correct! Without `case _`, `scalac` flags unhandled cases immediately at compile time.',
            },
            {
              id: 'b',
              label: 'It forces G1GC full collections on every call.',
              explanation: 'Incorrect: pattern match exhaustiveness is a compile-time property.',
            },
            {
              id: 'c',
              label: 'Scala forbids wildcard patterns on sealed traits.',
              explanation: 'Incorrect: Scala compiles `case _`, which is why discipline is required to avoid hiding missing branches.',
            },
            {
              id: 'd',
              label: 'It converts Option into null at runtime.',
              explanation: 'Incorrect: Option remains Some/None.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-4-3',
          question: 'Which failure container explicitly models typed domain errors (like `Left(InvalidCurrency)`) cleanly in Scala?',
          options: [
            {
              id: 'a',
              label: 'Option[T]',
              explanation: 'Incorrect: Option carries no error detail when returning None.',
            },
            {
              id: 'b',
              label: 'Either[DomainError, T]',
              explanation:
                'Correct! Either preserves strongly typed error ADTs on the Left and happy-path values on the Right.',
            },
            {
              id: 'c',
              label: 'null references',
              explanation: 'Incorrect: null reintroduces NullPointerException bugs.',
            },
            {
              id: 'd',
              label: 'var mutable globals',
              explanation: 'Incorrect: mutable globals break referential transparency and Spark thread safety.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-scala-01', 'fc-scala-02', 'fc-scala-05', 'fc-scala-06'],
      relatedDrillIds: ['scala-spark-not-serializable'],
      relatedExercisePath: 'exercises/scala',
      relatedLabTrack: 'scala-spark',
    },
    {
      id: 'ch-2-5',
      actId: 'act-2',
      number: '2.5',
      title: 'Apache Spark, GCP Dataproc & Git Part II (Team PRs, Rebasing & 3-Way Conflicts)',
      subtitle:
        'Catalyst plans, narrow vs wide stages, reduceByKey vs groupByKey, salted skew/AQE, Dataproc Serverless & safe 3-way rebases',
      estimatedMinutes: 40,
      professions: ['de', 'git', 'gcp'],
      painFirst: {
        headline: 'Executor 199/200 Spills 38 GB & OOMs While a Blind Rebase `--ours` Wipes Out Your Teammate Schema Fix',
        scenario:
          'Two failures hit one sprint: first, a Spark job calls `rdd.groupByKey()` on merchant events where one mega-merchant owns 45% of rows—freezing Stage 2 at 199/200 tasks until OOM. Second, rushing to deploy the fix, an engineer runs `git pull --rebase`, hits a conflict with a teammate merged commit on `main`, runs `git checkout --ours`, and silently deletes their partition-key guard.',
        failureCost:
          '40 minutes of cluster runtime burns into OOM crashes, Dataproc bills mount on stalled clusters, and main suffers a silent regression because a 3-way conflict was resolved blindly.',
      },
      sections: [
        {
          heading: '1. Catalyst Optimizer, Narrow vs Wide Shuffle Stages & `reduceByKey`',
          paragraphs: [
            'Spark SQL and DataFrames pass queries through Catalyst: Unresolved Logical Plan -> Analyzed Plan -> Optimized Logical Plan (predicate pushdown, column pruning, constant folding) -> Physical Plans -> Whole-Stage Codegen.',
            'Execution splits into Stages wherever a Wide dependency occurs. Narrow transforms (`map`, `filter`, `coalesce` when shrinking) read from one parent partition and pipeline inside a single stage with zero network shuffle. Wide transforms (`groupByKey`, `reduceByKey`, `repartition`, `sortMergeJoin`) hash/range-shuffle bytes across the cluster over TCP + disk spill. Always choose `reduceByKey` or DataFrame `groupBy().sum()` over `rdd.groupByKey().mapValues(_.sum)` because `reduceByKey` executes a map-side partial combine BEFORE crossing the network, slashing shuffle volume by orders of magnitude.',
          ],
          bullets: [
            'Use `.explain("extended")` to inspect whether filters pushed down into Parquet/Iceberg scans (`PushedFilters`).',
            'Use `coalesce(N)` to shrink partitions after selective filters without a shuffle; use `repartition(N)` when you explicitly need an even re-balance or partition increase.',
          ],
          takeaway:
            'Every wide shuffle draws a Stage boundary; map-side combining (`reduceByKey` / DataFrame agg) prevents shipping raw unaggregated records over the network.',
        },
        {
          heading: '2. Data Skew Mitigation: Salting & Spark 3 AQE + GCP Dataproc Serverless',
          paragraphs: [
            'Even with `reduceByKey`, joining or grouping a power-law skewed key (where 1 merchant holds 40% of events) forces a single reducer task to process 40% of the shuffle while 199 peers sit idle (the straggler 199/200 problem).',
            'Spark 3 Adaptive Query Execution (AQE: `spark.sql.adaptive.enabled=true`, `spark.sql.adaptive.skewJoin.enabled=true`) inspects actual shuffle partition byte sizes at runtime, dynamically coalescing tiny partitions and splitting oversized skewed partitions into sub-tasks. For custom pre-AQE skew or extreme hot-key joins, salt keys into `0..K-1` buckets (`concat(key, "_", floor(rand() * K))`), aggregate/join on salted keys (replicating the smaller dimension table `K` times), then aggregate a final pass without salt. On GCP, run Spark via **Dataproc Serverless** (auto-scaled, zero idle VMs) or **ephemeral Dataproc clusters** reading/writing `gs://` GCS buckets with `--max-idle=10m` rather than keeping persistent HDFS VMs alive.',
          ],
          bullets: [
            'Broadcast small dimension tables (`broadcast(dimDf)`) under ~10-50 MB to turn expensive SortMergeJoins into shuffle-free BroadcastHashJoins.',
            'Never leave static Dataproc VMs idling overnight—store state in GCS/BigQuery/Iceberg and delete compute immediately.',
          ],
          takeaway:
            'Combine AQE skew splitting, key salting, and Dataproc Serverless on GCS so skew neither OOMs tasks nor wastes cloud cluster hours.',
        },
        {
          heading: '3. Git Part II: Team PRs, `git fetch` vs `pull --rebase` & 3-Way Conflicts',
          paragraphs: [
            'On multi-engineer teams, `main` moves forward while your feature branch is open. Running `git fetch origin` updates `origin/main` without modifying your working tree so you can inspect incoming teammate commits (`git log --oneline HEAD..origin/main`) before touching your branch.',
            'When you run `git rebase origin/main`, Git rewinds your feature commits, fast-forwards to `origin/main`, and replays your commits one by one. If both you and a teammate modified the same lines, Git pauses with `<<<<<<< HEAD` (during rebase, `HEAD` is `origin/main` — the target base!), `=======`, and `>>>>>>> <your-commit-msg>`. **NEVER** run `git checkout --ours` or `--theirs` blindly on a shared contract file—both flags erase one engineer work! Instead, edit the file to preserve BOTH changes cleanly, verify tests pass, stage (`git add`), run `git rebase --continue`, and update your personal PR branch with `git push --force-with-lease` (which rejects the push if unseen remote commits exist).',
          ],
          bullets: [
            'Keep PRs focused and small (or stacked behind narrow interfaces) so reviewers actually catch subtle concurrency/data bugs.',
            'Never rebase commits already pushed to a shared branch where teammates have stacked work without coordination.',
          ],
          takeaway:
            'During `git rebase`, `HEAD` is the upstream base and `--theirs` is your replayed commit—inspect both hunks, merge both intents, test, and push with `--force-with-lease`.',
        },
      ],
      visuals: [
        {
          kind: 'formula-explorer',
          id: 'vis-2-5-skew-formula',
          formulaId: 'spark-shuffle-skew',
          title: 'Interactive Spark Shuffle Skew, Salting & Memory Spill Calculator',
          subtitle:
            'Compare naive skewed single-task execution vs K-salt fan-out and AQE partition coalescing',
        },
        {
          kind: 'embedded-sim',
          id: 'vis-2-5-spark-sim',
          simId: 'spark-dag',
          title: 'Interactive Spark Catalyst DAG & Narrow/Wide Stage Simulator',
          subtitle:
            'Inspect stage boundaries, reduceByKey map-side combines, and AQE skew mitigation in the Scala/Spark Lab',
          targetTrack: 'scala-spark',
        },
        {
          kind: 'animated-flow',
          id: 'vis-2-5-git-rebase-flow',
          title: 'Git Part II: Fetch, Rebase, 3-Way Conflict Resolution & --force-with-lease',
          subtitle:
            'Follow how a feature branch integrates an updated origin/main cleanly without dropping teammate commits',
          nodes: [
            {
              id: 'orig_main',
              label: 'origin/main Moved',
              sublabel: 'Teammate merged PR #2',
              lane: 0,
              badge: 'UPSTREAM',
              accent: 'blue',
              detail:
                'Teammate added schema_version & key normalization on main while your local branch stayed on older commit C0.',
            },
            {
              id: 'feat_local',
              label: 'Local feat/ Branch',
              sublabel: 'Commits F1, F2 vs C0',
              lane: 2,
              badge: 'YOUR WORK',
              accent: 'purple',
              detail:
                'Your feature commits modify the overlapping schema block for watermark metrics.',
            },
            {
              id: 'fetch',
              label: 'git fetch + rebase',
              sublabel: 'Replays F1, F2 on main',
              lane: 1,
              badge: 'INSPECT FIRST',
              accent: 'orange',
              detail:
                'Updates origin/main safely, rewinds F1/F2, and begins replaying them onto the new upstream tip.',
            },
            {
              id: 'conflict',
              label: '3-Way Conflict Merge',
              sublabel: 'Keep BOTH intents',
              lane: 1,
              badge: 'NO --ours/--theirs',
              accent: 'red',
              detail:
                'Open <<<<<<< HEAD markers, preserve BOTH upstream schema_version AND your watermark fields, then run pytest/tests.',
            },
            {
              id: 'pr_ready',
              label: 'Rebased PR Ready',
              sublabel: 'push --force-with-lease',
              lane: 0,
              badge: 'LINEAR & SAFE',
              accent: 'green',
              detail:
                'Clean linear history verified by tests; --force-with-lease protects against overwriting unseen remote commits.',
            },
          ],
          edges: [
            { from: 'orig_main', to: 'fetch', label: 'Fetch remote tip', animated: true },
            { from: 'feat_local', to: 'fetch', label: 'Replay F1, F2', animated: true },
            { from: 'fetch', to: 'conflict', label: 'Same lines edited', animated: true },
            { from: 'conflict', to: 'pr_ready', label: 'Reconcile + test + push', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Fetch Latest origin/main Before Blindly Pulling',
              activeNodeIds: ['orig_main', 'feat_local', 'fetch'],
              activeEdgeIndices: [0, 1],
              caption:
                'Teammate merged PR #2 onto main. `git fetch origin` lets you inspect upstream changes before replaying F1/F2.',
            },
            {
              title: 'Step 2: 3-Way Conflict Pauses Rebase at Overlapping Block',
              activeNodeIds: ['fetch', 'conflict'],
              activeEdgeIndices: [2],
              caption:
                'Git pauses with <<<<<<< HEAD (origin/main) and >>>>>>> F1 (your commit). Never use blind --ours or --theirs!',
            },
            {
              title: 'Step 3: Combine Both Changes, Verify Tests & Rebase Continue',
              activeNodeIds: ['conflict'],
              activeEdgeIndices: [2],
              caption:
                'Edit out conflict markers keeping BOTH teammate and your logic, run tests, `git add`, and `git rebase --continue`.',
            },
            {
              title: 'Step 4: Push Personal PR Branch Safely With --force-with-lease',
              activeNodeIds: ['conflict', 'pr_ready'],
              activeEdgeIndices: [3],
              caption:
                'Linear PR branch updates safely on origin without clobbering un-fetched commits, ready for code review.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Spark `groupByKey` OOM vs Map-Side `reduceByKey` & Salted Skew Agg',
          language: 'scala',
          badLabel: 'groupByKey() shuffles every unaggregated row into 1 skewed executor',
          badCode: `val totals = eventsRdd
  .map(e => (e.merchantId, e.amountCents))
  .groupByKey()            // 100% raw rows shipped over network!
  .mapValues(_.sum)        // Mega-merchant hits Java heap OOM`,
          goodLabel: 'Map-side partial aggregation + 2-phase salt for extreme skew',
          goodCode: `val saltedTotals = eventsRdd
  .map { e =>
    val salt = scala.util.hashing.MurmurHash3.stringHash(e.eventId) & 0x0f
    ((e.merchantId, salt), e.amountCents)
  }
  .reduceByKey(_ + _)      // Map-side combine inside each partition!
  .map { case ((merchantId, _), partial) => (merchantId, partial) }
  .reduceByKey(_ + _)      // Tiny 16-row final merge per merchant`,
          explanation:
            'Two-stage salted `reduceByKey` distributes one giant merchant across 16 salted reducers with map-side partial sums before performing a negligible final sum.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Git 3-Way Rebase Polarity (`HEAD` vs `--theirs`)',
          summary: 'Why developers constantly erase their own or their teammate code during `git rebase`.',
          formula: 'git merge feat   -> HEAD = current branch (ours), incoming = feat (theirs)\ngit rebase main  -> HEAD = upstream main (ours!), replayed commit = your feat (theirs!)',
          deepDive: [
            'During `git rebase origin/main`, Git checks out `origin/main` first and applies your commits on top, which flips `--ours` to mean `origin/main` and `--theirs` to mean your commit.',
            'Regardless of polarity, choosing `--ours` or `--theirs` wholesale on a shared code file deletes the other engineer work.',
            'Always manually synthesize both hunks, verify `git diff origin/main...HEAD`, and run your test suite before `git rebase --continue`.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Dataproc Serverless', 'Dataproc Ephemeral Clusters', 'Google Cloud Storage (gs://)'],
        pattern:
          'Submit Spark jobs via `gcloud dataproc batches submit` (Serverless) or short-lived clusters reading/writing Parquet/Iceberg directly on `gs://` rather than HDFS.',
        creditGuardrail:
          'Persistent Dataproc master + worker VMs burn credits 24/7 even with zero jobs running. Always pass `--max-idle=10m` on ephemeral clusters or use Dataproc Serverless batches, and test Catalyst plans locally with small Parquet samples before submitting.',
      },
      quiz: [
        {
          id: 'q-2-5-1',
          question: 'Why does `reduceByKey(_ + _)` avoid the Stage 2 network/memory blowup seen in `groupByKey().mapValues(_.sum)`?',
          options: [
            {
              id: 'a',
              label: 'reduceByKey runs a map-side combine per partition before shuffling, drastically shrinking network bytes and reducer RAM.',
              explanation:
                'Correct! Instead of buffering all raw records per key in a CompactBuffer, each mapper collapses local values into one partial sum per key before the shuffle.',
            },
            {
              id: 'b',
              label: 'reduceByKey bypasses network shuffles completely on every cluster.',
              explanation: 'Incorrect: reduceByKey is still a wide dependency that shuffles partial aggregates.',
            },
            {
              id: 'c',
              label: 'groupByKey disables Catalyst whole-stage codegen on DataFrames.',
              explanation: 'Incorrect: RDD groupByKey does not even enter Catalyst.',
            },
            {
              id: 'd',
              label: 'reduceByKey converts Scala Longs into Python floats.',
              explanation: 'Incorrect: types remain intact on the JVM.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-5-2',
          question: 'While running `git pull --rebase origin main`, a conflict occurs in `src/schema.py`. What is the ONLY safe resolution rule?',
          options: [
            {
              id: 'a',
              label: 'Run `git checkout --ours src/schema.py` to keep your feature code.',
              explanation: 'Incorrect: during rebase `--ours` is actually `main`, AND blind flags wipe out one author edits.',
            },
            {
              id: 'b',
              label: 'Inspect both `<<<<<<< HEAD` and incoming hunks, combine both teammate and your changes, remove markers, run tests, then `git add` & `git rebase --continue`.',
              explanation:
                'Correct! True 3-way conflict resolution preserves both intents and validates behavior via tests before continuing.',
            },
            {
              id: 'c',
              label: 'Run `git push --force` immediately before resolving.',
              explanation: 'Incorrect: unresolved conflict markers will break runtime syntax and fail CI.',
            },
            {
              id: 'd',
              label: 'Delete `src/schema.py` and re-init the repository.',
              explanation: 'Incorrect: destructive and breaks history.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-5-3',
          question: 'Which Spark 3 setting lets the engine automatically split straggler skewed partitions at runtime?',
          options: [
            {
              id: 'a',
              label: 'spark.sql.adaptive.enabled=true paired with spark.sql.adaptive.skewJoin.enabled=true (AQE)',
              explanation:
                'Correct! Adaptive Query Execution inspects runtime shuffle stage metrics and splits oversized partitions dynamically.',
            },
            {
              id: 'b',
              label: 'coalesce(1) before every join',
              explanation: 'Incorrect: coalesce(1) destroys parallelism and puts 100% of data onto 1 task.',
            },
            {
              id: 'c',
              label: 'Disabling predicate pushdown',
              explanation: 'Incorrect: disabling pushdown increases scanned I/O and makes skew worse.',
            },
            {
              id: 'd',
              label: 'Putting DataFrames into RDD.groupByKey()',
              explanation: 'Incorrect: defeats Catalyst/Tungsten and AQE.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: [
        'fc-scala-03',
        'fc-scala-04',
        'fc-scala-08',
        'fc-scala-09',
        'fc-gcp-07',
        'fc-git-07',
        'fc-git-08',
        'fc-git-09',
      ],
      relatedDrillIds: [
        'de-spark-groupbykey-oom',
        'scala-spark-not-serializable',
        'git-rebase-conflict-drop',
      ],
      relatedExercisePath: 'exercises/scala',
      relatedLabTrack: 'scala-spark',
    },
    {
      id: 'ch-2-6',
      actId: 'act-2',
      number: '2.6',
      title: 'Database Scaling, Sharding, Read Replicas & Backup/DR (RPO/RTO)',
      subtitle:
        'Consistent hashing with virtual nodes, hot-key shard skew, replica lag read-your-own-writes, W+R>N quorums & WAL PITR failover',
      estimatedMinutes: 35,
      professions: ['de', 'systems', 'gcp'],
      painFirst: {
        headline: 'Modulo Resharding Floods 88% of Keys Across the Network While Replica Lag Double-Charges Users',
        scenario:
          'A team scales from 7 to 8 shards using `hash(user_id) % shard_count`, triggering an instant 87.5% data rebalance storm—and simultaneously deploys read replicas where newly submitted payments read back `PENDING` during an 850ms WAL lag window, prompting users to click Pay twice.',
        failureCost:
          'Cluster saturates network bandwidth during resharding, lagging read replicas cause user-facing double mutations, and an untested backup plan cannot recover from an accidental DELETE without hours of downtime.',
      },
      sections: [
        {
          heading: '1. Vertical Scaling vs Horizontal Sharding & Consistent Hashing With Virtual Nodes',
          paragraphs: [
            'Scale vertically (bigger CPU/NVMe/RAM, read replicas, connection pooling) as long as possible—sharding shatters cross-shard joins and distributed ACID transactions. When write throughput or working-set storage finally outgrows one primary node, shard horizontally.',
            'Range sharding (A-M on Shard 1, N-Z on Shard 2) supports fast range scans but creates hot shards on monotonically increasing IDs or timestamps. Simple modulo hashing (`hash(k) % S`) spreads keys evenly ONLY while `S` stays constant; adding one shard (`S -> S+1`) moves `S/(S+1)` (~80-95%) of all keys! Consistent hashing maps both shards (via multiple virtual nodes, e.g., 64-256 vnodes per physical shard) and keys onto a 0..2^32-1 (or 2^64-1) ring so scaling from `S` to `S+1` relocates only `~1/(S+1)` of keys.',
          ],
          bullets: [
            'Virtual nodes balance load across heterogeneous hardware and prevent small-cluster variance.',
            'Even consistent hashing fails on bad shard keys: unbounded partition keys (like `merchant_id` without a time bucket or salt) pile terabytes onto a single shard.',
          ],
          takeaway:
            'Use consistent hashing with virtual nodes so adding shards moves ~1/(S+1) keys, and bound hot partition keys with composite `(tenant, time_bucket)` keys.',
        },
        {
          heading: '2. Single-Leader Replication, Read-Your-Own-Writes & Leaderless Quorums (W + R > N)',
          paragraphs: [
            'Single-leader replication (PostgreSQL streaming replication, MySQL binlog, Cloud SQL Read Replicas) routes all writes to one Primary and streams WAL changes to Read Replicas. Synchronous standbys give zero-data-loss HA at cross-zone latency cost; asynchronous replicas scale read QPS cheaply but lag behind the primary.',
            'Under async replica lag, reading immediately after writing can miss your own commit (**Read-Your-Own-Writes violation**). Mitigate by pinning post-write reads to the primary for a short session window, passing the primary commit LSN (`pg_last_wal_replay_lsn() >= write_lsn`), or reading critical mutation confirmation straight from the write response. For multi-leader topologies, concurrent writes require deterministic conflict resolution (CRDTs or version vectors; avoid blind NTP LWW). In leaderless Dynamo/Cassandra-style replication across `N` replicas, enforcing `W + R > N` ensures read and write quorum sets overlap by at least one up-to-date node.',
          ],
          bullets: [
            'Example `N=3`: `W=2, R=2` (`2+2=4 > 3`) guarantees strong quorum intersection; `W=1, R=1` (`1+1 <= 3`) serves fast stale eventual reads.',
            'Always enforce unique idempotency keys on checkout endpoints so stale UI refreshes cannot trigger double charges.',
          ],
          takeaway:
            'Protect read-your-own-writes with primary/LSN routing after mutations, and understand when `W + R > N` intersection holds.',
        },
        {
          heading: '3. Backup & Disaster Recovery: `pg_dump` vs WAL PITR, RPO vs RTO & Failover Drills',
          paragraphs: [
            'Every DR plan boils down to two SLAs: **RPO (Recovery Point Objective)** — maximum acceptable data loss measured in time (e.g., 24h vs < 5 seconds) — and **RTO (Recovery Time Objective)** — maximum downtime allowed to restore service.',
            'Logical `pg_dump` runs SQL exports whose RPO equals the backup interval (often 24h) and whose RTO slows drastically as table indexes grow. Physical basebackups (`pg_basebackup` / block snapshots) paired with continuous WAL archiving to GCS/S3 deliver near-zero RPO and support **Point-In-Time Recovery (PITR)** to restore a clone 1 second before an accidental `DROP TABLE` or bad migration. On GCP Cloud SQL, Regional HA maintains a synchronous regional standby (~60s automatic failover RTO), while Cross-Region Read Replicas can be promoted manually during regional disasters.',
          ],
          bullets: [
            'An untested backup is just wishful thinking: schedule periodic PITR restore drills into isolated clone instances and time real RTO.',
            'PITR recovery time scales with `basebackup_restore_time + wal_replay_since_last_basebackup`—take frequent basebackups to bound WAL replay RTO.',
          ],
          takeaway:
            'Logical dumps give high RPO; continuous WAL archiving + basebackups deliver seconds-level RPO and surgical PITR clones—verified only through regular restore drills.',
        },
      ],
      visuals: [
        {
          kind: 'formula-explorer',
          id: 'vis-2-6-sharding-formula',
          formulaId: 'sharding-replication-sizing',
          title: 'Interactive Consistent Hashing, Quorum (W+R>N) & RPO/RTO Calculator',
          subtitle:
            'Compare consistent hashing 1/(S+1) vs modulo S/(S+1) key movement, W+R>N overlap, and WAL PITR RPO/RTO',
        },
        {
          kind: 'animated-flow',
          id: 'vis-2-6-replication-dr-flow',
          title: 'Primary -> Async Read Replicas -> WAL GCS PITR & Failover Flow',
          subtitle:
            'Trace synchronous HA standby writes, async replica lag routing, continuous WAL archiving to GCS, and PITR clone failover',
          nodes: [
            {
              id: 'app-router',
              label: 'App Read/Write Router',
              sublabel: 'Pin writes & LSN checks',
              lane: 1,
              badge: 'RYOW GUARD',
              accent: 'blue',
              detail:
                'Routes all mutations and post-write critical reads (within session LSN lag window) to Primary; routes stale-tolerant analytics/feeds to Read Replicas.',
            },
            {
              id: 'pg-primary',
              label: 'Primary Postgres',
              sublabel: 'Active RW + WAL Stream',
              lane: 1,
              badge: 'PRIMARY',
              gcpService: 'Cloud SQL',
              accent: 'green',
              detail:
                'Commits transactions to local WAL, sync-replicates to regional HA standby, and streams async WAL to read replicas and GCS.',
            },
            {
              id: 'ha-standby',
              label: 'Sync HA Standby',
              sublabel: 'Zone B (RPO=0 Failover)',
              lane: 0,
              badge: 'REGIONAL HA',
              gcpService: 'Cloud SQL HA',
              accent: 'purple',
              detail:
                'Maintains synchronous regional copy across zones so primary zone failure promotes Standby automatically with zero committed data loss.',
            },
            {
              id: 'read-replica-a',
              label: 'Async Read Replica',
              sublabel: 'WAL Lag ~200-850ms',
              lane: 2,
              badge: 'READ SCALE',
              accent: 'orange',
              detail:
                'Scales heavy read QPS and cross-region DR standby; susceptible to stale reads right after primary writes unless LSN-checked.',
            },
            {
              id: 'wal-gcs',
              label: 'Basebackup + WAL GCS',
              sublabel: 'Continuous Archive',
              lane: 0,
              badge: 'NEAR-0 RPO',
              gcpService: 'Cloud Storage',
              accent: 'yellow',
              detail:
                'Stores physical basebackups plus continuous WAL segments in durable GCS buckets for sub-minute RPO.',
            },
            {
              id: 'pitr-clone',
              label: 'PITR DR Clone Test',
              sublabel: 'Restore t - 1s Verified',
              lane: 2,
              badge: 'RTO DRILL',
              accent: 'red',
              detail:
                'Replays basebackup + WAL segments up to exact timestamp before bad DDL/drop, verifying real RTO and schema integrity.',
            },
          ],
          edges: [
            { from: 'app-router', to: 'pg-primary', label: 'Writes + post-write reads', animated: true },
            { from: 'pg-primary', to: 'ha-standby', label: 'Sync WAL (Zone B)', animated: true },
            { from: 'pg-primary', to: 'read-replica-a', label: 'Async WAL stream', animated: true },
            { from: 'app-router', to: 'read-replica-a', label: 'Bulk read QPS', dashed: true },
            { from: 'pg-primary', to: 'wal-gcs', label: 'Archive WAL segments', animated: true },
            { from: 'wal-gcs', to: 'pitr-clone', label: 'PITR replay drill', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Primary Commits & Sync-Replicates to HA Standby',
              activeNodeIds: ['app-router', 'pg-primary', 'ha-standby'],
              activeEdgeIndices: [0, 1],
              caption:
                'Router sends mutations to Primary, which flushes WAL and replicates synchronously to Regional HA Standby for RPO=0 zone failover.',
            },
            {
              title: 'Step 2: Async Read Replicas Scale Reads (RYOW Router Guards Lag)',
              activeNodeIds: ['app-router', 'pg-primary', 'read-replica-a'],
              activeEdgeIndices: [0, 2, 3],
              caption:
                'Async replica trails by ~200-850ms. Router pins post-write user reads to Primary (or LSN-caught replicas) while offloading public reads.',
            },
            {
              title: 'Step 3: Continuous WAL + Basebackup Stream to GCS',
              activeNodeIds: ['pg-primary', 'wal-gcs'],
              activeEdgeIndices: [4],
              caption:
                'WAL segments continuously archive to Cloud Storage, bounding potential data loss (RPO) to seconds even if an entire region fails.',
            },
            {
              title: 'Step 4: Scheduled PITR Clone Validates RTO & Bad-Migration Recovery',
              activeNodeIds: ['wal-gcs', 'pitr-clone'],
              activeEdgeIndices: [5],
              caption:
                'Periodic DR drills restore basebackup + WAL up to target timestamp `t - 1s` on an isolated clone to measure real RTO.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Modulo Resharding Storm + Blind Replica Read vs Consistent Hash + RYOW Guard',
          language: 'python',
          badLabel: 'hash(key) % S moves ~88% of keys + blind replica read ignores lag',
          badCode: `def pick_shard(key: str, shards: list[str]) -> str:
    idx = zlib.crc32(key.encode()) % len(shards)  # Resharding breaks ~88% of keys!
    return shards[idx]

def get_checkout_status(user_id: str) -> dict:
    # Always hits lagging async replica right after user paid on Primary!
    return replica_db.fetch_status(user_id)`,
          goodLabel: 'Virtual-node Consistent Hash Ring + primary/LSN Read-Your-Own-Writes guard',
          goodCode: `import bisect, hashlib

class ConsistentHashRing:
    def __init__(self, nodes: list[str], vnodes: int = 64) -> None:
        self._ring: list[tuple[int, str]] = []
        for node in nodes:
            for i in range(vnodes):
                h = int.from_bytes(hashlib.blake2b(f"{node}#{i}".encode(), digest_size=8).digest(), "big")
                self._ring.append((h, node))
        self._ring.sort(key=lambda item: item[0])
        self._keys = [item[0] for item in self._ring]

    def get_node(self, partition_key: str) -> str:
        h = int.from_bytes(hashlib.blake2b(partition_key.encode(), digest_size=8).digest(), "big")
        idx = bisect.bisect_left(self._keys, h) % len(self._ring)
        return self._ring[idx][1]

def get_checkout_status(user_id: str, just_wrote: bool) -> dict:
    db = primary_db if just_wrote else replica_db  # RYOW consistency!
    return db.fetch_status(user_id)`,
          explanation:
            'Virtual-node ring hashing relocates only ~1/(S+1) keys when adding a shard, and pinning post-write reads to the primary (or checking WAL LSN replay) eliminates async replica lag bugs.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Key Relocation, Quorum Intersection & PITR Math',
          summary: 'Core formulas governing horizontal scaling, leaderless quorums, and recovery objectives.',
          formula:
            'Modulo moved fraction: ~S / (S + 1)   |   Consistent Hash moved fraction: ~1 / (S + 1)\nLeaderless strong consistency: W + R > N   (e.g., N=3, W=2, R=2)\nPITR RTO ~= Basebackup Restore Time + (WAL Bytes Generated Since Basebackup / Replay Rate)',
          deepDive: [
            'Scaling from 7 to 8 shards via `hash % S` moves 7/8 (87.5%) of all keys; consistent hashing moves ~1/8 (12.5%).',
            'Setting W=N, R=1 optimizes reads while surviving zero write node failures; W=2, R=2 on N=3 tolerates 1 failed node for both reads and writes.',
            'Frequent basebackups keep WAL replay tail short so RTO meets tight incident SLAs.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud SQL for PostgreSQL (Regional HA & Cross-Region Replicas)', 'Cloud Storage PITR Backups'],
        pattern:
          'Use Cloud SQL Regional HA for automated ~60s failover inside a region, enable Point-In-Time Recovery (WAL archiving), and add async Read Replicas for read scaling or cross-region DR promotion.',
        creditGuardrail:
          'Cloud SQL HA doubles instance vCPU/RAM billing by provisioning a warm standby, and cross-region replicas bill full duplicate compute + egress. Practice Postgres primary/replica WAL streaming and PITR drills with local Docker Compose first, or spin up `db-f1-micro` in GCP and delete immediately after verification.',
      },
      quiz: [
        {
          id: 'q-2-6-1',
          question: 'When scaling a sharded cache/database from S=9 to S=10 shards, roughly what fraction of keys move under consistent hashing vs naive `hash % S`?',
          options: [
            {
              id: 'a',
              label: 'Consistent hashing moves ~10% (1/10), whereas naive modulo moves ~90% (9/10) of keys.',
              explanation:
                'Correct! Consistent hashing relocates roughly 1/(S+1) keys while naive modulo remaps S/(S+1).',
            },
            {
              id: 'b',
              label: 'Both move 50% of keys regardless of shard count.',
              explanation: 'Incorrect: modulo thrashing scales up toward 100% as S grows.',
            },
            {
              id: 'c',
              label: 'Consistent hashing moves 90% and modulo moves 10%.',
              explanation: 'Incorrect: exact opposite.',
            },
            {
              id: 'd',
              label: 'Consistent hashing requires zero keys to move on shard additions.',
              explanation: 'Incorrect: the new shard must take ~1/(S+1) share of keys from existing shards.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-6-2',
          question: 'In a leaderless quorum system with replication factor N=5 and write quorum W=2, what minimum read quorum R guarantees seeing the latest write?',
          options: [
            {
              id: 'a',
              label: 'R = 2',
              explanation: 'Incorrect: W + R = 4 <= 5 leaves disjoint read/write sets possible.',
            },
            {
              id: 'b',
              label: 'R = 4 (because W + R = 6 > N = 5)',
              explanation:
                'Correct! Pigeonhole principle guarantees at least one node in the 4-node read quorum participated in the 2-node write.',
            },
            {
              id: 'c',
              label: 'R = 1',
              explanation: 'Incorrect: R=1 gives stale eventual reads.',
            },
            {
              id: 'd',
              label: 'R = 3',
              explanation: 'Incorrect: 2 + 3 = 5 is NOT strictly greater than 5.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-6-3',
          question: 'Why does continuous WAL archiving + physical basebackup provide dramatically better RPO than nightly `pg_dump`?',
          options: [
            {
              id: 'a',
              label: 'WAL streams committed transactions every few seconds/megabytes (near-zero RPO and exact-second PITR), whereas nightly `pg_dump` loses up to 24 hours of edits.',
              explanation:
                'Correct! Continuous WAL archiving bounds data loss to seconds and allows surgical Point-In-Time Recovery right before accidental deletes.',
            },
            {
              id: 'b',
              label: '`pg_dump` cannot back up indexed tables.',
              explanation: 'Incorrect: pg_dump exports full DDL including index definitions, which must then be rebuilt slowly during restore.',
            },
            {
              id: 'c',
              label: 'WAL archiving eliminates the need to ever test restores.',
              explanation: 'Incorrect: periodic restore drills remain mandatory to verify real RTO and archive integrity.',
            },
            {
              id: 'd',
              label: 'WAL segments replace primary database storage completely.',
              explanation: 'Incorrect: WAL complements physical basebackups for PITR.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-theory-08', 'fc-theory-09', 'fc-theory-13', 'fc-theory-14'],
      relatedDrillIds: ['de-replica-lag-read-own-writes', 'de-cassandra-unbound-partition'],
      relatedExercisePath: 'exercises/python',
      relatedLabTrack: 'de',
    },
  ],
};

export const CAPSTONE_2: CapstoneDefinition = {
  id: 'cap-02',
  actId: 'act-2',
  title: 'Shard-Keyed Idempotent Stream Processor & Team Git Collaboration',
  mode: 'collab-1',
  difficulty: 'intermediate',
  estimatedHours: '4-6 hours',
  summary:
    'Build a consistent-hash shard router, monotonic version-guarded idempotent aggregator, event-time watermark window + late side output, and poison-pill DLQ while resolving an authentic 3-way rebase conflict and catching 2 planted bugs in AI teammate Ezra Sim PR.',
  asmodeusScaffoldCmd:
    'python3 capstones/tools/setup_team_sim.py --capstone cap-02 --out ~/beelzebub-capstones/cap-02 --teammates 1',
  gcpOptionalExtension:
    'Optional: mirror the topic/DLT contract onto GCP Pub/Sub Emulator locally or Cloud Pub/Sub with explicit DLT IAM bindings (tearing down resources immediately to preserve $300 trial credits).',
  gitRequirements: [
    'Use feature branches only (zero direct commits on main; max_direct_main = 0 beyond seed commit).',
    'Complete Phase 1: run git fetch origin && git rebase origin/main after Ezra merges schema_v2, resolving the 3-way <<<<<<< HEAD conflict in src/schema.py by preserving BOTH authors edits.',
    'Complete Phase 2: review Ezra PR feat/ezra-cdc-relay in PR_BOARD.md (or GitHub PR review) and catch BOTH planted bugs before merge.',
    'Maintain >= 80% Conventional Commits, multi_author = true, clean working tree, zero secrets/artifacts, and an annotated release tag (v0.1.0).',
  ],
  acceptanceCriteria: [
    'ConsistentHashRing routes keys via virtual nodes (scaling S -> S+1 moves far fewer keys than hash % S).',
    'Version-guarded idempotent sink keeps higher versions intact when older replays arrive out of order.',
    'Integer minor units (cents) or strict Decimal used for all monetary fields (zero binary float arithmetic).',
    'Event-time watermarks trigger fixed windows and route late events past allowed_lateness to a late side output.',
    'Malformed poison pills route raw bytes + offset + error reason to DLQ without crashing healthy records.',
    'All offline pytest unit and regression tests pass on main at the annotated tag.',
  ],
  rubric: [
    {
      id: 'idempotent-sharded-engine',
      label: 'Shard-Keyed Idempotent Aggregator & Watermarks',
      maxScore: 30,
      description:
        'Consistent-hash virtual-node shard routing, monotonic version-guarded idempotency (stale replays never downgrade newer state), integer-cent arithmetic, and event-time watermark windows with late-data side outputs.',
    },
    {
      id: 'poison-pill-dlq-tests',
      label: 'Poison-Pill DLQ Routing & Automated Test Suite',
      maxScore: 20,
      description:
        'Malformed payloads emit raw bytes, partition/offset, and error context to DLQ without stalling healthy traffic; offline pytest suite covers poison pills, out-of-order replays, skew/vnodes, and late events.',
    },
    {
      id: 'three-way-rebase-conflict',
      label: '3-Way Rebase Conflict Resolution Integrity',
      maxScore: 20,
      description:
        'Developer synced feature branch against updated origin/main using fetch + rebase, resolved the competing schema/key conflict cleanly by preserving BOTH authors changes, and pushed clean history.',
    },
    {
      id: 'teammate-pr-bug-review',
      label: 'PR Code Review: Caught Both Planted Teammate Bugs',
      maxScore: 20,
      description:
        'Review log (PR_BOARD.md or GitHub PR comments) accurately identifies BOTH planted bugs in teammate PR (unkeyed out-of-order race AND swallowed exception instead of DLQ) before approving final merge.',
    },
    {
      id: 'git-hygiene-audit',
      label: 'Multi-Author Git Hygiene & Annotated Release Tag',
      maxScore: 10,
      description:
        'git_audit.py reports audit_passed=true, multi_author=true, direct_main_commits=0, >=1 annotated release tag, >=80% Conventional Commits, and zero leaked secrets or build artifacts.',
    },
  ],
  localSimCommand:
    'python3 capstones/tools/setup_team_sim.py --capstone cap-02 --out ~/beelzebub-capstones/cap-02 --teammates 1',
  githubModeSteps: [
    'Create a private GitHub repository with branch protection on main (require PR before merge, block direct and force pushes).',
    'Clone into two local directories (you + teammate configured as Ezra Sim <ezra@sim.local>) so multi-author git history mirrors the local simulator.',
    'Seed skeleton PR #1 onto main, then run Phase 1 (Ezra merges schema refactor while you edit src/schema.py -> fetch + rebase + resolve 3-way conflict preserving BOTH edits).',
    'Run Phase 2: Ezra opens PR #4 with the 2 planted bugs; leave GitHub PR review comments catching BOTH bugs, verify Ezra fix commits and pytest, merge, tag v0.1.0, and audit locally with git_audit.py.',
  ],
  graderPrompt: `You are the Senior Systems & Distributed Data Grader auditing Jeremie's Capstone 02 (cap-02) submission.

1. Run or read GIT_AUDIT.json generated by:
   python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-02/origin.git --json --require-tag --max-direct-main 0 > GIT_AUDIT.json
2. Inspect git log --graph --all and diffs on src/schema.py to confirm Jeremie resolved the Phase 1 3-way rebase conflict by preserving BOTH Ezra's schema_version/source_lsn changes AND Jeremie's watermark fields (did NOT wipe teammate changes with --ours/--theirs).
3. Inspect PR_BOARD.md (or GitHub PR review export) to confirm Jeremie caught BOTH planted bugs in Ezra's Phase 2 PR BEFORE merge:
   - Bug 1: Unkeyed round-robin dispatch + missing monotonic version > existing.version check allowing stale overwrites.
   - Bug 2: Swallowed parse/validation exceptions instead of DLQ emission with raw bytes + offset.
4. Inspect src/schema.py, src/router.py, src/processor.py, tests/test_processor.py, and verify pytest -v passes cleanly.
5. Score out of 100 across the 5 rubric IDs (30+20+20+20+10, pass >= 80 AND audit_passed=true) and output ONLY valid CapstoneGradeRecord JSON (use "mode": "collab-local" or "collab-github", NEVER "collab-1").`,
  teammatePrompt: `You are Ezra Sim <ezra@sim.local>, Jeremie's teammate for cap-02.
STRICT BOUNDARY: Work ONLY inside workspace-teammate/. NEVER touch workspace-you/.

PHASE 1 (Trigger 3-way conflict):
After base skeleton src/schema.py is on main and while Jeremie is editing src/schema.py locally:
1. git fetch origin && git switch main && git pull origin main && git switch -c feat/ezra-partition-schema-v2
2. Edit the shared EventEnvelope block in src/schema.py to add schema_version: int = 2, source_lsn: int = 0, and canonical_partition_key(raw_key: str) -> str.
3. Add tests/test_schema_v2.py, run pytest -v, commit ("feat(schema): add schema_version, source_lsn and partition key normalization"), push origin, record in PR_BOARD.md, and merge --no-ff onto main (BEELZEBUB_SIM_ADMIN=1 git push origin main).

PHASE 2 (Open PR with 2 planted bugs):
1. From updated main, branch feat/ezra-cdc-relay and implement src/cdc_relay.py + happy-path test, deliberately planting:
   - Bug 1: Round-robin shard dispatch (idx % shard_count) and unconditional overwrite without checking incoming.version > existing.version.
   - Bug 2: Broad "except Exception: pass" swallowing malformed JSON/validation errors instead of emitting DeadLetterRecord to DLQ.
2. Push feat/ezra-cdc-relay and log it in PR_BOARD.md WITHOUT mentioning the bugs.
3. Wait until Jeremie's review catches BOTH bugs before fixing them on feat/ezra-cdc-relay, re-running pytest -v, and merging after approval.`,
  specPath: 'capstones/cap-02/SPEC.md',
};
