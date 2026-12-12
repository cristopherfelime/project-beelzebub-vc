import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_2: ActDefinition = {
  id: 'act-2',
  number: 2,
  title: 'Distributed Systems, Streaming, Spark & Database Scaling',
  subtitle:
    'PACELC, Raft consensus, Kafka/PubSub DLQs, Flink/Dataflow watermarks, Scala/Spark DataFrames, sharded DR & Git Part II',
  accent: '#a855f7',
  professions: ['de', 'gcp', 'git', 'systems'],
  summary:
    'Move from single-node pipelines to fault-tolerant distributed streaming, modern Spark DataFrame/AQE execution plans, consistent-hash sharding, read-replica consistency, continuous WAL PITR recovery, and collaborative Git PR topology, rebase conflict resolution, and code review craft.',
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
      title: 'Distributed Systems Theory -- CAP, PACELC, Raft Consensus, Clocks & Delivery Guarantees',
      subtitle:
        'Network partitions vs healthy-state latency, quorum split-brain prevention, monotonic vs Lamport clocks, and idempotent sinks',
      estimatedMinutes: 30,
      professions: ['de', 'systems', 'gcp'],
      intuition: {
        analogy:
          'Running a bank ledger across 5 branch vaults when phone lines cut: either refuse withdrawals on the 2 cut-off branches until a 3-branch majority signs off, or risk two branches paying out the same dollar.',
        plainEnglish:
          'Networks drop packets and server wall clocks drift or jump backward, so distributed systems cannot rely on single-node assumptions. Use strict majority quorums (W + R > N or Raft floor(N/2)+1) to prevent split-brain, monotonic or logical clocks instead of NTP timestamps for ordering, and at-least-once transport plus idempotent version-guarded sinks for safe retries.',
        keyTermIds: ['quorum', 'exactly-once', 'idempotency', 'outbox-pattern', 'p99-latency'],
      },
      step1AnchorVisualId: 'struct-2-1-quorum-ring',
      painFirst: {
        headline: 'Silent Split-Brain Double Billing After a 12-Second Cross-AZ Network Blip',
        scenario:
          'A naive 2-node primary-backup billing service experiences an inter-rack packet drop. Both halves assume the peer died, promote themselves as active writer, and trust NTP wall-clock timestamps to resolve conflicts--while one host NTP daemon steps backward by 400ms.',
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
            'If a 5-node Raft cluster splits 3-vs-2 during a network partition, only the 3-node majority holds >= 3 votes to elect a Term 5 leader and commit log entries. The isolated 2-node minority--even if it still holds the old Term 4 leader--cannot obtain 3 acks, so client writes stall safely instead of creating a split brain. As soon as the link heals and Term 4 sees a higher Term 5 heartbeat, it steps down immediately.',
          ],
          bullets: [
            'Always deploy odd consensus cluster sizes (3, 5, 7). A 4-node cluster requires quorum=3 and tolerates only 1 failure--strictly worse availability than 3 nodes (quorum=2, tolerates 1 failure).',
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
          kind: 'structural-diagram',
          variant: 'ring-quorum',
          id: 'struct-2-1-quorum-ring',
          title: 'Dynamo & Raft Quorum Overlap (W + R > N)',
          subtitle:
            'Compare guaranteed write/read quorum intersection against stale-read windows across N=3 replicas',
          presets: [
            {
              id: 'quorum-strong-overlap',
              label: 'Strong Overlap (N=3, W=2, R=2)',
              mode: 'quorum',
              status: 'nominal',
              statusLabel: 'W + R > N',
              ringSummary: 'Write {A,B} meets Read {B,C} on B',
              replicationFactorN: 3,
              writeQuorumW: 2,
              readQuorumR: 2,
              highlightedArcStartDeg: 0,
              highlightedArcEndDeg: 120,
              caption:
                'With N=3, W=2, R=2 (W + R = 4 > 3), every read quorum intersects at least one up-to-date replica (Node B) and resolves the newest version by term or version vector -- matching Raft majority floor(N/2)+1.',
              nodes: [
                {
                  id: 'n-a',
                  label: 'Node A (W)',
                  angleDeg: 0,
                  role: 'primary',
                  accent: 'blue',
                  detail:
                    'Received write v5 and acked W=2 before client commit; not queried by this read.',
                },
                {
                  id: 'n-b',
                  label: 'Node B (W+R)',
                  angleDeg: 120,
                  role: 'quorum',
                  accent: 'green',
                  detail:
                    'Overlap node: holds write v5 and answers the read quorum, guaranteeing fresh state.',
                },
                {
                  id: 'n-c',
                  label: 'Node C (R)',
                  angleDeg: 240,
                  role: 'replica',
                  accent: 'yellow',
                  detail:
                    'Still holds stale v4 during async lag, but Node B v5 wins read reconciliation.',
                },
              ],
            },
            {
              id: 'quorum-stale-window',
              label: 'Stale Read Window (N=3, W=1, R=2)',
              mode: 'quorum',
              status: 'critical',
              statusLabel: 'W + R <= N',
              ringSummary: 'Write {A} misses Read {B,C}',
              replicationFactorN: 3,
              writeQuorumW: 1,
              readQuorumR: 2,
              highlightedArcStartDeg: 120,
              highlightedArcEndDeg: 240,
              caption:
                'With N=3, W=1, R=2 (W + R = 3 <= 3), a fast single-node write ack on Node A can be completely missed by a 2-node read across {Node B, Node C}, serving stale balance v4 during replication lag or partition.',
              nodes: [
                {
                  id: 'n-a',
                  label: 'Node A (W)',
                  angleDeg: 0,
                  role: 'primary',
                  accent: 'orange',
                  detail:
                    'Acked write v5 alone (W=1); async replication to Nodes B and C has not landed yet.',
                },
                {
                  id: 'n-b',
                  label: 'Node B (R)',
                  angleDeg: 120,
                  role: 'replica',
                  accent: 'red',
                  detail:
                    'Serves stale v4 to the reader because W=1 did not wait for Node B durability.',
                },
                {
                  id: 'n-c',
                  label: 'Node C (R)',
                  angleDeg: 240,
                  role: 'replica',
                  accent: 'red',
                  detail:
                    'Also serves stale v4; R=2 quorum returns v4 with zero visibility into Node A v5.',
                },
              ],
            },
          ],
        },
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
            'Explore quorum sizes, network partitions, and retry jitter behavior inside the Scala, Spark & Distributed Systems Lab',
          targetTrack: 'scala-spark',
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
          'Cloud Spanner bills hourly per processing unit/node even when idle (~$0.90/hr per node). Practice locally with the free Spanner Emulator container or the 90-day Free Trial Instance (100 PUs) and tear down paid instances immediately to protect both `$10/mo GDP` (`us-central1`) and `$300 Trial` credits.',
        cloudCrosswalk: {
          aws: 'Amazon Aurora DSQL / Aurora Global DB (strong relational consensus) vs DynamoDB (PA/EL or strongly consistent single-region reads)',
          azure: 'Azure Cosmos DB (tunable consistency levels) / Azure SQL Hyperscale',
          altDataStack: 'CockroachDB, TiDB, or FoundationDB (Raft/Paxos PC/EC) vs ScyllaDB (PA/EL)',
        },
      },
      quiz: [
        {
          id: 'q-2-1-1',
          question:
            'Why does a 4-node Raft or Kafka KRaft controller cluster have worse fault-tolerance efficiency than a 3-node cluster?',
          options: [
            {
              id: 'a',
              label: 'A 4-node quorum requires all 4 nodes to acknowledge writes synchronously before committing any log entry.',
              explanation: 'Incorrect: majority quorum for N=4 is floor(4/2)+1 = 3 nodes, not all 4.',
            },
            {
              id: 'b',
              label: 'Both N=3 and N=4 tolerate only 1 failure (quorums 2 and 3), while N=4 risks 2-vs-2 split ties.',
              explanation:
                'Correct! N=4 requires 3 votes for quorum, so 2 failed nodes stall writes--matching N=3 fault tolerance at higher cost and split-tie risk.',
            },
            {
              id: 'c',
              label: 'Even-sized clusters force Raft to fall back to NTP wall-clock timestamps to break election ties.',
              explanation: 'Incorrect: Raft uses randomized election timeouts and term numbers regardless of cluster parity.',
            },
            {
              id: 'd',
              label: 'KRaft refuses to elect a leader when configured with an even controller count at broker startup.',
              explanation: 'Incorrect: even node counts start and run normally, though odd counts (3, 5, 7) are preferred operationally.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-1-2',
          question:
            'Under PACELC, what trade-off does a PC/EC system like Cloud Spanner accept even during normal healthy operation with zero network partitions?',
          options: [
            {
              id: 'a',
              label: 'It batches writes in volatile RAM and defers Paxos replication to disk until periodic background checkpoints finish.',
              explanation: 'Incorrect: Spanner flushes Paxos WAL synchronously across zones before acknowledging commits.',
            },
            {
              id: 'b',
              label: 'It allows secondary zone replicas to accept conflicting local writes and reconciles them lazily using LWW timestamps.',
              explanation: 'Incorrect: Paxos quorums strictly prevent conflicting split-brain writes.',
            },
            {
              id: 'c',
              label: 'It eliminates transaction isolation checks on cross-shard reads so analytics queries skip TrueTime commit waits.',
              explanation: 'Incorrect: strong snapshot reads consult TrueTime bounds to preserve external consistency.',
            },
            {
              id: 'd',
              label: 'Higher coordination Latency (C over L) from quorum round-trips and TrueTime commit-wait to uphold linearizability.',
              explanation:
                'Correct! Even when Else (healthy), PC/EC chooses Consistency over Latency via quorum acks and TrueTime epsilon wait.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-2-1-3',
          question:
            'Inspect this worker snippet syncing ledger balances from Kafka into PostgreSQL. Which two bugs remain if NTP steps backward or an older event replays late?',
          codeSnippet: `start = time.time()
cur.execute(
    """
    INSERT INTO ledger_balance (account_id, version, balance_cents)
    VALUES (%s, %s, %s)
    ON CONFLICT (account_id) DO NOTHING
    """,
    (acct_id, version, cents),
)
if time.time() - start > lease_seconds:
    raise TimeoutError("lease expired")`,
          options: [
            {
              id: 'a',
              label: 'time.time() prevents Postgres from using B-Tree indexes and ON CONFLICT DO NOTHING raises IntegrityError on duplicates.',
              explanation: 'Incorrect: time.time() runs in Python, and DO NOTHING suppresses IntegrityError rather than raising it.',
            },
            {
              id: 'b',
              label: 'ON CONFLICT DO NOTHING rolls back the active transaction while time.time() causes PostgreSQL MVCC deadlocks.',
              explanation: 'Incorrect: DO NOTHING commits normally and Python wall-clock calls do not create database locks.',
            },
            {
              id: 'c',
              label: 'time.time() breaks on NTP steps, and DO NOTHING drops fixes instead of WHERE EXCLUDED.version > target.version.',
              explanation:
                'Correct! Use time.monotonic() for elapsed durations and version-guarded ON CONFLICT DO UPDATE so stale replays no-op while newer corrections apply.',
            },
            {
              id: 'd',
              label: 'PostgreSQL requires float columns for balance_cents inside ON CONFLICT clauses and monotonic clocks cannot measure seconds.',
              explanation: 'Incorrect: integer cents prevent rounding drift, and time.monotonic() returns monotonic seconds as a float.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-2-1-4',
          question:
            'A 5-node Raft cluster partitions into Side A (Nodes 3, 4, 5) and Side B (Node 1 old Term 4 leader, Node 2). Side A elects Node 3 in Term 5. Why cannot a stale GET to Node 1 safely serve linearizable reads without a quorum check?',
          codeSnippet: `Cluster: N=5 (quorum=3)
Side A: [Node3(Term5, Leader), Node4, Node5] -> committed x=900
Side B: [Node1(Term4, Isolated), Node2]       -> local state x=500`,
          options: [
            {
              id: 'a',
              label: 'Isolated Node 1 still serves local x=500 until it hears Term 5, unless checked via ReadIndex or lease.',
              explanation:
                'Correct! An isolated old leader violates linearizability if it answers reads locally without verifying quorum leadership via ReadIndex or bounded hardware leases.',
            },
            {
              id: 'b',
              label: 'Node 1 automatically detects the partition in 1ms via TCP FIN packets and shuts down its listening socket immediately.',
              explanation: 'Incorrect: packet drops silence traffic without instant FINs, and leadership leases/heartbeats expire only after election timeouts.',
            },
            {
              id: 'c',
              label: 'Raft followers on Side B automatically promote Node 2 to Term 6 leader so both sides commit independent values.',
              explanation: 'Incorrect: Side B only holds 2/5 votes (< quorum 3), so neither Node 1 nor Node 2 can win an election or commit.',
            },
            {
              id: 'd',
              label: 'Linearizability permits returning x=500 after x=900 commits as long as both writes used Lamport timestamps.',
              explanation: 'Incorrect: linearizability requires every read starting after a committed write to return the new value or newer.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-1-5',
          question:
            'Which end-to-end delivery pattern achieves practical Exactly-Once ledger state across Kafka, Python workers, and PostgreSQL?',
          options: [
            {
              id: 'a',
              label: 'Set enable.auto.commit=True on the consumer, process messages in memory batches, and retry failed writes immediately in a tight loop.',
              explanation: 'Incorrect: auto-commit risks losing unpersisted batches on crash, and tight retries without jitter cause thundering herds.',
            },
            {
              id: 'b',
              label: 'Commit offsets AFTER Postgres commits, apply version-guarded upserts, and retry with jittered backoff.',
              explanation:
                'Correct! At-Least-Once transport paired with post-sink offset commits and idempotent version-guarded upserts avoids both data loss and duplicate/stale mutations.',
            },
            {
              id: 'c',
              label: 'Configure producers with retries=0 and acks=0 so duplicate messages never enter the broker partition log in the first place.',
              explanation: 'Incorrect: acks=0 with zero retries turns transient packet drops into silent permanent data loss (At-Most-Once).',
            },
            {
              id: 'd',
              label: 'Use time.time() millisecond timestamps as the primary key in Postgres and ignore duplicate key violations silently.',
              explanation: 'Incorrect: concurrent workers collide on millisecond timestamps and NTP jumps reorder events.',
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
      relatedDsaKatas: ['ConsistentHashRing', 'detect_deadlock_wait_graph'],
      roleCoreTracks: ['data-engineer', 'platform-sre'],
      relatedLabTrack: 'scala-spark',
      relatedLabTab: 'theory',
    },
    {
      id: 'ch-2-2',
      actId: 'act-2',
      number: '2.2',
      title: 'Event Streaming -- Kafka, Redpanda, GCP Pub/Sub, DLQ & Split-Listener DNS',
      subtitle:
        'Partition ordering keys, rebalance storms, poison-pill DLQs, Docker INTERNAL/EXTERNAL listeners & Pub/Sub ack deadlines',
      estimatedMinutes: 35,
      professions: ['de', 'gcp', 'systems'],
      intuition: {
        analogy:
          'A multi-lane parcel warehouse where every box for the same customer must stay on one conveyor lane, and a shattered package gets lifted onto an inspection cart instead of halting the entire belt.',
        plainEnglish:
          'Kafka and Redpanda guarantee ordering only within a single topic partition, so stateful entity updates must carry a deterministic partition key. Separate retryable infrastructure blips from non-retryable poison-pill payloads by routing corrupt records to a DLQ, configure INTERNAL vs EXTERNAL advertised listeners across Docker boundaries, and keep Pub/Sub workers inside ack deadlines.',
        keyTermIds: ['redpanda', 'dlq', 'consumer-lag', 'docker-dns', 'schema-registry', 'cdc'],
      },
      painFirst: {
        headline: 'One Corrupt JSON Payload Freezes 400k Healthy Orders Behind an Endless Consumer Rewind',
        scenario:
          'At 02:14 AM, an upstream service emits a malformed UTF-8 record to orders-events. The Python consumer hits ValidationError, crashes before committing offset 48,192, triggers a consumer-group rebalance, re-reads offset 48,192 every 5 seconds, and leaves the partition stalled until morning--while local Docker devs simultaneously fail connecting to "kafka:9092".',
        failureCost:
          'Downstream billing SLAs breach by hours, healthy orders queue behind one poison pill, and unguarded retry loops hammer CPU and broker metadata logs.',
      },
      sections: [
        {
          heading: '1. Partition Logs, Ordering Keys & Consumer Group Rebalances',
          paragraphs: [
            'Kafka and Redpanda scale by sharding topics into append-only ordered partition logs. Strict order exists ONLY inside a single partition--never across partitions.',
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
            'Failures split into two radically different classes: transient infrastructure errors (network blip, DB timeout--retryable with exponential backoff + jitter) and non-retryable data errors (malformed JSON, schema violation, invalid negative decimal--poison pills).',
            'Crashing the consumer on a poison pill without advancing the offset traps the partition in an infinite ConsumerRewind loop. Instead, catch parse/validation errors per message, serialize the original raw bytes, topic, partition, offset, headers, and exception summary to a DLQ topic, flush the DLQ producer, and commit offsets cleanly so healthy traffic flows.',
          ],
          bullets: [
            'Never convert money to binary float in ingestion schemas (`json.loads(..., parse_float=Decimal)` protects nested numeric decimals); validate integer minor units (cents) or strict Decimal.',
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
            'If a pull worker holds a batch longer than ackDeadlineSeconds (default 10s) without extending leases, Pub/Sub redelivers duplicates even while the first worker is still running. Pub/Sub also supports ordering keys per region and native Dead-Letter Topics (DLT) after maxDeliveryAttempts--provided the GCP-managed Pub/Sub service agent holds publisher IAM on the DLT and subscriber IAM on the source subscription.',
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
                'Sink executes version-guarded UPSERT before committing offset/ACK--guaranteeing no lost committed writes on crash.',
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
          title: 'Kafka Consumer Poison-Pill Crash Loop vs Consistent `confluent_kafka` DLQ + Batched Commit',
          language: 'python',
          badLabel: 'Mixed API + uncaught parse error loops forever + binary float drift',
          badCode: `for msg in consumer:
    data = json.loads(msg.value)        # Poison pill crashes worker loop!
    amount = float(data["amount"])      # Binary float drift!
    upsert_order(data["id"], amount)
    consumer.commit(msg)`,
          goodLabel: 'Consistent confluent_kafka poll(), parse_float=Decimal, DLQ flush & batched commit',
          goodCode: `import json
from decimal import Decimal, InvalidOperation
from confluent_kafka import Consumer, KafkaError, Producer

consumer = Consumer({"bootstrap.servers": "localhost:9092", "group.id": "orders-v1", "enable.auto.commit": False})
dlq = Producer({"bootstrap.servers": "localhost:9092"})
consumer.subscribe(["orders.events"])
BATCH_SIZE, pending = 100, 0

while True:
    msg = consumer.poll(1.0)
    if msg is None:
        continue
    if msg.error():
        if msg.error().code() == KafkaError._PARTITION_EOF:
            continue
        raise RuntimeError(msg.error())
    try:
        payload = json.loads((msg.value() or b"").decode("utf-8"), parse_float=Decimal)
        cents = int((Decimal(str(payload["amount"])) * 100).quantize(Decimal("1")))
        upsert_order_guarded(payload["id"], int(payload["version"]), cents)
    except (UnicodeDecodeError, json.JSONDecodeError, KeyError, InvalidOperation, ValueError) as exc:
        dlq.produce(
            "orders.dlq",
            key=msg.key(),
            value=msg.value(),
            headers=[("offset", str(msg.offset()).encode()), ("error", repr(exc).encode())],
        )
        dlq.flush(timeout=5.0)
        consumer.commit(asynchronous=False)
        pending = 0
        continue
    pending += 1
    if pending >= BATCH_SIZE:
        consumer.commit(asynchronous=False)
        pending = 0`,
          explanation:
            'Using `confluent_kafka.Consumer.poll()` + `Producer.produce()/flush()`, `json.loads(..., parse_float=Decimal)`, per-record poison-pill DLQ isolation, and batched `commit(asynchronous=False)` keeps throughput high and offsets consistent.',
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
          'Publish domain events to Cloud Pub/Sub with regional ordering keys when per-entity order matters; attach a Dead-Letter Topic (`max_delivery_attempts=5`) and grant the GCP Pub/Sub service agent `roles/pubsub.publisher` on the DLT and `roles/pubsub.subscriber` on the source subscription.',
        creditGuardrail:
          'Pub/Sub includes 10 GB/month free data volume. Under `$10/mo GDP` (`us-central1`) and `$300 Trial` budgets, keep message retention at 1 day during tests, bound batch processing inside `ack_deadline_seconds`, and attach a DLT so broken messages never loop infinitely generating egress charges.',
        cloudCrosswalk: {
          aws: 'Amazon MSK (Managed Kafka) or Amazon SNS + SQS FIFO (message_group_id ordering + Redrive DLQ)',
          azure: 'Azure Event Hubs (Kafka-compatible protocol) or Azure Service Bus (sessions + DLQ)',
          altDataStack: 'Redpanda (C++ Kafka-compatible single binary), Confluent Cloud, or NATS JetStream',
        },
      },
      quiz: [
        {
          id: 'q-2-2-1',
          question:
            'A host Python script runs on your laptop against Docker Compose Redpanda/Kafka and fails with connection refused to `broker:29092`. Which configuration fixes both host and sibling container clients?',
          codeSnippet: `KAFKA_LISTENERS: PLAINTEXT://0.0.0.0:29092
KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://broker:29092
ports: ["9092:29092"]`,
          options: [
            {
              id: 'a',
              label: 'Switch the host client to `enable.auto.commit=True` so bootstrap queries bypass MetadataResponse.',
              explanation: 'Incorrect: auto-commit affects consumer offsets only, whereas every Kafka client follows MetadataResponse advertised listeners.',
            },
            {
              id: 'b',
              label: 'Change `ports` to `["29092:29092"]` and force `PLAINTEXT://localhost:29092` for all internal containers.',
              explanation: 'Incorrect: advertising `localhost` breaks sibling Docker containers because container localhost is isolated.',
            },
            {
              id: 'c',
              label: 'Split `INTERNAL://broker:29092` for containers and `EXTERNAL://localhost:9092` for host apps.',
              explanation:
                'Correct! Separating listeners ensures internal containers reconnect to `broker:29092` while host processes reconnect to `localhost:9092`.',
            },
            {
              id: 'd',
              label: 'Enable SASL_SSL encryption on port 9092 because Kafka rejects PLAINTEXT connections from Docker host loops.',
              explanation: 'Incorrect: PLAINTEXT works locally; the error is DNS mismatch on the advertised host name.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-2-2-2',
          question: 'When should a Kafka consumer send a failing record to a Dead-Letter Queue (DLQ) and commit the offset?',
          options: [
            {
              id: 'a',
              label: 'Whenever PostgreSQL raises a brief network timeout or transient deadlock so partition latency stays low.',
              explanation: 'Incorrect: transient infrastructure timeouts must retry with backoff rather than diverting valid events to a DLQ.',
            },
            {
              id: 'b',
              label: 'On poison-pill parse/schema errors after flushing raw bytes, offset, and error metadata to DLQ.',
              explanation:
                'Correct! Corrupt records will fail on every replay; quarantining raw bytes + metadata lets healthy traffic continue.',
            },
            {
              id: 'c',
              label: 'Before flushing the DLQ producer batch so slow broker acks cannot block consumer group heartbeat timers.',
              explanation: 'Incorrect: committing before DLQ delivery flushes risks permanent silent data loss if the worker crashes.',
            },
            {
              id: 'd',
              label: 'Only when `enable.auto.commit` is enabled so Kafka tracks poison-pill offsets automatically in background.',
              explanation: 'Incorrect: manual commits after sink or DLQ flush prevent committing skipped/failed batches prematurely.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-2-3',
          question:
            'Inspect this `confluent_kafka` consumer handler. Why must `json.loads(..., parse_float=Decimal)` and batched commits be used carefully?',
          codeSnippet: `payload = json.loads((msg.value() or b"").decode("utf-8"), parse_float=Decimal)
cents = int((Decimal(str(payload["amount"])) * 100).quantize(Decimal("1")))
upsert_order_guarded(payload["id"], int(payload["version"]), cents)
pending += 1
if pending >= 100:
    consumer.commit(asynchronous=False)
    pending = 0`,
          options: [
            {
              id: 'a',
              label: '`parse_float=Decimal` rejects valid integers like `100` unless cast to IEEE-754 float first.',
              explanation: 'Incorrect: `parse_float` intercepts JSON floating-point tokens like `19.99` without touching integers.',
            },
            {
              id: 'b',
              label: 'Batched commits forbid `upsert_order_guarded` from running idempotently on worker restart.',
              explanation: 'Incorrect: if the worker restarts before committing message 99, replayed messages are absorbed safely by version-guarded upserts.',
            },
            {
              id: 'c',
              label: '`confluent_kafka.Consumer` requires `msg.commit()` per single record or broker partitions freeze after 100 reads.',
              explanation: 'Incorrect: batching synchronous commits every N records amortizes coordinator RTT while keeping replay windows small.',
            },
            {
              id: 'd',
              label: '`parse_float=Decimal` keeps money exact and batched commits trade small replay windows for throughput.',
              explanation:
                'Correct! JSON floats bypass binary rounding with `parse_float=Decimal`, and committing every 100 records avoids per-message broker RTT while idempotent sinks handle crashes.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-2-2-4',
          question: 'In GCP Pub/Sub, why can messages silently fail to forward to a configured Dead-Letter Topic after `max_delivery_attempts`?',
          options: [
            {
              id: 'a',
              label: 'Pub/Sub service agent needs `roles/pubsub.publisher` on the DLT and `roles/pubsub.subscriber` on source.',
              explanation:
                'Correct! Pub/Sub dead-letter forwarding executes under the Google-managed service agent and requires both IAM bindings explicitly.',
            },
            {
              id: 'b',
              label: 'Pub/Sub Push subscriptions do not support Dead-Letter Topics unless Cloud Run returns HTTP 204 instead of 500.',
              explanation: 'Incorrect: Push and Pull subscriptions both forward non-acked deliveries to DLTs once IAM bindings exist.',
            },
            {
              id: 'c',
              label: 'Ordering keys automatically disable Dead-Letter Topic forwarding in regional Pub/Sub endpoints.',
              explanation: 'Incorrect: ordered subscriptions work with DLTs when service-agent IAM permissions are configured.',
            },
            {
              id: 'd',
              label: 'Setting `ack_deadline_seconds=60` prevents `max_delivery_attempts` from incrementing on worker nacks.',
              explanation: 'Incorrect: nacks or expired deadlines increment delivery attempt counters normally.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-2-5',
          question:
            'A topic has 6 partitions and 10 consumer instances inside the same `group.id`. Meanwhile a CDC stream updates orders without setting a message partition key. What two defects occur?',
          options: [
            {
              id: 'a',
              label: 'All 10 consumers share each partition concurrently, and Kafka drops unkeyed records after 6 seconds.',
              explanation: 'Incorrect: Kafka assigns each partition to at most one consumer per group and never drops unkeyed records.',
            },
            {
              id: 'b',
              label: 'Consumer group lag doubles on 6 partitions because `CooperativeStickyAssignor` disables parallel fetches.',
              explanation: 'Incorrect: `CooperativeStickyAssignor` runs partitions in parallel while minimizing stop-the-world rebalance pauses.',
            },
            {
              id: 'c',
              label: 'Unkeyed records always land exclusively on partition 0, leaving 9 consumer instances completely starved.',
              explanation: 'Incorrect: unkeyed records are distributed across partitions (sticky/round-robin), scrambling per-entity order.',
            },
            {
              id: 'd',
              label: '4 consumers sit idle (capped at 6 partitions), and unkeyed mutations arrive out of order.',
              explanation:
                'Correct! Consumer parallelism caps at partition count, and entity mutations (`CREATED -> PAID`) must share a partition key to preserve order.',
            },
          ],
          correctOptionId: 'd',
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
      relatedIncidentPaths: [
        'incidents/inc-03-kafka-poison-dlq',
        'incidents/inc-10-docker-dns-split-listener',
      ],
      relatedDsaKatas: ['CircularRingBuffer', 'ConsistentHashRing'],
      roleCoreTracks: ['data-engineer', 'platform-sre'],
      relatedLabTrack: 'de',
      relatedLabTab: 'kafka',
    },
    {
      id: 'ch-2-3',
      actId: 'act-2',
      number: '2.3',
      title: 'Stream Processing -- Apache Flink, GCP Dataflow (Apache Beam), Windows & Watermarks',
      subtitle:
        'Event time vs processing time, watermark heuristics, allowed lateness, late panes vs Flink side outputs, RocksDB checkpoints & Dataflow Engine',
      estimatedMinutes: 30,
      professions: ['de', 'gcp'],
      intuition: {
        analogy:
          'Timing a marathon by when each runner crosses the finish mat (event time) instead of when results email arrives (processing time), waiting a short grace window before handing out medals, and logging stragglers on a separate late sheet.',
        plainEnglish:
          'Mobile queues and network skew deliver events out of order, so stream aggregates must group by embedded event timestamps driven by a monotonic watermark clock rather than worker wall time. Bound state memory with allowed lateness and State TTL, emit late correction panes or Flink side outputs for expired arrivals, and back large keyed state with incremental RocksDB checkpoints or Dataflow Streaming Engine.',
        keyTermIds: ['watermark', 'lsm-tree', 'exactly-once', 'idempotency', 'consumer-lag'],
      },
      step1AnchorVisualId: 'struct-2-3-watermark-lanes',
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
            'Processing time is the wall clock of the Flink/Beam worker when it reads a message; Event time is the timestamp embedded inside the record when the user or sensor actually acted. Real pipelines suffer network jitter, mobile offline queues, and Kafka partition skew--so events regularly arrive out of order.',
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
          heading: '2. Windows, Allowed Lateness & Late Panes vs Late-Data Side Outputs',
          paragraphs: [
            'Even well-tuned watermarks cannot wait hours for one disconnected phone without exploding in-memory window buffers. Streaming engines bound state with `allowed_lateness` and handle late records in two distinct regimes depending on the engine.',
            'When W reaches `window_end`, the window fires its `ON_TIME` pane. For slightly tardy records arriving **within** `allowed_lateness` (e.g., 10 minutes), Apache Beam `AfterWatermark(late=AfterProcessingTime(30))` updates the retained window state and fires `PaneInfoTiming.LATE` correction panes (which a downstream `ParDo` can inspect via `pane_info.timing` and route or upsert). Events arriving **beyond** `window_end + allowed_lateness` expire: Apache Flink explicitly captures those evicted ultra-late records via `.sideOutputLateData(lateTag)` for audit/backfill while purging main state, whereas standard Apache Beam drops expired post-lateness records unless you route raw events before windowing or increase `allowed_lateness`.',
          ],
          bullets: [
            'Tumbling/Fixed windows: non-overlapping slices (e.g., 5 min). Sliding/Hopping windows: overlapping moving aggregates (e.g., 10 min size, 1 min slide).',
            'Session windows: activity bursts closed after an inactivity gap.',
            'In Apache Beam Python, `TimestampedValue(element, timestamp)` MUST wrap the entire `(key, value)` element tuple, not just the inner value!',
          ],
          takeaway:
            'Pair bounded `allowed_lateness` with Beam `PaneInfoTiming.LATE` pane handling (for in-window tardy updates) and Flink `.sideOutputLateData()` (for expired ultra-late backfill) so state expires deterministically.',
        },
        {
          heading: '3. RocksDB Incremental Checkpoints & GCP Dataflow Streaming Engine',
          paragraphs: [
            'Stateful operators in Apache Flink maintain keyed state either on JVM heap (fast, limited by RAM/GC) or in embedded RocksDB (LSM-tree on local NVMe/SSD supporting multi-TB keyed state with incremental SSTable checkpoints via Chandy-Lamport barriers).',
            'On GCP, Cloud Dataflow runs Apache Beam pipelines using the same event-time and watermark semantics. Enabling Dataflow Streaming Engine moves shuffle state and window timers off worker VM disks into Google managed storage--letting Dataflow autoscale compute cleanly and cutting worker disk/RAM overhead.',
          ],
          bullets: [
            'Configure Flink State TTL on keyed join/dedup state so cold historical keys expire automatically.',
            'In Beam/Dataflow, inspect `pane_info.timing` (`PaneInfoTiming.ON_TIME` vs `PaneInfoTiming.LATE`) when writing correction streams to GCS/BigQuery.',
          ],
          takeaway:
            'Use RocksDB incremental checkpoints in Flink (or Dataflow Streaming Engine on GCP) plus State TTL to keep terabyte streaming state recoverable and bounded.',
        },
      ],
      visuals: [
        {
          kind: 'structural-diagram',
          variant: 'timeline-lanes',
          id: 'struct-2-3-watermark-lanes',
          title: 'Flink Event-Time Watermark & Late Data Side Output',
          subtitle:
            'Track out-of-order arrivals against W = max_ts - delta, window firing, allowed lateness, and side-output rescue',
          presets: [
            {
              id: 'watermark-bounded-ooo',
              label: 'Bounded Out-of-Orderness Watermark',
              xAxisLabel: 'Arrival Timeline -> (Window [10:00, 10:05), delta = 30s)',
              status: 'nominal',
              statusLabel: 'On-Time Fire',
              caption:
                'Even though mobile event e3 (10:02) arrives after e2 (10:04), Watermark W = max_ts - 30s holds at 10:03:30 until e4 (10:05:30) advances W to 10:05:00 and triggers an accurate ON_TIME window fire.',
              lanes: [
                { id: 'lane-in', label: 'Stream Arrivals' },
                { id: 'lane-wm', label: 'Watermark W(t)' },
                { id: 'lane-win', label: 'Window [00-05)' },
                { id: 'lane-out', label: 'Main Sink' },
              ],
              events: [
                {
                  id: 'ev-1',
                  laneIndex: 0,
                  label: 'e1: 10:01',
                  startPct: 4,
                  endPct: 22,
                  accent: 'blue',
                  detail:
                    'In-order payment event with event_ts=10:01 enters [10:00, 10:05) RocksDB window state.',
                },
                {
                  id: 'ev-2',
                  laneIndex: 0,
                  label: 'e2: 10:04',
                  startPct: 26,
                  endPct: 44,
                  accent: 'blue',
                  detail:
                    'Advances max_seen_event_ts to 10:04; watermark trails by 30s at 10:03:30.',
                },
                {
                  id: 'ev-3',
                  laneIndex: 0,
                  label: 'e3: 10:02',
                  startPct: 48,
                  endPct: 66,
                  accent: 'green',
                  detail:
                    'Out-of-order phone event (event_ts=10:02) still beats W=10:03:30 and joins the open window cleanly.',
                },
                {
                  id: 'ev-4',
                  laneIndex: 0,
                  label: 'e4: 10:05:30',
                  startPct: 70,
                  endPct: 94,
                  accent: 'purple',
                  detail:
                    'Event in the next window pushes W = 10:05:30 - 30s = 10:05:00, crossing window_end.',
                },
                {
                  id: 'wm-1',
                  laneIndex: 1,
                  label: 'W = 10:03:30',
                  startPct: 26,
                  endPct: 68,
                  accent: 'orange',
                  detail:
                    'Bounded out-of-orderness holds W below 10:05:00 while waiting for straggling network packets.',
                },
                {
                  id: 'wm-2',
                  laneIndex: 1,
                  label: 'W = 10:05:00',
                  startPct: 70,
                  endPct: 96,
                  accent: 'orange',
                  detail:
                    'Monotonic watermark reaches window_end (10:05:00) and fires the ON_TIME trigger.',
                },
                {
                  id: 'win-open',
                  laneIndex: 2,
                  label: 'Accumulate e1+e2+e3',
                  startPct: 4,
                  endPct: 70,
                  accent: 'blue',
                  detail:
                    'Window [10:00, 10:05) accumulates all three events in keyed RocksDB state before firing.',
                },
                {
                  id: 'sink-fire',
                  laneIndex: 3,
                  label: 'Emit ON_TIME',
                  startPct: 72,
                  endPct: 96,
                  accent: 'green',
                  detail:
                    'Complete 5-minute revenue aggregate emits once W crosses 10:05:00 with zero lost out-of-order rows.',
                },
              ],
              markers: [
                {
                  id: 'm-fire',
                  label: 'W >= 10:05 (Fire)',
                  atPct: 71,
                  accent: 'orange',
                },
              ],
            },
            {
              id: 'watermark-late-side-output',
              label: 'Late Event Dropped vs Side Output Rescue',
              xAxisLabel: 'Arrival Timeline -> (Window [10:00, 10:05), allowed_lateness = 10m)',
              status: 'watch',
              statusLabel: 'Side Output',
              caption:
                'Events arriving after W=10:05 but inside allowed_lateness (e5) emit a LATE correction pane; ultra-late subway events after 10:15 (e6) miss purged window state and are silently dropped unless rescued via Flink .sideOutputLateData(lateTag).',
              lanes: [
                { id: 'lane-in', label: 'Late Arrivals' },
                { id: 'lane-win', label: 'Window State' },
                { id: 'lane-main', label: 'Main / Late Pane' },
                { id: 'lane-side', label: 'Side Output Tag' },
              ],
              events: [
                {
                  id: 'ev-on',
                  laneIndex: 0,
                  label: 'e1..e3 (on time)',
                  startPct: 2,
                  endPct: 28,
                  accent: 'blue',
                  detail: 'Normal events arrive before W reaches 10:05:00.',
                },
                {
                  id: 'ev-late1',
                  laneIndex: 0,
                  label: 'e5: 10:03 (+4m)',
                  startPct: 36,
                  endPct: 62,
                  accent: 'yellow',
                  detail:
                    'Arrives 4m after window_end but inside 10m allowed_lateness; state is still retained in RocksDB.',
                },
                {
                  id: 'ev-late2',
                  laneIndex: 0,
                  label: 'e6: 10:01 (+15m)',
                  startPct: 72,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'Subway reconnect event arrives after window_end + allowed_lateness (10:15); main window state is purged.',
                },
                {
                  id: 'st-open',
                  laneIndex: 1,
                  label: 'Open',
                  startPct: 2,
                  endPct: 30,
                  accent: 'blue',
                  detail: 'Active window accumulating on-time records before W = 10:05.',
                },
                {
                  id: 'st-grace',
                  laneIndex: 1,
                  label: 'Allowed Lateness',
                  startPct: 32,
                  endPct: 66,
                  accent: 'yellow',
                  detail:
                    'Retained window state accepts e5 until W crosses 10:15:00, then purges to protect RocksDB RAM.',
                },
                {
                  id: 'st-purged',
                  laneIndex: 1,
                  label: 'State Purged',
                  startPct: 68,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'Window state evicted at 10:15; default pipeline without a side output silently drops e6.',
                },
                {
                  id: 'out-on',
                  laneIndex: 2,
                  label: 'ON_TIME',
                  startPct: 28,
                  endPct: 46,
                  accent: 'green',
                  detail: 'Initial aggregate emitted when W crosses 10:05:00.',
                },
                {
                  id: 'out-late',
                  laneIndex: 2,
                  label: 'LATE Pane',
                  startPct: 50,
                  endPct: 68,
                  accent: 'yellow',
                  detail:
                    'Incremental correction emitted for e5; downstream sink upserts by window key.',
                },
                {
                  id: 'side-rescue',
                  laneIndex: 3,
                  label: 'Side Output GCS',
                  startPct: 72,
                  endPct: 98,
                  accent: 'orange',
                  detail:
                    'Flink .sideOutputLateData(lateTag) diverts expired e6 to GCS/BigQuery backfill instead of silent drop.',
                },
              ],
              markers: [
                {
                  id: 'm-end',
                  label: 'W=10:05 Fire',
                  atPct: 31,
                  accent: 'orange',
                },
                {
                  id: 'm-purge',
                  label: 'W=10:15 Purge',
                  atPct: 67,
                  accent: 'red',
                },
              ],
            },
          ],
        },
        {
          kind: 'animated-flow',
          id: 'vis-2-3-flink-watermarks',
          title: 'Flink / Dataflow Event-Time Watermark, Window & Late-Record Pipeline',
          subtitle:
            'Trace out-of-order events, bounded watermark advancement, RocksDB checkpoints, late panes, and Flink expired side outputs',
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
                'Accumulates panes per key until W >= window_end; retains state within allowedLateness for late updates.',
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
              sublabel: 'ON_TIME + LATE Panes',
              lane: 1,
              badge: 'PRIMARY OUT',
              accent: 'green',
              detail:
                'Receives timely window outputs and Beam PaneInfoTiming.LATE correction panes within allowed_lateness via idempotent upsert.',
            },
            {
              id: 'late_side',
              label: 'Late-Data Side Output',
              sublabel: 'Flink expired > allowedLate',
              lane: 2,
              badge: 'SIDE OUTPUT',
              accent: 'red',
              detail:
                'In Flink `.sideOutputLateData(tag)`, captures ultra-late events arriving after window_end + allowedLateness without unbounded state growth.',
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
                'Assigner extracts event_ts from payload (TimestampedValue wrapping the full element in Beam) and tracks W = max_ts - lag.',
            },
            {
              title: 'Step 2: Keyed Operator Buffers & Checkpoints State',
              activeNodeIds: ['wm', 'win', 'rocksdb'],
              activeEdgeIndices: [1, 2],
              caption:
                'Events route by entity key to RocksDB / Streaming Engine state; Chandy-Lamport barriers snapshot incremental state to GCS.',
            },
            {
              title: 'Step 3: Watermark Crosses Window End -> Main Sink + Late Panes',
              activeNodeIds: ['win', 'main_sink'],
              activeEdgeIndices: [3],
              caption:
                'Once W passes window_end, ON_TIME panes fire; tardy records within allowed_lateness emit LATE correction panes.',
            },
            {
              title: 'Step 4: Expired Ultra-Late Events -> Flink Side Output',
              activeNodeIds: ['win', 'late_side'],
              activeEdgeIndices: [4],
              caption:
                'After window_end + allowedLateness, state purges cleanly; Flink `.sideOutputLateData(tag)` routes expired events to backfill storage.',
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
          title: 'Misplaced `TimestampedValue` vs Full-Element Event-Time Window + Beam Late Panes',
          language: 'python',
          badLabel: 'Processing-time fallback / wrapping only tuple value breaks event-time key',
          badCode: `# BUG: TimestampedValue placed inside tuple instead of wrapping (key, value),
# or omitted altogether so Pub/Sub arrival processing-time misbuckets offline events!
(
    p
    | "ReadPubSub" >> beam.io.ReadFromPubSub(subscription=sub)
    | "Parse" >> beam.Map(lambda raw: (
        (rec := json.loads(raw))["merchant_id"],
        TimestampedValue(rec["amount_cents"], rec["event_ts_sec"]),
    ))
    | "Window5m" >> beam.WindowInto(FixedWindows(300))
    | "Sum" >> beam.CombinePerKey(sum)
)`,
          goodLabel: 'Full-element TimestampedValue + AfterWatermark late panes within allowed_lateness',
          goodCode: `from apache_beam.transforms.window import FixedWindows, TimestampedValue
from apache_beam.transforms.trigger import AccumulationMode, AfterWatermark, AfterProcessingTime
from apache_beam.utils.windowed_value import PaneInfoTiming

def attach_event_ts(raw: bytes) -> TimestampedValue:
    rec = json.loads(raw.decode("utf-8"))
    # TimestampedValue MUST wrap the entire (key, val) element!
    return TimestampedValue((rec["merchant_id"], int(rec["amount_cents"])), rec["event_ts_sec"])

class RouteByPaneTiming(beam.DoFn):
    def process(self, kv, pane_info=beam.DoFn.PaneInfoParam):
        if pane_info.timing == PaneInfoTiming.LATE:
            yield beam.pvalue.TaggedOutput("late_panes", kv)  # Fired by AfterProcessingTime(30)
        else:
            yield kv

events = (
    p
    | "ReadPubSub" >> beam.io.ReadFromPubSub(subscription=sub)
    | "AssignEventTime" >> beam.Map(attach_event_ts)
    | "WindowWithLateness" >> beam.WindowInto(
        FixedWindows(300),
        trigger=AfterWatermark(late=AfterProcessingTime(30)),
        accumulation_mode=AccumulationMode.ACCUMULATING,
        allowed_lateness=600,
    )
    | "SumPerMerchant" >> beam.CombinePerKey(sum)
    | "SplitLatePanes" >> beam.ParDo(RouteByPaneTiming()).with_outputs("late_panes", main="on_time")
)`,
          explanation:
            'Beam requires `TimestampedValue((key, val), ts)` around the whole element. `AfterWatermark(late=AfterProcessingTime(30))` emits `PaneInfoTiming.LATE` correction panes for tardy events arriving *within* `allowed_lateness=600` (whereas Flink `.sideOutputLateData(tag)` captures expired records arriving *beyond* `allowed_lateness`).',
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
          'Enable `--experiments=enable_streaming_engine` and explicit `--max_num_workers=2` on Cloud Dataflow streaming pipelines; write late-pane PCollections and dead-letter PCollections directly to GCS or BigQuery tables.',
        creditGuardrail:
          'Streaming Dataflow bills continuously per worker vCPU + Streaming Engine data processed. Always run Beam `DirectRunner` unit tests offline first, cap `--max_num_workers=2` in cloud smoke tests (`us-central1`), and run `gcloud dataflow jobs drain` / `cancel` immediately so `$10/mo GDP` and `$300 Trial` credits stay safe.',
        cloudCrosswalk: {
          aws: 'Amazon Managed Service for Apache Flink + Amazon Kinesis Data Streams',
          azure: 'Azure Stream Analytics or Apache Flink Kubernetes Operator on AKS',
          altDataStack: 'Self-hosted Apache Flink on Kubernetes / Ververica or RisingWave SQL streaming',
        },
      },
      quiz: [
        {
          id: 'q-2-3-1',
          question: 'Why did a Flink tumbling event-time window never fire even though 99% of partitions saw events 2 hours past `window_end`?',
          options: [
            {
              id: 'a',
              label: 'One idle partition never emitted records and lacked an idleness timeout, pinning `min(partition_watermarks)` in the past.',
              explanation:
                'Correct! Operators advance event-time clocks to the minimum watermark across all input channels; `.withIdleness(...)` excludes silent partitions.',
            },
            {
              id: 'b',
              label: 'RocksDB checkpoint barriers expire watermarks from SSTable metadata whenever incremental backups exceed 10 seconds.',
              explanation: 'Incorrect: watermarks travel inline through operator channels rather than sitting inside RocksDB checkpoint files.',
            },
            {
              id: 'c',
              label: 'Event-time windows switch automatically to worker processing time unless all partitions are sorted globally in Kafka.',
              explanation: 'Incorrect: bounded-out-of-orderness watermarks handle local disorder and never silently fall back to processing time.',
            },
            {
              id: 'd',
              label: 'Tumbling windows retain state indefinitely until `allowedLateness` reaches zero across all consumer groups.',
              explanation: 'Incorrect: windows fire as soon as the operator watermark crosses `window_end`, independent of `allowedLateness`.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-3-2',
          question:
            'Inspect this Apache Beam snippet. Why does `WindowInto` fail to extract event timestamps correctly from `rec["event_ts_sec"]`?',
          codeSnippet: `p | "Parse" >> beam.Map(lambda raw: (
    (rec := json.loads(raw))["merchant_id"],
    TimestampedValue(rec["amount_cents"], rec["event_ts_sec"]),
))`,
          options: [
            {
              id: 'a',
              label: 'Apache Beam forbids `TimestampedValue` inside `beam.Map` unless `beam.ParDo` is used on Pub/Sub inputs.',
              explanation: 'Incorrect: `beam.Map` handles `TimestampedValue` normally when returned at the top level.',
            },
            {
              id: 'b',
              label: '`FixedWindows(300)` requires timestamps formatted as ISO-8601 strings rather than integer Unix epoch seconds.',
              explanation: 'Incorrect: Beam `TimestampedValue` accepts numeric Unix epoch seconds directly.',
            },
            {
              id: 'c',
              label: '`TimestampedValue` must wrap the entire `(merchant_id, amount_cents)` tuple rather than sitting inside the value slot.',
              explanation:
                'Correct! Returning `(key, TimestampedValue(val, ts))` makes the value a `TimestampedValue` object without assigning the element timestamp!',
            },
            {
              id: 'd',
              label: 'Python walrus assignment `:=` forces Dataflow Streaming Engine to fall back to processing-time windows.',
              explanation: 'Incorrect: Python syntax does not alter Beam windowing; the nested wrapper placement is the bug.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-2-3-3',
          question:
            'How does Apache Beam `AfterWatermark(late=AfterProcessingTime(30))` with `allowed_lateness=600` differ from Apache Flink `.sideOutputLateData(tag)`?',
          options: [
            {
              id: 'a',
              label: 'Beam uses RocksDB state backends locally while Flink disables `allowed_lateness` completely on keyed windows.',
              explanation: 'Incorrect: Flink uses RocksDB and supports `allowedLateness`, while Beam does not use Flink RocksDB directly.',
            },
            {
              id: 'b',
              label: 'Beam fires `PaneInfoTiming.LATE` panes for records within `allowed_lateness`; Flink side output catches expired records past it.',
              explanation:
                'Correct! Beam late triggers emit correction panes while window state stays alive inside `allowed_lateness`; Flink side outputs rescue evicted records after `allowed_lateness`.',
            },
            {
              id: 'c',
              label: 'Both discard tardy events arriving even 1 second after the watermark crosses `window_end` regardless of `allowed_lateness`.',
              explanation: 'Incorrect: keeping window state open until `window_end + allowed_lateness` is specifically designed to process late arrivals.',
            },
            {
              id: 'd',
              label: 'Flink `.sideOutputLateData(tag)` automatically replays the entire Kafka topic from offset 0 when a late event arrives.',
              explanation: 'Incorrect: side outputs simply divert late records to a separate output stream tag for downstream audit/backfill.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-3-4',
          question: 'How does GCP Dataflow Streaming Engine reduce worker resource pressure compared to legacy Dataflow streaming?',
          options: [
            {
              id: 'a',
              label: 'It eliminates Pub/Sub ack deadlines and watermarks by buffering all windows in BigQuery staging tables.',
              explanation: 'Incorrect: Beam watermarks and Pub/Sub acks remain active.',
            },
            {
              id: 'b',
              label: 'It converts distributed Java/Python pipelines into single-node Polars LazyFrames running on Cloud Run Jobs.',
              explanation: 'Incorrect: Dataflow Streaming Engine remains a distributed Apache Beam execution runtime.',
            },
            {
              id: 'c',
              label: 'It pins worker disk SSDs permanently so autoscaling never terminates stateful streaming VMs during traffic drops.',
              explanation: 'Incorrect: offloading state specifically enables clean worker autoscaling down and up without moving local disks.',
            },
            {
              id: 'd',
              label: 'It moves window state, timers, and streaming shuffle out of worker VM RAM/disks into managed Google storage.',
              explanation:
                'Correct! Offloading heavy shuffle and state onto Streaming Engine lets compute workers stay lean and autoscale fast.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-2-3-5',
          question:
            'Look at this Flink windowed dedup pipeline reading high-cardinality user session keys. Why did RocksDB disk usage and checkpoint duration grow linearly every day until timeouts hit?',
          codeSnippet: `stream
  .keyBy(Event::userId)
  .process(new DedupSessionFunction()); // ValueState<Boolean> seen, no TTL`,
          options: [
            {
              id: 'a',
              label: 'Chandy-Lamport checkpoint barriers duplicate every raw Kafka message inside RocksDB SSTables.',
              explanation: 'Incorrect: checkpoints snapshot operator state, not raw Kafka logs.',
            },
            {
              id: 'b',
              label: 'Keying by `userId` disables incremental RocksDB checkpoints unless `window_end` is hashed into the key.',
              explanation: 'Incorrect: incremental checkpoints work on arbitrary `keyBy` types.',
            },
            {
              id: 'c',
              label: 'Unbounded `ValueState` without `StateTtlConfig` retains every seen `userId` forever, bloating SSTables and checkpoints.',
              explanation:
                'Correct! High-cardinality keyed operator state must configure `StateTtlConfig` (or bounded windows) so expired keys purge cleanly.',
            },
            {
              id: 'd',
              label: 'RocksDB stores state strictly on JVM heap instead of NVMe, triggering full G1GC pauses on every `keyBy`.',
              explanation: 'Incorrect: RocksDB stores serialized state off-heap in local SSD/NVMe SSTables.',
            },
          ],
          correctOptionId: 'c',
        },
      ],
      unlocksFlashcardIds: ['fc-scala-07', 'fc-theory-03', 'fc-gcp-06'],
      relatedDrillIds: ['de-consumer-rewind-poison-pill', 'gcp-pubsub-ack-deadline'],
      relatedExercisePath: 'exercises/scala',
      relatedIncidentPaths: ['incidents/inc-03-kafka-poison-dlq'],
      relatedDsaKatas: ['merge_session_intervals', 'RunningMedian', 'reservoir_sample'],
      roleCoreTracks: ['data-engineer', 'platform-sre'],
      relatedLabTrack: 'de',
      relatedLabTab: 'airflow-flink',
    },
    {
      id: 'ch-2-4',
      actId: 'act-2',
      number: '2.4',
      title: 'Scala 2.13/3 & JVM Foundations -- ADTs, Option/Either & G1GC Tuning',
      subtitle:
        'Sealed Algebraic Data Types, pure transforms vs SparkSession side effects, closure serialization traps & JVM G1GC sizing',
      estimatedMinutes: 30,
      professions: ['de', 'systems'],
      intuition: {
        analogy:
          'Shipping only sealed, clearly labeled lunchboxes to remote workers instead of trying to stuff the entire kitchen (plus the sink and database connection) into the delivery truck.',
        plainEnglish:
          'Closed Algebraic Data Types (sealed traits or Scala 3 enums) with Option and Either force the compiler to verify every domain error branch instead of failing on nulls at 3 AM. Keep distributed transforms pure inside stateless objects so Spark lambdas never capture non-serializable outer class references, and let Tungsten off-heap binary memory spare G1GC from scanning millions of boxed heap objects.',
        keyTermIds: ['adt', 'g1gc', 'catalyst', 'oom-killer', 'hexagonal-architecture'],
      },
      painFirst: {
        headline: 'Spark Driver Throws NotSerializableException Before Stage 1 & Executors Freeze in Full GC',
        scenario:
          'A Scala Spark job compiles cleanly, passes local unit tests, then crashes immediately on cluster launch with Task not serializable pointing to a non-serializable JDBC audit client--meanwhile another executor node stalls 18 seconds in Stop-The-World G1GC evacuation failures.',
        failureCost:
          'Production ETL batches fail at launch, long GC pauses trigger Spark heartbeat timeouts and speculative task duplicates, and null/unchecked exceptions hide partial data corruption.',
      },
      sections: [
        {
          heading: '1. Algebraic Data Types (ADTs), Exhaustive Pattern Matching & Scala 3 Enums',
          paragraphs: [
            'In Scala 2.13 (`sealed trait` + `case class` / `case object`) and Scala 3 (`enum`), closing a type hierarchy inside one file unlocks compiler-checked exhaustiveness on every `match` expression.',
            'Instead of throwing runtime `IllegalArgumentException` or returning `null`, model domain outcomes explicitly as closed ADTs. When a teammate adds a new `RefundRequested` or `RateLimited` case months later, `scalac` immediately flags every switch/match site missing that branch at compile time--unless you defeated the compiler with a lazy catch-all `case _ =>`.',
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
            'When a lambda inside `dataset.map(...)` or `rdd.filter(...)` references even a simple `Int` or `String` field of an enclosing `class`, the JVM compiler compiles that reference as `this.threshold`--capturing the entire enclosing object graph! If that class also holds a `SparkSession`, logger, or JDBC client, Spark throws `java.io.NotSerializableException` before sending tasks to executors.',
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
                'Built-in DataFrame expressions execute whole-stage codegen over raw binary buffers--zero per-row GC pressure.',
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
            'Objects larger than 50% of one G1 region become Humongous Allocations in Old Gen directly--a classic hazard of caching huge broadcast arrays in Scala.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-2-4-1',
          question:
            'Inspect this Scala Spark class. Why does `filterValid` fail at Stage 1 launch with `java.io.NotSerializableException: JdbcAuditService` even though `minCents` is a `Long`?',
          codeSnippet: `class OrderPipeline(auditClient: JdbcAuditService, minCents: Long) {
  def filterValid(ds: Dataset[Order]): Dataset[Order] =
    ds.filter(o => o.amountCents >= minCents)
}`,
          options: [
            {
              id: 'a',
              label: 'Scala `Long` primitives do not extend `java.io.Serializable` unless boxed into `java.lang.Long` first.',
              explanation: 'Incorrect: primitive `Long` serializes automatically inside closures.',
            },
            {
              id: 'b',
              label: 'Spark requires Kryo registration in `SparkConf` for every `Dataset.filter` predicate returning `Boolean`.',
              explanation: 'Incorrect: standard Java/Kryo serialization handles closures without manual registration for primitives.',
            },
            {
              id: 'c',
              label: '`Dataset.filter` automatically passes the enclosing `SparkSession` into every partition task unless marked `transient`.',
              explanation: 'Incorrect: SparkSession is only captured if referenced; here `this` captures `auditClient`.',
            },
            {
              id: 'd',
              label: 'Accessing `minCents` compiles as `this.minCents`, pulling the whole `OrderPipeline` instance and `auditClient` into the closure.',
              explanation:
                'Correct! Bind `val limit = minCents` locally or move pure rules into a stateless `object` so `this` is never serialized.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-2-4-2',
          question: 'What is the operational hazard of adding `case _ => Left("unknown")` to the end of a pattern match over a `sealed trait` or Scala 3 `enum`?',
          options: [
            {
              id: 'a',
              label: 'It hides missing-branch compiler warnings whenever teammates add new ADT variants months later.',
              explanation:
                'Correct! Omitting `case _` lets `scalac` flag every exhaustive match site requiring updates at compile time.',
            },
            {
              id: 'b',
              label: 'It allocates a boxed JVM `String` per match arm and forces G1GC Humongous Allocations on executors.',
              explanation: 'Incorrect: wildcard match arms are purely a compile-time exhaustiveness suppression hazard.',
            },
            {
              id: 'c',
              label: 'Scala treats wildcard matches as runtime exceptions if `Option` returns `None`.',
              explanation: 'Incorrect: wildcard matches execute cleanly at runtime, silently masking unhandled variants.',
            },
            {
              id: 'd',
              label: 'It prevents Spark Tungsten from using off-heap binary UTF8String encoding on DataFrames.',
              explanation: 'Incorrect: Tungsten operates on DataFrame columns independently of Scala pattern matching.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-4-3',
          question: 'Which Scala error-modeling container preserves strongly typed domain failure cases (`Left(InvalidCurrency)`) cleanly in `for`-comprehensions?',
          options: [
            {
              id: 'a',
              label: '`Option[T]` returning `None` for any validation or I/O failure path',
              explanation: 'Incorrect: `Option` expresses absence only and discards structured failure reasons.',
            },
            {
              id: 'b',
              label: 'Returning `null` sentinel references paired with mutable `var lastError` fields',
              explanation: 'Incorrect: `null` and shared mutable `var`s break thread safety and reintroduce NPEs.',
            },
            {
              id: 'c',
              label: '`Either[DomainError, T]` carrying a closed ADT error on `Left` and valid output on `Right`',
              explanation:
                'Correct! `Either` models typed failure ADTs cleanly and short-circuits cleanly across `for`-comprehensions.',
            },
            {
              id: 'd',
              label: '`Try[T]` swallowing checked exceptions into generic `RuntimeException` strings',
              explanation: 'Incorrect: `Try` captures arbitrary `Throwable` exceptions rather than closed typed `DomainError` ADTs.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-2-4-4',
          question:
            'Look at this G1GC / Tungsten diagnostic scenario. Why did switching a large Scala `RDD[Order]` aggregation to Spark DataFrame SQL expressions cut executor heap RAM by ~3x and eliminate 18s GC pauses?',
          codeSnippet: `// Before: RDD[Order] holding millions of boxed Scala case classes + JVM Strings
// After:  spark.read.parquet(...).filter($"amount_cents" >= 100).groupBy("merchant_id").sum("amount_cents")`,
          options: [
            {
              id: 'a',
              label: 'DataFrame SQL turns off JVM garbage collection across driver and executor JVMs entirely.',
              explanation: 'Incorrect: GC still runs for executor infrastructure, though Tungsten skips boxing row objects.',
            },
            {
              id: 'b',
              label: 'Catalyst + Tungsten pack rows into compact off-heap binary buffers outside G1GC object graphs.',
              explanation:
                'Correct! Eliminating 12-16B object headers and boxed `String` fields slashes RAM and keeps G1GC scan sets tiny.',
            },
            {
              id: 'c',
              label: 'Tungsten pushes Scala bytecode directly onto GPU memory so executor heaps stay empty.',
              explanation: 'Incorrect: Tungsten stores off-heap binary memory in host RAM, not GPU VRAM.',
            },
            {
              id: 'd',
              label: 'RDD transformations execute single-threaded on the Driver while DataFrames parallelize on executors.',
              explanation: 'Incorrect: RDDs execute distributed across executors too; object boxing and lack of Catalyst/Tungsten cause the overhead.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-4-5',
          question: 'Why should large Scala Spark codebases keep domain validation rules in stateless `object` modules separate from `SparkSession` orchestration?',
          options: [
            {
              id: 'a',
              label: 'Scala `case class` schemas cannot be declared inside files that import `org.apache.spark.sql.SparkSession`.',
              explanation: 'Incorrect: Scala permits `case class` declarations anywhere; architectural isolation is the reason.',
            },
            {
              id: 'b',
              label: 'Stateless `object` methods run outside the JVM heap inside native Rust FFI libraries automatically.',
              explanation: 'Incorrect: `object` methods still execute as normal JVM bytecode.',
            },
            {
              id: 'c',
              label: 'Keeping `SparkSession` inside `object` singletons allows `Option.get` to never throw `NoSuchElementException`.',
              explanation: 'Incorrect: `.get` on `None` always throws regardless of module structure.',
            },
            {
              id: 'd',
              label: 'Pure `object` logic unit-tests in milliseconds without booting Spark and avoids capturing service handles in closures.',
              explanation:
                'Correct! Separating pure functions from `SparkSession` I/O speeds up tests and eliminates closure serialization surprises.',
            },
          ],
          correctOptionId: 'd',
        },
      ],
      unlocksFlashcardIds: ['fc-scala-01', 'fc-scala-02', 'fc-scala-05', 'fc-scala-06'],
      relatedDrillIds: ['scala-spark-not-serializable'],
      relatedExercisePath: 'exercises/scala',
      roleCoreTracks: ['data-engineer'],
      relatedLabTrack: 'scala-spark',
      relatedLabTab: 'scala',
    },
    {
      id: 'ch-2-5',
      actId: 'act-2',
      number: '2.5',
      title: 'Modern Apache Spark (PySpark & Scala DataFrames), AQE & GCP Dataproc',
      subtitle:
        'Catalyst plans, DataFrame/Window API, broadcast() joins, AQE skew splitting, salted dimension explosion, explain("formatted") & executor sizing',
      estimatedMinutes: 35,
      professions: ['de', 'gcp', 'systems'],
      intuition: {
        analogy:
          'Handing 199 highway toll booths ten cars each while funneling 90,000 cars into Booth 0 until the lane backs up for miles -- unless you hand every booth a pocket directory (broadcast) or split that mega-merchant across 8 salted lanes.',
        plainEnglish:
          'Modern Spark relies on the declarative DataFrame API so Catalyst can push filters down and generate Tungsten machine code, avoiding slow row-by-row Python UDFs. Eliminate network shuffles on small dimensions with broadcast(), let Spark 3+ AQE split hot-key stragglers dynamically or salt-and-explode both sides of skewed joins, and size executors at 4-5 cores with adequate memoryOverhead to avoid Exit 137.',
        keyTermIds: ['aqe', 'catalyst', 'parquet', 'apache-arrow', 'g1gc', 'oom-killer'],
      },
      step1AnchorVisualId: 'struct-2-5-spark-skew-grid',
      painFirst: {
        headline: 'Executor 199/200 Spills 38 GB & OOMs on Skewed Join While Wrong Executor Sizing Wastes Cluster Cores',
        scenario:
          'A PySpark pipeline runs a 600 GB join onto a 10 GB merchant-metadata feed without `broadcast()` or AQE skew splitting--forcing 45% of records onto Task 199/200 until JVM heap + off-heap overhead exceeds `memoryOverhead` (K8s/YARN Exit 137). Meanwhile someone assigned 16 cores per executor (thrashing HDFS/GCS I/O and G1GC) alongside row-by-row Python UDFs.',
        failureCost:
          '40 minutes of Dataproc cluster runtime burns into OOM crashes, serialized Python UDF workers stall 10x slower than Catalyst codegen, and oversized executors bleed memory.',
      },
      sections: [
        {
          heading: '1. Catalyst Optimizer, Narrow vs Wide Stages & `df.explain("formatted")`',
          paragraphs: [
            'Modern PySpark and Scala Spark jobs run over the **DataFrame / Dataset SQL API**, NOT raw RDD `reduceByKey` calls. Catalyst compiles DataFrame operations through Unresolved -> Analyzed -> Optimized Logical Plan (predicate pushdown, column pruning, constant folding) -> Physical Plan with Tungsten whole-stage codegen.',
            'Physical execution splits into Stages at every Shuffle (`Exchange` node in `df.explain("formatted")`). Narrow transforms (`filter`, `withColumn`, `coalesce` when shrinking) pipeline inside one stage without network I/O; wide transforms (`groupBy().agg()`, `repartition()`, `join()` without broadcast) hash-shuffle over TCP and spill to NVMe. Avoid Python row UDFs (`@udf`) whenever built-in SQL / `pyspark.sql.functions` (`Window.partitionBy`, `F.when`, `F.sum`) or Arrow Pandas UDFs can execute vectorially.',
          ],
          bullets: [
            'Run `df.explain("formatted")` in tests to inspect `PushedFilters`, `PartitionFilters`, `BroadcastHashJoin` vs `SortMergeJoin`, and `Exchange` boundaries.',
            'Use `coalesce(N)` to reduce file count before writing without a shuffle; use `repartition(N, col)` when evenly redistributing skewed partitions.',
          ],
          takeaway:
            'Write declarative DataFrame + `Window.partitionBy` pipelines, inspect `df.explain("formatted")`, and eliminate Python row UDFs.',
        },
        {
          heading: '2. Skew Mitigation: `broadcast()`, Spark 3+ AQE & Salted Dimension Joins',
          paragraphs: [
            'When joining a 500 GB fact table to a 20 MB dimension table, wrap the small side with `F.broadcast(dim_df)` (`BroadcastHashJoin`). Every executor keeps an immutable hash map of the small table in RAM so the large fact table stays 100% shuffle-free regardless of hot-key skew.',
            'When BOTH tables are large and one hot `merchant_id` causes Task 199/200 stragglers, enable Spark 3+ **Adaptive Query Execution (AQE)**: `spark.sql.adaptive.enabled=true` + `spark.sql.adaptive.skewJoin.enabled=true`. AQE inspects shuffle map statistics at runtime to coalesce tiny partitions and automatically split skewed partitions. If extreme skew still hits pre-AQE aggregations or complex multi-way joins, salt the fact key with `F.floor(F.rand() * K)` and replicate (`F.explode(F.sequence(F.lit(0), F.lit(K-1)))`) the matching dimension keys `K` times so the join spreads evenly across `K` reducers.',
          ],
          bullets: [
            'Note on salted joins: salting ONLY works if you ALSO explode the smaller dimension table keys `0..K-1`; salting only one side silently drops matches!',
            'Use `Window.partitionBy("account_id").orderBy("event_ts", "event_id")` for rank/dedup/running-sum transforms cleanly in DataFrame SQL.',
          ],
          takeaway:
            'Eliminate shuffles with `F.broadcast()`, split straggler joins dynamically with AQE, and replicate dimension keys with `F.explode` whenever salting a join.',
        },
        {
          heading: '3. Executor Sizing (Cores, Heap, `memoryOverhead`) & Dataproc Serverless',
          paragraphs: [
            'Sizing Spark executors poorly wrecks healthy clusters. Tiny 1-core executors waste broadcast copies per JVM; huge 16-core executors suffer severe HDFS/GCS client contention and long G1GC pauses. The sweet spot is **4-5 vCPUs (`spark.executor.cores=4` or `5`)** and **16-32 GB container RAM** per executor.',
            'Remember total container memory equals `spark.executor.memory` (JVM heap) PLUS `spark.executor.memoryOverhead` (default max(384MB, 10% heap)--bump to 15-25% for Tungsten off-heap / PySpark Arrow worker processes so Kubernetes/YARN does not OOMKill with Exit 137!). Tune `spark.sql.shuffle.partitions` (or let AQE coalesce down from 200-2000) so each shuffle partition sits near ~128-200 MB uncompressed. On GCP, submit jobs via **Dataproc Serverless** (`gcloud dataproc batches submit`) reading/writing `gs://` Parquet/Iceberg with zero idle VMs.',
          ],
          bullets: [
            'Target ~128-200 MB per shuffle partition; too few causes spill OOMs, too many creates scheduler/task-launch overhead.',
            'Never leave static Dataproc VMs idling overnight--pass `--max-idle=10m` on ephemeral clusters or use Dataproc Serverless.',
          ],
          takeaway:
            'Size executors at 4-5 cores with generous `memoryOverhead`, target ~128-200 MB partitions via AQE, and run Dataproc Serverless on GCS.',
        },
      ],
      visuals: [
        {
          kind: 'structural-diagram',
          variant: 'matrix-grid',
          id: 'struct-2-5-spark-skew-grid',
          title: 'Spark Shuffle Partition Skew vs 8-Bucket Salted Reduce Grid',
          subtitle:
            'Compare an unsalted hot-key straggler hammering Task 0 (12x skew) against an 8-bucket salted + exploded balanced reduce stage',
          presets: [
            {
              id: 'spark-skew-unsalted',
              label: 'Unsalted Hot-Key Straggler (Task 0 12x Skew)',
              rowLabels: ['Exec 0 (T0-3)', 'Exec 1 (T4-7)'],
              colLabels: ['Lane 0', 'Lane 1', 'Lane 2', 'Lane 3'],
              status: 'critical',
              statusLabel: '12x Straggler',
              caption:
                'All 880 MB of mega-merchant M-001 hashes onto Task 0 (960 MB total = 12x the 80 MB peers), forcing disk spill and Exit 137 memoryOverhead pressure while Tasks 1-7 finish in 2s and sit idle.',
              cells: [
                {
                  row: 0,
                  col: 0,
                  state: 'skew',
                  accent: 'red',
                  valueLabel: 'T0: 960MB 12x',
                  detail:
                    'Hot merchant_id=M-001 lands entirely on Task 0 (880 MB hot key + 80 MB normal), spilling to NVMe and risking Exit 137 OOM.',
                },
                {
                  row: 0,
                  col: 1,
                  state: 'active',
                  accent: 'blue',
                  valueLabel: 'T1: 80 MB',
                  detail: 'Healthy partition finishes in ~2s then blocks waiting on straggler Task 0.',
                },
                {
                  row: 0,
                  col: 2,
                  state: 'active',
                  accent: 'blue',
                  valueLabel: 'T2: 80 MB',
                  detail: 'Healthy partition finishes in ~2s; executor slot idles until stage barrier clears.',
                },
                {
                  row: 0,
                  col: 3,
                  state: 'active',
                  accent: 'blue',
                  valueLabel: 'T3: 80 MB',
                  detail: 'Healthy partition finishes in ~2s; total stage latency is still dictated by Task 0.',
                },
                {
                  row: 1,
                  col: 0,
                  state: 'active',
                  accent: 'blue',
                  valueLabel: 'T4: 80 MB',
                  detail: 'Balanced baseline partition with zero disk spill.',
                },
                {
                  row: 1,
                  col: 1,
                  state: 'active',
                  accent: 'blue',
                  valueLabel: 'T5: 80 MB',
                  detail: 'Balanced baseline partition with zero disk spill.',
                },
                {
                  row: 1,
                  col: 2,
                  state: 'active',
                  accent: 'blue',
                  valueLabel: 'T6: 80 MB',
                  detail: 'Balanced baseline partition with zero disk spill.',
                },
                {
                  row: 1,
                  col: 3,
                  state: 'active',
                  accent: 'blue',
                  valueLabel: 'T7: 80 MB',
                  detail: 'Balanced baseline partition with zero disk spill.',
                },
              ],
            },
            {
              id: 'spark-skew-salted-8',
              label: '8-Bucket Salted Balanced Reduce Grid',
              rowLabels: ['Exec 0 (B0-3)', 'Exec 1 (B4-7)'],
              colLabels: ['Bucket 0/4', 'Bucket 1/5', 'Bucket 2/6', 'Bucket 3/7'],
              status: 'nominal',
              statusLabel: 'Balanced 8x',
              caption:
                'Salting the hot fact key across 0..7 AND exploding the matching dimension rows 8x (or letting Spark 3+ AQE skewJoin split the partition) spreads the 960 MB straggler into eight 190 MB tasks inside the 128-200 MB sweet spot.',
              cells: [
                {
                  row: 0,
                  col: 0,
                  state: 'active',
                  accent: 'green',
                  valueLabel: 'B0: 190 MB',
                  detail:
                    'Salted fact key (M-001, 0) joins exploded dimension copy 0; 190 MB stays in RAM with zero spill.',
                },
                {
                  row: 0,
                  col: 1,
                  state: 'active',
                  accent: 'green',
                  valueLabel: 'B1: 190 MB',
                  detail:
                    'Salted fact key (M-001, 1) joins exploded dimension copy 1; finishes concurrently in ~4s.',
                },
                {
                  row: 0,
                  col: 2,
                  state: 'active',
                  accent: 'green',
                  valueLabel: 'B2: 190 MB',
                  detail:
                    'Salted fact key (M-001, 2) joins exploded dimension copy 2; balanced memory footprint.',
                },
                {
                  row: 0,
                  col: 3,
                  state: 'active',
                  accent: 'green',
                  valueLabel: 'B3: 190 MB',
                  detail:
                    'Salted fact key (M-001, 3) joins exploded dimension copy 3; zero straggler tail.',
                },
                {
                  row: 1,
                  col: 0,
                  state: 'active',
                  accent: 'green',
                  valueLabel: 'B4: 190 MB',
                  detail:
                    'Salted fact key (M-001, 4) joins exploded dimension copy 4; balanced across Executor 1.',
                },
                {
                  row: 1,
                  col: 1,
                  state: 'active',
                  accent: 'green',
                  valueLabel: 'B5: 190 MB',
                  detail:
                    'Salted fact key (M-001, 5) joins exploded dimension copy 5; inside 128-200 MB target.',
                },
                {
                  row: 1,
                  col: 2,
                  state: 'active',
                  accent: 'green',
                  valueLabel: 'B6: 190 MB',
                  detail:
                    'Salted fact key (M-001, 6) joins exploded dimension copy 6; zero memoryOverhead spike.',
                },
                {
                  row: 1,
                  col: 3,
                  state: 'active',
                  accent: 'green',
                  valueLabel: 'B7: 190 MB',
                  detail:
                    'Salted fact key (M-001, 7) joins exploded dimension copy 7; stage completes ~6x faster.',
                },
              ],
            },
          ],
        },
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
            'Inspect stage boundaries, broadcast joins, and AQE skew mitigation in the Scala/Spark Lab',
          targetTrack: 'scala-spark',
        },
        {
          kind: 'animated-flow',
          id: 'vis-2-5-spark-aqe-flow',
          title: 'Spark 3+ Catalyst, BroadcastHashJoin & AQE Skew-Split Execution Flow',
          subtitle:
            'Compare BroadcastHashJoin vs AQE runtime skew splitting and executor off-heap memory boundaries',
          nodes: [
            {
              id: 'df-api',
              label: 'DataFrame + Window API',
              sublabel: 'Catalyst + df.explain()',
              lane: 0,
              badge: 'LOGICAL PLAN',
              accent: 'blue',
              detail:
                'Declarative PySpark/Scala DataFrame transforms push filters and column projections down to Parquet/Iceberg before shuffle.',
            },
            {
              id: 'bcast',
              label: 'F.broadcast(dim_df)',
              sublabel: 'Zero-shuffle BroadcastHash',
              lane: 0,
              badge: 'SMALL DIM <=50MB',
              accent: 'green',
              detail:
                'Driver broadcasts small dimension hash table once per executor, skipping wide SortMergeJoin shuffles altogether.',
            },
            {
              id: 'aqe',
              label: 'AQE Skew & Coalesce',
              sublabel: 'skewJoin + coalescePartitions',
              lane: 1,
              badge: 'RUNTIME PLAN',
              accent: 'purple',
              detail:
                'Inspects Stage 1 map byte counts at runtime to split oversized straggler partitions and merge tiny partitions.',
            },
            {
              id: 'salt',
              label: 'Salted Explode Join',
              sublabel: 'Fact salt + Dim explode(0..K)',
              lane: 2,
              badge: 'EXTREME SKEW',
              accent: 'orange',
              detail:
                'Distributes extreme hot keys across K reducers by salting fact keys and replicating matching dimension keys K times.',
            },
            {
              id: 'exec',
              label: '4-5 Core Executors',
              sublabel: 'Heap + memoryOverhead',
              lane: 1,
              badge: 'NO EXIT 137',
              gcpService: 'Dataproc',
              accent: 'green',
              detail:
                'Balances 4-5 cores per executor with headroom in memoryOverhead for Tungsten off-heap + PyArrow buffers.',
            },
          ],
          edges: [
            { from: 'df-api', to: 'bcast', label: 'Small dim -> Broadcast', animated: true },
            { from: 'df-api', to: 'aqe', label: 'Large join -> AQE shuffle', animated: true },
            { from: 'aqe', to: 'salt', label: 'Extreme skew -> K-salt', dashed: true },
            { from: 'bcast', to: 'exec', label: 'Map-side local lookup', animated: true },
            { from: 'aqe', to: 'exec', label: 'Balanced 128MB tasks', animated: true },
            { from: 'salt', to: 'exec', label: 'K parallel reducers', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Catalyst Pushdown & `df.explain("formatted")` Audit',
              activeNodeIds: ['df-api', 'bcast', 'aqe'],
              activeEdgeIndices: [0, 1],
              caption:
                'Catalyst eliminates unused Parquet columns and pushes filters before any wide Exchange shuffle runs.',
            },
            {
              title: 'Step 2: Small Dimension -> Shuffle-Free `BroadcastHashJoin`',
              activeNodeIds: ['df-api', 'bcast', 'exec'],
              activeEdgeIndices: [0, 3],
              caption:
                'Wrapping small lookups in `F.broadcast()` removes the SortMergeJoin shuffle and skew vulnerability completely.',
            },
            {
              title: 'Step 3: Large Joins -> AQE Runtime Skew Split & Coalesce',
              activeNodeIds: ['df-api', 'aqe', 'exec'],
              activeEdgeIndices: [1, 4],
              caption:
                'AQE reads actual shuffle partition sizes after Stage 1 and splits straggler keys across balanced ~128-200 MB tasks.',
            },
            {
              title: 'Step 4: Extreme Hot Keys -> Salted Fact + Exploded Dimension',
              activeNodeIds: ['aqe', 'salt', 'exec'],
              activeEdgeIndices: [2, 5],
              caption:
                'For multi-way hot-key skew, salt the fact key `(id, 0..K-1)` AND explode the dimension table across `0..K-1` on 4-5 core executors.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Skewed SortMergeJoin + Row UDF vs Modern PySpark `broadcast()`, AQE, `Window` & Salted Join',
          language: 'python',
          badLabel: 'Row UDF + unbroadcasted skewed SortMergeJoin + missing AQE',
          badCode: `from pyspark.sql.functions import udf

@udf("long")
def fee_udf(amt):  # Serializes every row out of JVM into Python worker!
    return int(amt * 0.025)

# Forces massive SortMergeJoin shuffle; mega-merchant freezes task 199/200!
joined = orders_df.join(merchants_df, "merchant_id")
out = joined.withColumn("fee", fee_udf("amount_cents"))`,
          goodLabel: 'AQE + broadcast() / Salted Explode Join + Window.partitionBy + explain("formatted")',
          goodCode: `from pyspark.sql import functions as F, Window

spark.conf.set("spark.sql.adaptive.enabled", "true")
spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")

# Pattern A: Small dimension (<50 MB) -> zero-shuffle BroadcastHashJoin + native SQL Window
w = Window.partitionBy("merchant_id").orderBy(F.col("event_ts").desc(), F.col("event_id").desc())
latest_orders = (
    orders_df
    .withColumn("rn", F.row_number().over(w))
    .filter(F.col("rn") == 1)
    .join(F.broadcast(merchants_df), "merchant_id", "inner")
    .withColumn("fee_cents", (F.col("amount_cents") * F.lit(25) / F.lit(1000)).cast("long"))
)
latest_orders.explain("formatted")  # Verify BroadcastHashJoin & PushedFilters

# Pattern B: Both tables huge + extreme skew -> salt fact + explode dimension 0..K-1
K = 16
salted_orders = orders_df.withColumn("salt", F.floor(F.rand() * K).cast("int"))
exploded_dim = big_dim_df.withColumn("salt", F.explode(F.sequence(F.lit(0), F.lit(K - 1))))
salted_join = salted_orders.join(exploded_dim, ["merchant_id", "salt"], "inner").drop("salt")`,
          explanation:
            'Replacing Python `@udf` with native expressions keeps execution inside Tungsten/Catalyst; `F.broadcast()` eliminates shuffles on small dimensions, AQE splits skewed partitions automatically, and `F.explode(F.sequence(...))` keeps salted joins lossless.',
        },
        {
          title: 'Legacy RDD `groupByKey` + 16-Core Executor vs DataFrame Agg + Balanced Executor Sizing',
          language: 'scala',
          badLabel: 'RDD groupByKey() OOM + 16-core fat executor config',
          badCode: `// Anti-pattern: ships 100% raw tuples over shuffle & starves GC with 16 cores/executor
// --executor-cores 16 --executor-memory 48g
val totals = eventsRdd
  .map(e => (e.merchantId, e.amountCents))
  .groupByKey()
  .mapValues(_.sum)`,
          goodLabel: 'Catalyst DataFrame aggregation + 4-5 core executor & memoryOverhead sizing',
          goodCode: `// Submit with balanced 4-5 cores/executor + generous off-heap/PyArrow memoryOverhead:
// spark-submit --executor-cores 4 --executor-memory 12g \\
//   --conf spark.executor.memoryOverhead=3g \\
//   --conf spark.sql.adaptive.enabled=true \\
//   --conf spark.sql.adaptive.coalescePartitions.enabled=true

val totalsDf = eventsDf
  .groupBy($"merchant_id")
  .agg(sum($"amount_cents").alias("gross_cents"))
totalsDf.explain("formatted")`,
          explanation:
            'DataFrame `groupBy().agg()` performs Tungsten partial map-side aggregation automatically without boxing RDD objects, while 4-5 cores/executor with ~20-25% `memoryOverhead` avoids I/O bottlenecks, G1GC stalls, and container Exit 137.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Spark Executor Container Memory & Shuffle Partition Sizing Math',
          summary: 'Preventing YARN/K8s cgroup OOMKills (Exit 137) and over/under-partitioned shuffles.',
          formula:
            'Container_RAM = executor.memory (heap) + executor.memoryOverhead (off-heap/PyArrow/RocksDB)\nTarget Shuffle Partition Size ~= 128-200 MB uncompressed  (4-5 cores per executor)',
          deepDive: [
            'Kubernetes and YARN kill the entire executor pod (`Exit 137`) when `heap + Tungsten off-heap + Python worker RSS > memory + memoryOverhead`.',
            'Never set `spark.executor.cores` to 16+: cloud object storage throughput and G1GC pause times degrade past ~5 concurrent threads per JVM.',
            'Enable AQE `coalescePartitions.enabled=true` with `advisoryPartitionSizeInBytes=134217728` (128 MiB) so small downstream stages never write thousands of tiny Parquet files.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Dataproc Serverless', 'Dataproc Ephemeral Clusters', 'Google Cloud Storage (gs://)'],
        pattern:
          'Submit Spark jobs via `gcloud dataproc batches submit` (Serverless) or short-lived clusters reading/writing Parquet/Iceberg directly on `gs://` rather than HDFS.',
        creditGuardrail:
          'Persistent Dataproc master + worker VMs burn credits 24/7 even with zero jobs running. Always pass `--max-idle=10m` on ephemeral clusters or use Dataproc Serverless batches in `us-central1`, and test Catalyst plans locally with small Parquet samples first to guard `$10/mo GDP` and `$300 Trial` credits.',
        cloudCrosswalk: {
          aws: 'Amazon EMR Serverless / AWS Glue ETL Spark on S3 + Glue Data Catalog',
          azure: 'Azure Synapse Spark / Microsoft Fabric Spark Notebooks on ADLS Gen2',
          altDataStack: 'Databricks Photon / Spark on Kubernetes Operator + Apache Iceberg',
        },
      },
      quiz: [
        {
          id: 'q-2-5-1',
          question: 'Why does wrapping a 25 MB lookup table in `F.broadcast(dim_df)` eliminate skew stragglers on a 500 GB join?',
          options: [
            {
              id: 'a',
              label: 'It converts the large 500 GB table into a single RDD partition on the Spark Driver node.',
              explanation: 'Incorrect: broadcasting replicates the small 25 MB table, leaving the 500 GB fact partitions distributed across executors.',
            },
            {
              id: 'b',
              label: 'Executors cache a hash copy of `dim_df`, turning SortMergeJoin into shuffle-free BroadcastHashJoin.',
              explanation:
                'Correct! Because the 500 GB fact rows never shuffle over the network, hot `merchant_id` keys cannot pile onto a single reducer.',
            },
            {
              id: 'c',
              label: 'BroadcastHashJoin delegates the join computation to Python `@udf` worker subprocesses with zero JVM heap use.',
              explanation: 'Incorrect: BroadcastHashJoin runs natively inside JVM/Tungsten without Python `@udf` serialization.',
            },
            {
              id: 'd',
              label: 'It disables Catalyst column pruning so every column stays cached inside `spark.executor.memoryOverhead`.',
              explanation: 'Incorrect: Catalyst still prunes unused columns before broadcasting the small dimension table.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-5-2',
          question:
            'Inspect this PySpark salted skew join attempt. What critical correctness bug causes valid matching rows to silently vanish?',
          codeSnippet: `salted_orders = orders_df.withColumn("salt", F.floor(F.rand() * 16).cast("int"))
salted_dim    = big_dim_df.withColumn("salt", F.lit(0))
res = salted_orders.join(salted_dim, ["merchant_id", "salt"], "inner")`,
          options: [
            {
              id: 'a',
              label: '`F.floor(F.rand() * 16)` emits floating-point strings that fail integer equality joins in Catalyst.',
              explanation: 'Incorrect: `.cast("int")` produces exact `0..15` integers matching `F.lit(0)` type.',
            },
            {
              id: 'b',
              label: '`spark.sql.adaptive.enabled` forbids composite multi-column join keys like `["merchant_id", "salt"]`.',
              explanation: 'Incorrect: AQE and Spark SQL support multi-column join keys natively.',
            },
            {
              id: 'c',
              label: '`big_dim_df` only has `salt=0`, dropping buckets `1..15`; replicate via `F.explode(F.sequence(0, 15))`.',
              explanation:
                'Correct! Salting a join requires replicating the smaller side across all `K` salt buckets via `F.explode` so every salted fact bucket matches.',
            },
            {
              id: 'd',
              label: 'Inner joins automatically perform a BroadcastHashJoin whenever a column named `salt` appears in the schema.',
              explanation: 'Incorrect: column names never alter Spark physical join planning.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-2-5-3',
          question:
            'A PySpark job using Pandas Arrow UDFs runs fine on 10 MB dev data, then executors die on cluster runs with K8s/YARN `Exit 137` even though `spark.executor.memory` heap usage is under 50%. Why?',
          codeSnippet: `spark.executor.cores = 4
spark.executor.memory = 8g
spark.executor.memoryOverhead = 384m   # Too small for Tungsten + Python Arrow workers!`,
          options: [
            {
              id: 'a',
              label: '`df.explain("formatted")` only works when `spark.executor.cores` is set to 1.',
              explanation: 'Incorrect: `explain("formatted")` is driver-side plan printing independent of executor cores.',
            },
            {
              id: 'b',
              label: 'Arrow UDFs require `rdd.groupByKey()` before `Window.partitionBy` can allocate off-heap partitions.',
              explanation: 'Incorrect: `Window.partitionBy` operates natively in DataFrame SQL without `rdd.groupByKey()`.',
            },
            {
              id: 'c',
              label: 'Spark requires at least 32 cores per executor whenever AQE coalesces partitions into 128 MB targets.',
              explanation: 'Incorrect: 4-5 cores per executor is the sweet spot; 32 cores hurts G1GC and object-store I/O.',
            },
            {
              id: 'd',
              label: 'Python Arrow workers and Tungsten off-heap exceeded 384 MiB `memoryOverhead`, hitting cgroup OOM.',
              explanation:
                'Correct! Increase `spark.executor.memoryOverhead` (typically 15-25% of heap, higher for PySpark/Arrow) so off-heap + Python RSS fits inside container RAM.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-2-5-4',
          question: 'Which Spark 3+ configuration lets Catalyst inspect stage byte metrics at runtime and dynamically split straggler skew partitions during joins?',
          options: [
            {
              id: 'a',
              label: '`spark.sql.adaptive.enabled=true` paired with `spark.sql.adaptive.skewJoin.enabled=true`',
              explanation:
                'Correct! Adaptive Query Execution (AQE) uses runtime shuffle statistics to split oversized partitions and coalesce tiny ones.',
            },
            {
              id: 'b',
              label: 'Calling `.coalesce(1)` immediately before every `.join()` so Catalyst skips shuffle stages',
              explanation: 'Incorrect: `.coalesce(1)` destroys parallelism and funnels 100% of data onto 1 task.',
            },
            {
              id: 'c',
              label: 'Setting `spark.executor.cores=32` and disabling predicate pushdown across Parquet scans',
              explanation: 'Incorrect: huge cores/executor worsen GC/IO and disabling pushdown increases memory pressure.',
            },
            {
              id: 'd',
              label: 'Converting DataFrames to `rdd.groupByKey()` so Tungsten avoids off-heap binary memory allocations',
              explanation: 'Incorrect: `groupByKey()` bypasses Catalyst/AQE and shuffles unaggregated raw tuples.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-5-5',
          question:
            'Why does replacing a Python `@udf` row function with native `pyspark.sql.functions` + `Window.partitionBy(...)` dramatically speed up a 500M-row job?',
          options: [
            {
              id: 'a',
              label: 'Python `@udf` functions run single-threaded on the Spark Driver whereas `Window.partitionBy` parallelizes across workers.',
              explanation: 'Incorrect: `@udf` functions run on executor Python subprocesses, though serialization per row is very slow.',
            },
            {
              id: 'b',
              label: 'Built-in SQL functions stay inside JVM Tungsten whole-stage codegen, avoiding socket serialization into Python processes.',
              explanation:
                'Correct! Eliminating JVM <-> Python row pickling/IPC lets Catalyst vectorize and fuse operators at native speed.',
            },
            {
              id: 'c',
              label: '`Window.partitionBy` skips disk spills by storing all partitions inside GCS buckets automatically.',
              explanation: 'Incorrect: `Window.partitionBy` still shuffles and spills locally on NVMe when needed, though without Python row IPC.',
            },
            {
              id: 'd',
              label: 'Native `pyspark.sql.functions` bypasses `.explain("formatted")` optimization passes for faster startup.',
              explanation: 'Incorrect: native expressions unlock MORE Catalyst optimizations (pushdown, codegen), not fewer.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-scala-03', 'fc-scala-04', 'fc-scala-08', 'fc-scala-09', 'fc-gcp-07'],
      relatedDrillIds: ['de-spark-groupbykey-oom', 'scala-spark-not-serializable'],
      relatedExercisePath: 'exercises/sql-de',
      relatedDsaKatas: ['top_k_frequent_keys', 'k_way_merge_sorted_runs'],
      roleCoreTracks: ['data-engineer'],
      relatedLabTrack: 'scala-spark',
      relatedLabTab: 'spark',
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
      intuition: {
        analogy:
          'Seating a new guest at a round dinner table so only the neighbors beside the open chair shift over (consistent hashing), instead of making every single guest in the restaurant swap seats (modulo hashing).',
        plainEnglish:
          'Exhaust vertical scaling, PgBouncer transaction pooling, and zero-downtime Expand-Contract DDL before sharding breaks cross-row ACID transactions. When you do shard, use consistent hashing with virtual nodes so adding a shard moves ~1/(S+1) of keys instead of S/(S+1), guard post-write flows against async read-replica lag, enforce W + R > N for leaderless quorums, and verify continuous WAL PITR drills against your RPO and RTO targets.',
        keyTermIds: [
          'sharding',
          'consistent-hashing',
          'read-replica',
          'pitr',
          'pgbouncer',
          'lock-timeout',
        ],
      },
      step1AnchorVisualId: 'struct-2-6-hash-ring',
      painFirst: {
        headline: 'Modulo Resharding Floods 88% of Keys Across the Network While Replica Lag Double-Charges Users',
        scenario:
          'A team scales from 7 to 8 shards using `hash(user_id) % shard_count`, triggering an instant 87.5% data rebalance storm--and simultaneously deploys read replicas where newly submitted payments read back `PENDING` during an 850ms WAL lag window, prompting users to click Pay twice.',
        failureCost:
          'Cluster saturates network bandwidth during resharding, lagging read replicas cause user-facing double mutations, and an untested backup plan cannot recover from an accidental DELETE without hours of downtime.',
      },
      sections: [
        {
          heading: '1. Vertical Scaling vs Horizontal Sharding & Consistent Hashing With Virtual Nodes',
          paragraphs: [
            'Scale vertically (bigger CPU/NVMe/RAM, read replicas, connection pooling) as long as possible--sharding shatters cross-shard joins and distributed ACID transactions. When write throughput or working-set storage finally outgrows one primary node, shard horizontally.',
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
            'Every DR plan boils down to two SLAs: **RPO (Recovery Point Objective)** -- maximum acceptable data loss measured in time (e.g., 24h vs < 5 seconds) -- and **RTO (Recovery Time Objective)** -- maximum downtime allowed to restore service.',
            'Logical `pg_dump` runs SQL exports whose RPO equals the backup interval (often 24h) and whose RTO slows drastically as table indexes grow. Physical basebackups (`pg_basebackup` / block snapshots) paired with continuous WAL archiving to GCS/S3 deliver near-zero RPO and support **Point-In-Time Recovery (PITR)** to restore a clone 1 second before an accidental `DROP TABLE` or bad migration. On GCP Cloud SQL, Regional HA maintains a synchronous regional standby (~60s automatic failover RTO), while Cross-Region Read Replicas can be promoted manually during regional disasters.',
          ],
          bullets: [
            'An untested backup is just wishful thinking: schedule periodic PITR restore drills into isolated clone instances and time real RTO.',
            'PITR recovery time scales with `basebackup_restore_time + wal_replay_since_last_basebackup`--take frequent basebackups to bound WAL replay RTO.',
          ],
          takeaway:
            'Logical dumps give high RPO; continuous WAL archiving + basebackups deliver seconds-level RPO and surgical PITR clones--verified only through regular restore drills.',
        },
        {
          heading: '4. Zero-Downtime Migrations Under Replication (Expand-Contract) & PgBouncer Pooling',
          paragraphs: [
            'Before jumping straight to horizontal sharding, maximize a single primary with **PgBouncer `transaction` pooling** and protect replicated primaries from **blocking DDL outages**. Under PostgreSQL streaming replication, DDL locks do not stay local: an `ACCESS EXCLUSIVE` lock record replicates into WAL and can cancel active read-replica reporting queries (`canceling statement due to conflict with recovery`), while on the primary an unbounded `ALTER TABLE` waiting behind a long `SELECT` blocks EVERY incoming checkout `INSERT`/`UPDATE` in the FIFO lock queue!',
            'Run schema evolution across rolling deploys with **Expand-Contract**: `SET lock_timeout = \'2s\'` before every DDL statement; add nullable columns/tables (`Expand`), dual-write + backfill in bounded batches, build indexes via `CREATE INDEX CONCURRENTLY`, attach constraints with `ADD CONSTRAINT ... NOT VALID` followed by non-blocking `VALIDATE CONSTRAINT`, cut over reads, and drop legacy columns (`Contract`) only after old pods terminate. Place **PgBouncer (`pool_mode = transaction`)** in front of the primary and replicas to absorb connection spikes, remembering never to leak session-scoped `SET` commands, temp tables, or unconfigured named prepared statements across pooled transactions.',
          ],
          bullets: [
            'Always `SET lock_timeout = \'2s\'` + retry with exponential backoff so DDL yields cleanly instead of queueing OLTP traffic.',
            'Long analytics queries on async replicas can conflict with replayed primary DDL/VACUUM (`max_standby_streaming_delay`).',
            'Configure PgBouncer 1.21+ `max_prepared_statements > 0` (or client `prepare_threshold = None`) whenever `pool_mode = transaction` serves psycopg3/SQLAlchemy.',
          ],
          takeaway:
            'Extend primary capacity cleanly via PgBouncer `transaction` pooling and ship schema changes zero-downtime with Expand-Contract, `lock_timeout`, `CONCURRENTLY`, and `NOT VALID`.',
        },
      ],
      visuals: [
        {
          kind: 'structural-diagram',
          variant: 'ring-quorum',
          id: 'struct-2-6-hash-ring',
          title: 'Consistent Hashing Ring Rebalance (1/(S+1)) vs Modulo (S/(S+1))',
          subtitle:
            'Compare localized single-arc key transfer when adding Shard 7 on a consistent hash ring vs cluster-wide modulo reshuffle',
          presets: [
            {
              id: 'hash-ring-consistent',
              label: 'Consistent Hashing Add Shard (~1/7 Moved)',
              mode: 'hash-ring',
              status: 'nominal',
              statusLabel: '1/(S+1) Moved',
              ringSummary: '6 -> 7 shards via 128 vnodes/node',
              movedFractionLabel: '~1/7 (14.3%) keys',
              highlightedArcStartDeg: 0,
              highlightedArcEndDeg: 30,
              caption:
                'Adding S6 onto a consistent hash ring (with virtual nodes) only transfers keys in the immediate predecessor arc from S1 (and peer vnode slices) totaling ~1/(S+1) = ~14.3%, leaving ~85.7% of keys untouched.',
              nodes: [
                {
                  id: 's0',
                  label: 'S0',
                  angleDeg: 0,
                  role: 'primary',
                  accent: 'blue',
                  detail: 'Predecessor shard on the ring; keeps 100% of its existing keys.',
                },
                {
                  id: 's6',
                  label: 'S6 (NEW)',
                  angleDeg: 30,
                  role: 'added',
                  accent: 'green',
                  detail:
                    'New shard claims only the highlighted predecessor arc from S1 (and balanced vnode slices totaling ~1/7 of keys).',
                },
                {
                  id: 's1',
                  label: 'S1',
                  angleDeg: 60,
                  role: 'primary',
                  accent: 'orange',
                  detail: 'Streams only the sliced arc (0..30 deg) to S6; retains the rest of its keyspace.',
                },
                {
                  id: 's2',
                  label: 'S2',
                  angleDeg: 120,
                  role: 'primary',
                  accent: 'blue',
                  detail: 'Untouched arc on the ring; cache hit rate stays warm during scale-out.',
                },
                {
                  id: 's3',
                  label: 'S3',
                  angleDeg: 180,
                  role: 'primary',
                  accent: 'blue',
                  detail: 'Untouched arc on the ring; zero needless key migration.',
                },
                {
                  id: 's4',
                  label: 'S4',
                  angleDeg: 240,
                  role: 'primary',
                  accent: 'blue',
                  detail: 'Untouched arc on the ring; zero needless key migration.',
                },
                {
                  id: 's5',
                  label: 'S5',
                  angleDeg: 300,
                  role: 'primary',
                  accent: 'blue',
                  detail: 'Untouched arc on the ring; zero needless key migration.',
                },
              ],
            },
            {
              id: 'hash-ring-modulo',
              label: 'Modulo Hashing Rebalance (~6/7 Moved)',
              mode: 'hash-ring',
              status: 'critical',
              statusLabel: 'S/(S+1) Storm',
              ringSummary: 'hash(k) % 6 -> hash(k) % 7',
              movedFractionLabel: '~6/7 (85.7%) keys',
              highlightedArcStartDeg: 0,
              highlightedArcEndDeg: 309,
              caption:
                'Changing modulo divisor from % 6 to % 7 remaps ~S/(S+1) = 6/7 (~85.7%) of all keys across every shard simultaneously, saturating cluster network I/O and wrecking cache hit rates.',
              nodes: [
                {
                  id: 'm0',
                  label: 'S0',
                  angleDeg: 0,
                  role: 'primary',
                  accent: 'yellow',
                  detail: 'Only keys where hash(k) % 6 === hash(k) % 7 (~1/7) remain stationary.',
                },
                {
                  id: 'm6',
                  label: 'S6 (NEW)',
                  angleDeg: 30,
                  role: 'added',
                  accent: 'orange',
                  detail: 'Triggers global remapping across all 6 existing shards on divisor change.',
                },
                {
                  id: 'm1',
                  label: 'S1',
                  angleDeg: 60,
                  role: 'replica',
                  accent: 'red',
                  detail: 'Must evict and stream ~85.7% of keys to new modulo owners.',
                },
                {
                  id: 'm2',
                  label: 'S2',
                  angleDeg: 120,
                  role: 'replica',
                  accent: 'red',
                  detail: 'Cache thrashes as nearly every key hash lands on a different shard index.',
                },
                {
                  id: 'm3',
                  label: 'S3',
                  angleDeg: 180,
                  role: 'replica',
                  accent: 'red',
                  detail: 'Cross-shard network traffic spikes during simultaneous rebalance storm.',
                },
                {
                  id: 'm4',
                  label: 'S4',
                  angleDeg: 240,
                  role: 'replica',
                  accent: 'red',
                  detail: 'Write amplification and compaction pressure hit disk I/O across the shard.',
                },
                {
                  id: 'm5',
                  label: 'S5',
                  angleDeg: 300,
                  role: 'replica',
                  accent: 'red',
                  detail: 'Must migrate ~85.7% of rows simultaneously with S1-S4.',
                },
              ],
            },
          ],
        },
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
        {
          title: 'Blocking Replicated DDL + Unbounded Connections vs Expand-Contract + PgBouncer Config',
          language: 'ini',
          badLabel: 'Unbounded Direct Connections & Blocking Migration',
          badCode: `# 2,000 Cloud Run container workers open direct Postgres connections -> max_connections exhausted!
# Meanwhile deploy runs raw DDL without lock_timeout or NOT VALID:
# ALTER TABLE subscriptions ADD CONSTRAINT chk_cents CHECK (price_cents >= 0);
# -> Blocks primary OLTP queue AND triggers replica recovery conflicts!`,
          goodLabel: 'PgBouncer Transaction Mode + Expand-Contract Migration Guardrails',
          goodCode: `; /etc/pgbouncer/pgbouncer.ini (multiplex 2,000 clients onto 25 backend sockets)
[pgbouncer]
pool_mode = transaction
max_client_conn = 2000
default_pool_size = 25
reserve_pool_size = 5
max_prepared_statements = 200

-- Safe migration phase (run inside short lock_timeout retry loop):
-- SET lock_timeout = '2s';
-- CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sub_user ON subscriptions (user_id);
-- ALTER TABLE subscriptions ADD CONSTRAINT chk_cents CHECK (price_cents >= 0) NOT VALID;
-- ALTER TABLE subscriptions VALIDATE CONSTRAINT chk_cents;`,
          explanation:
            'PgBouncer `transaction` pooling prevents connection storms from exhausting Postgres memory/slots while `max_prepared_statements` avoids prepared-statement traps; `lock_timeout`, `CONCURRENTLY`, and `NOT VALID` keep primary and replica queries unblocked.',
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
        {
          title: 'WAL Lock Replication & PgBouncer Transaction vs Session Pooling Mechanics',
          summary:
            'How primary `ACCESS EXCLUSIVE` locks affect streaming standbys and why transaction pooling boosts serverless Postgres concurrency.',
          formula:
            'Max Backend RAM ~= pool_size * work_mem_mb  |  Transaction Mode Return = immediately after COMMIT/ROLLBACK',
          deepDive: [
            'Every `ACCESS EXCLUSIVE` lock taken on primary writes an `AccessExclusiveLock` WAL record that standbys replay; if a standby query blocks replay past `max_standby_streaming_delay`, Postgres cancels the standby query.',
            'In PgBouncer `session` mode, idle-in-between-queries HTTP workers hoard server backends; `transaction` mode reclaims the backend right at `COMMIT`, letting 25 Postgres processes serve 2,000 app sockets.',
            'Never mix `session`-mode migration runners through `transaction` pools when using `SET` session variables or temporary tables; point Alembic/Flyway at direct/session mode with `SET lock_timeout = \'2s\'`.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud SQL for PostgreSQL (Regional HA & Cross-Region Replicas)', 'Cloud Storage PITR Backups'],
        pattern:
          'Use Cloud SQL Regional HA for automated ~60s failover inside a region, enable Point-In-Time Recovery (WAL archiving), and add async Read Replicas for read scaling or cross-region DR promotion.',
        creditGuardrail:
          'Cloud SQL HA doubles instance vCPU/RAM billing by provisioning a warm standby, and cross-region replicas bill full duplicate compute + egress. Practice Postgres primary/replica WAL streaming and PITR drills with local Docker Compose first, or spin up `db-f1-micro` in `us-central1` and delete immediately to guard `$10/mo GDP` and `$300 Trial` credits.',
        cloudCrosswalk: {
          aws: 'Amazon RDS Multi-AZ (sync standby), RDS Read Replicas, and S3 continuous WAL/binlog PITR',
          azure: 'Azure Database for PostgreSQL Flexible Server (Zone-Redundant HA + Geo-Redundant PITR)',
          altDataStack: 'Self-hosted Patroni HA + pgBackRest/WAL-G to S3/GCS, or Citus / Vitess sharding',
        },
      },
      quiz: [
        {
          id: 'q-2-6-1',
          question:
            'Look at this modulo sharding snippet. When scaling from `S = 9` shards to `S = 10` shards, roughly what fraction of keys must move compared to consistent hashing?',
          codeSnippet: `idx = zlib.crc32(user_id.encode()) % len(shards)  # shards grew from 9 -> 10`,
          options: [
            {
              id: 'a',
              label: 'Naive modulo relocates ~90% (`9/10`) of keys across shards, whereas consistent hashing relocates only ~10% (`1/10`).',
              explanation:
                'Correct! Modulo `% S` remaps roughly `S/(S+1)` keys, while a consistent-hash ring shifts only `~1/(S+1)` keys to the new shard.',
            },
            {
              id: 'b',
              label: 'Consistent hashing also moves ~90% of keys unless virtual nodes are disabled so every shard holds one token.',
              explanation: 'Incorrect: virtual nodes improve load balance without increasing moved fraction above `~1/(S+1)`.',
            },
            {
              id: 'c',
              label: 'Both approaches relocate zero keys if `user_id` hashes via cryptographic BLAKE2b instead of CRC32.',
              explanation: 'Incorrect: the hash algorithm changes distribution uniformity, whereas `% len(shards)` causes the 90% reshuffle.',
            },
            {
              id: 'd',
              label: 'Modulo hashing relocates ~10% (`1/10`) of keys because existing buckets keep indices `0..8` unchanged.',
              explanation: 'Incorrect: changing modulus from 9 to 10 alters the remainder for 90% of integer hash inputs.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-6-2',
          question: 'In a leaderless quorum database with replication factor `N = 5` and write quorum `W = 2`, what minimum read quorum `R` guarantees seeing the latest committed write?',
          options: [
            {
              id: 'a',
              label: '`R = 2`, because matching write and read counts balance read-write latency symmetrically across zones.',
              explanation: 'Incorrect: `W + R = 2 + 2 = 4 <= 5`, allowing read and write quorums to miss each other completely.',
            },
            {
              id: 'b',
              label: '`R = 3`, because three nodes always outnumber two nodes inside a 5-replica storage ring.',
              explanation:
                'Incorrect: With N=5, W=2, R=3, W+R=5 <= N, so the write set and read set can be completely disjoint (zero guaranteed overlap).',
            },
            {
              id: 'c',
              label: '`R = 1`, provided virtual nodes place one replica locally in the caller availability zone.',
              explanation: 'Incorrect: `R = 1` risks reading stale unupdated replicas (`2 + 1 = 3 <= 5`).',
            },
            {
              id: 'd',
              label: '`R = 4`, because `W + R = 6 > N = 5` forces at least one overlapping node.',
              explanation:
                'Correct! By pigeonhole principle, `W + R > N` ensures the read set and write set share at least one up-to-date replica.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-2-6-3',
          question:
            'Inspect this payment confirmation handler. Users occasionally click Pay twice because status polls return `PENDING` right after checkout succeeds. What fixes this Read-Your-Own-Writes defect?',
          codeSnippet: `def submit_payment(order_id: str):
    primary_db.execute("UPDATE orders SET status='PAID' WHERE id=%s", (order_id,))

def get_order_status(order_id: str) -> str:
    return async_read_replica.fetch_val("SELECT status FROM orders WHERE id=%s", (order_id,))`,
          options: [
            {
              id: 'a',
              label: 'Increase `max_connections` on the async read replica and switch the query to `SELECT *` without a `WHERE` filter.',
              explanation: 'Incorrect: connection limits and wider projections do not eliminate WAL replication lag.',
            },
            {
              id: 'b',
              label: 'Pin post-write user reads to Primary (or check replica WAL replay LSN >= write LSN) and return status directly.',
              explanation:
                'Correct! Async replicas trail Primary by hundreds of milliseconds; RYOW routing or LSN checks plus idempotency keys prevent stale double-charges.',
            },
            {
              id: 'c',
              label: 'Convert all `SELECT` endpoints to nightly `pg_dump` snapshots so read replicas stay consistent within 24 hours.',
              explanation: 'Incorrect: nightly snapshots worsen staleness dramatically from milliseconds to hours.',
            },
            {
              id: 'd',
              label: 'Remove the `id` index from `async_read_replica` so Postgres falls back to reading Primary shared buffers over TCP.',
              explanation: 'Incorrect: dropping replica indexes forces slow Seq Scans on the replica without touching Primary buffers.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-6-4',
          question: 'Why does continuous WAL archiving + physical basebackups provide dramatically lower RPO and surgical recovery vs nightly `pg_dump`?',
          options: [
            {
              id: 'a',
              label: 'Physical WAL archiving replaces the need to ever test DR restore drills because checksums run inline.',
              explanation: 'Incorrect: untested archives fail silently when permissions or retention expire; regular PITR drills stay mandatory.',
            },
            {
              id: 'b',
              label: '`pg_dump` skips B-Tree primary keys and foreign keys when exporting tables larger than 10 GB.',
              explanation: 'Incorrect: `pg_dump` includes full DDL, though rebuilding massive indexes from SQL slows restore RTO severely.',
            },
            {
              id: 'c',
              label: 'Continuous WAL bounds RPO to seconds and enables Point-In-Time Recovery (`t - 1s`), whereas `pg_dump` loses up to 24h.',
              explanation:
                'Correct! Physical basebackups + continuous WAL shipping enable sub-minute RPO and restoring a clone right before a bad `DROP TABLE`.',
            },
            {
              id: 'd',
              label: 'WAL archiving turns a single-leader Postgres primary into a masterless multi-region Cassandra quorum.',
              explanation: 'Incorrect: WAL archiving ships transaction logs to durable object storage (GCS/S3) for recovery, not multi-master writes.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-2-6-5',
          question:
            'After taking weekly Sunday basebackups plus continuous WAL segments to GCS, your production database corrupts on Saturday afternoon. Why was PITR restore RTO slow (~3 hours), and how do you cut RTO?',
          options: [
            {
              id: 'a',
              label: 'Replaying 6 days of archived WAL dominates RTO; schedule more frequent basebackups (e.g., daily) to shorten the WAL tail.',
              explanation:
                'Correct! `PITR RTO ~= basebackup_restore + WAL_replay_since_last_basebackup`; daily basebackups keep the WAL replay window short.',
            },
            {
              id: 'b',
              label: 'GCS object storage throttles `basebackup` downloads unless converted into uncompressed CSV text dumps.',
              explanation: 'Incorrect: GCS sustains multi-GB/s throughput; linear single-stream WAL replay from Sunday through Saturday is the bottleneck.',
            },
            {
              id: 'c',
              label: 'PostgreSQL must execute `pg_dump` inside every restored clone before allowing `VACUUM` or read replicas to attach.',
              explanation: 'Incorrect: physical PITR clones start directly with existing data files and indexes intact.',
            },
            {
              id: 'd',
              label: 'Consistent hashing virtual nodes prevent WAL segments from replaying onto regional HA standbys automatically.',
              explanation: 'Incorrect: consistent hashing governs application sharding, unrelated to PostgreSQL WAL PITR replay.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: [
        'fc-de-26',
        'fc-de-27',
        'fc-theory-08',
        'fc-theory-09',
        'fc-theory-13',
        'fc-theory-14',
        'fc-theory-21',
      ],
      relatedDrillIds: [
        'de-replica-lag-read-own-writes',
        'de-cassandra-unbound-partition',
        'de-pg-migration-access-exclusive-lock',
      ],
      relatedExercisePath: 'exercises/python',
      relatedIncidentPaths: ['incidents/inc-09-db-deadlock-migration-lock'],
      relatedDsaKatas: ['ConsistentHashRing', 'detect_deadlock_wait_graph', 'SimpleBloomFilter'],
      roleCoreTracks: ['data-engineer', 'platform-sre'],
      relatedLabTrack: 'de',
      relatedLabTab: 'crucible',
    },
    {
      id: 'ch-2-7',
      actId: 'act-2',
      number: '2.7',
      title: 'Git Part II (Team Collaboration) -- PR Topology, Rebase Conflicts & Code Review Craft',
      subtitle:
        'fetch + rebase, 3-way conflict polarity (--ours vs --theirs flip), stacked small PRs, atomic commits, git rerere & concurrency/data-loss review',
      estimatedMinutes: 35,
      professions: ['git', 'foundations', 'de'],
      intuition: {
        analogy:
          'Replaying your handwritten margin notes onto the newly revised manuscript one page at a time -- while remembering the revised manuscript is now "ours" and your replayed note is "theirs", so clicking blind overwrite erases someone else\'s work.',
        plainEnglish:
          'Collaborative Git centers on keeping diffs small, linear, and reviewable: fetch before rebasing, use zdiff3 and git rerere to synthesize both sides of a rebase conflict without falling for the --ours/--theirs polarity flip, and stack small atomic PRs with --update-refs or --onto. Let linters police style so human code review focuses on concurrency races, idempotency holes, and silent data loss.',
        keyTermIds: [
          'git-rebase',
          'merge-vs-rebase',
          'stacked-branches',
          'reflog',
          'conventional-commits',
          'git-revert',
        ],
      },
      painFirst: {
        headline: 'A Blind Rebase `--ours` Wipes Out Your Watermark Feature Edits While a 1,400-Line PR Hides Two Data-Loss Bugs',
        scenario:
          'While you implement watermark metrics on `feat/watermarks`, a teammate merges `schema_version` + partition key normalization onto `main`. Running `git pull --rebase`, you hit a conflict in `src/schema.py`, panic thinking `--ours` means your branch, and run `git checkout --ours src/schema.py`--silently wiping your own watermark edits because rebase flips `--ours` to `origin/main` (while blind `--theirs` would have wiped your teammate\'s guard)! Next day, exhausted by a 1,400-line PR, you skim past an unkeyed CDC dispatch bug and swallowed exception.',
        failureCost:
          'Rebased PRs silently drop your feature edits (or teammate schema safeguards if `--theirs` is run blindly), giant PRs stall reviews for days while missing race/data-loss defects, and repeated conflicts make syncing branches painful.',
      },
      sections: [
        {
          heading: '1. `git fetch` + `git rebase`, 3-Way Polarity Flip & `git rerere`',
          paragraphs: [
            'On collaborative teams, `main` moves forward continuously while your branch is open. Always run `git fetch origin` first so `origin/main` updates locally without mutating your branch, inspect incoming teammate changes (`git log --oneline HEAD..origin/main`), and replay your commits with `git rebase origin/main`.',
            'Crucial mental model: **during `git rebase`, `--ours` and `--theirs` FLIP relative to `git merge`!** Because `git rebase origin/main` checks out `origin/main` first (`HEAD`) and replays your feature commits on top, `<<<<<<< HEAD` (`--ours`) is `origin/main` (teammate code), and `>>>>>>>` (`--theirs`) is YOUR replayed commit! Running `--ours` or `--theirs` blindly deletes one engineer work. Enable `git config --global merge.conflictStyle zdiff3` (shows the common ancestor `|||||||` block too!) and `git config --global rerere.enabled true` (Reuse Recorded Resolution remembers how you resolved a recurring hunk across multi-commit rebases). Always test after resolving, `git add`, `git rebase --continue`, and update your personal PR branch with `git push --force-with-lease`.',
          ],
          bullets: [
            'Enable `git config --global merge.conflictStyle zdiff3` so conflicts show `ours`, `common base`, AND `theirs` for trivial accurate synthesis.',
            'NEVER rebase commits already merged onto shared `main` or branches where teammates have branched off unless coordinated.',
          ],
          takeaway:
            'During `git rebase`, `HEAD`/`--ours` is upstream `main` and `--theirs` is your commit; synthesize BOTH changes, test, and push with `--force-with-lease`.',
        },
        {
          heading: '2. PR Topology: Atomic Commits & Stacking Small PRs (`--update-refs` / `--onto`)',
          paragraphs: [
            'Review quality collapses exponentially past ~300 lines of diff ("10-line PR -> 10 comments; 1,000-line PR -> LGTM"). Split large features into focused **atomic commits** and **stacked small PRs**: PR #1 lands pure domain schema/port contracts (~120 lines), while PR #2 (`feat/cdc-worker`) branches off PR #1 cleanly.',
            'When PR #1 receives review feedback and rebases/updates on `main`, modern Git `git rebase --update-refs origin/main` automatically advances all dependent intermediate branch pointers in your stack! Or if PR #1 squash-merged on GitHub leaving stale old commits in PR #2, transplant PR #2 cleanly onto updated `main` using `git rebase --onto origin/main <old-pr1-tip> feat/cdc-worker` so zero duplicate/conflicting PR #1 commits remain.',
          ],
          bullets: [
            'Use `git rebase --update-refs` (Git 2.38+) to keep multi-branch PR stacks aligned automatically.',
            'Keep refactoring/formatting commits separate from behavioral logic diffs so reviewers inspect correctness cleanly.',
          ],
          takeaway:
            'Keep PRs small and single-purpose; manage stacked feature branches cleanly with `--update-refs` or `git rebase --onto`.',
        },
        {
          heading: '3. Code Review Craft: Hunting Concurrency, Idempotency & Data-Loss Bugs',
          paragraphs: [
            'Style nitpicks belong in linters (`ruff`, `gofmt`, `clippy`, `tsc`), NOT human code review comments. Spend human reviewer cycles checking invariants automated tools miss: concurrency races, partial-failure data loss, schema drift, security boundaries, and rollback safety.',
            'Review every pipeline/service PR against a crisp 5-point defect checklist: (1) **Ordering & Keys** (are stateful Kafka/CDC mutations keyed, or round-robin racing?); (2) **Idempotency & Replay** (does `DO NOTHING` drop corrections, or does a missing `version > target.version` guard overwrite newer state?); (3) **Poison-Pill & Error Handling** (are exceptions swallowed `except Exception: pass` or failing whole batches instead of quarantining to DLQ?); (4) **Timeouts, Bounds & Resource Leaks** (infinite HTTP timeouts, `MutexGuard` across `.await`, missing `<-ctx.Done()`); and (5) **Test Fidelity** (do tests verify failure/cancel/replay paths or only mocked happy dicts?).',
          ],
          bullets: [
            'Write concrete, actionable review comments citing exact failure modes and minimal test reproducers rather than vague "looks weird".',
            'Never approve a PR with known swallowed errors or missing concurrency/idempotency guards.',
          ],
          takeaway:
            'Delegate formatting to linters; dedicate code review to catching concurrency races, silent error swallowing, idempotency holes, and missing failure tests.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-2-7-git-rebase-flow',
          title: 'Team Git Workflow: Fetch, zdiff3 Rebase Resolution, Stacked PRs & Defect Review',
          subtitle:
            'Follow how a feature branch integrates updated origin/main via zdiff3/rerere, keeps PR stacks clean, and catches data-loss bugs in review',
          nodes: [
            {
              id: 'orig_main',
              label: 'origin/main Advanced',
              sublabel: 'Teammate merged PR #2',
              lane: 0,
              badge: 'UPSTREAM (--ours)',
              accent: 'blue',
              detail:
                'During rebase, `origin/main` sits at `HEAD` (`--ours`), carrying your teammate schema_version and partition-key updates.',
            },
            {
              id: 'feat_local',
              label: 'Local feat/ Stack',
              sublabel: 'Commits F1, F2 (--theirs)',
              lane: 2,
              badge: 'YOUR WORK',
              accent: 'purple',
              detail:
                'Your stacked feature commits carry watermark/metrics logic and replay on top of `origin/main`.',
            },
            {
              id: 'fetch',
              label: 'git fetch + rebase',
              sublabel: 'zdiff3 + rerere + --update-refs',
              lane: 1,
              badge: 'REPLAY STACK',
              accent: 'orange',
              detail:
                'Fetches remote tips safely, preserves stacked branch refs with `--update-refs`, and opens `zdiff3` 3-way context on conflicts.',
            },
            {
              id: 'conflict',
              label: '3-Way zdiff3 Synthesis',
              sublabel: 'Keep BOTH intents + test',
              lane: 1,
              badge: 'NO BLIND FLAGS',
              accent: 'red',
              detail:
                'Compare `ours` (`origin/main`), `base` (`|||||||`), and `theirs` (your commit); combine BOTH edits and run `pytest` before `--continue`.',
            },
            {
              id: 'pr_ready',
              label: 'Small PR Pushed',
              sublabel: 'push --force-with-lease',
              lane: 0,
              badge: 'SAFE UPDATE',
              accent: 'green',
              detail:
                'Updates personal PR branch safely only if remote ref matches local `origin/<branch>` tracking pointer.',
            },
            {
              id: 'review',
              label: 'Concurrency/Loss Review',
              sublabel: 'Keys, DLQ, Replay, Timeouts',
              lane: 2,
              badge: 'REVIEW GATE',
              accent: 'green',
              detail:
                'Reviewer hunts unkeyed out-of-order races, swallowed exceptions, and missing failure tests before approving `--no-ff` merge.',
            },
          ],
          edges: [
            { from: 'orig_main', to: 'fetch', label: 'Fetch remote tip', animated: true },
            { from: 'feat_local', to: 'fetch', label: 'Replay stack', animated: true },
            { from: 'fetch', to: 'conflict', label: 'Overlapping hunks', animated: true },
            { from: 'conflict', to: 'pr_ready', label: 'Synthesize + test', animated: true },
            { from: 'pr_ready', to: 'review', label: 'Open focused PR', animated: true },
            { from: 'review', to: 'orig_main', label: 'Verified merge', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Fetch origin/main & Inspect Upstream Commits',
              activeNodeIds: ['orig_main', 'feat_local', 'fetch'],
              activeEdgeIndices: [0, 1],
              caption:
                'Run `git fetch origin` and check `git log HEAD..origin/main` before rebasing your feature stack.',
            },
            {
              title: 'Step 2: Rebase Pauses With Polarity Flipped (`HEAD` = `origin/main`)',
              activeNodeIds: ['fetch', 'conflict'],
              activeEdgeIndices: [2],
              caption:
                'Remember: `--ours` is `origin/main` and `--theirs` is your commit. Inspect `zdiff3` base (`|||||||`) to preserve BOTH engineers changes.',
            },
            {
              title: 'Step 3: Synthesize, Test, `git rerere` & Push `--force-with-lease`',
              activeNodeIds: ['conflict', 'pr_ready'],
              activeEdgeIndices: [3],
              caption:
                'Verify tests pass locally before `git rebase --continue`, then safely update your PR branch with `--force-with-lease`.',
            },
            {
              title: 'Step 4: Targeted Code Review Catches Concurrency & Data-Loss Bugs',
              activeNodeIds: ['pr_ready', 'review', 'orig_main'],
              activeEdgeIndices: [4, 5],
              caption:
                'Focused small PRs make unkeyed races, missing version guards, and swallowed exceptions obvious before landing on `main`.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Blind Rebase `--ours` Wipeout vs `zdiff3` Synthesis, `rerere` & `--force-with-lease`',
          language: 'bash',
          badLabel: 'Blind pull + --ours silently wipes your branch edits + unsafe --force',
          badCode: `git pull --rebase origin main
# Conflict in src/schema.py! Developer panics thinking "--ours" means "my branch":
git checkout --ours src/schema.py   # Selects origin/main (HEAD) -> silently wipes YOUR watermark edits!
# (Running --theirs blindly instead would silently delete your teammate's schema_version guard!)
git add src/schema.py && git rebase --continue
git push --force origin feat/watermarks  # Clobbers un-fetched remote commits!`,
          goodLabel: 'Fetch + zdiff3 + rerere + test-verified merge + --force-with-lease',
          goodCode: `git config --global merge.conflictStyle zdiff3
git config --global rerere.enabled true

git fetch origin
git log --oneline HEAD..origin/main
git rebase origin/main
# Edit src/schema.py keeping BOTH teammate schema_version AND your watermark fields!
uv run pytest -v && git add src/schema.py && git rebase --continue
git push --force-with-lease origin feat/watermarks`,
          explanation:
            '`zdiff3` displays the common ancestor so combining both edits is straightforward, `rerere` caches conflict resolutions across commits, tests confirm both features coexist, and `--force-with-lease` guards remote tracking tips.',
        },
        {
          title: 'Giant 1,400-Line PR + Rubber Stamp vs Stacked `--update-refs` PRs & Bug Hunt',
          language: 'bash',
          badLabel: 'Single sprawling PR hides unkeyed race & swallowed exception',
          badCode: `# 38 files changed, +1,420 -310 lines in one PR -> reviewer writes "LGTM!"
# Missed inside src/cdc_relay.py:
#   1) idx % shard_count (unkeyed race) + unconditional overwrite (no version > existing)
#   2) except Exception: pass (silently drops malformed events instead of DLQ!)`,
          goodLabel: 'Small stacked PRs (--update-refs / --onto) + targeted defect checklist',
          goodCode: `# Stack PR #1 (contracts) -> PR #2 (relay) cleanly; keep both synced when PR #1 updates:
git switch feat/relay-worker
git rebase --update-refs origin/main

# Or after PR #1 squash-merges onto origin/main, transplant ONLY PR #2 commits cleanly:
git rebase --onto origin/main old-pr1-tip feat/relay-worker

# Code review checklist verifies:
# [x] Keyed ordering + monotonic version > existing guard
# [x] Poison pills routed to DLQ with raw bytes + offset (never swallowed)
# [x] Bounded timeouts, <-ctx.Done(), and failure-mode tests`,
          explanation:
            'Splitting work into small stacked PRs maintained via `--update-refs` or `--onto` lets reviewers scrutinize every concurrency, idempotency, and error-quarantine path.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Git 3-Way Rebase Polarity (`--ours` vs `--theirs`) & `zdiff3` Base Markers',
          summary: 'Why developers accidentally erase their own or teammate edits during `git rebase`.',
          formula:
            'git merge feat  -> HEAD = current branch (--ours), incoming = feat (--theirs)\ngit rebase main -> HEAD = upstream main (--ours!), replayed commit = your feat (--theirs!)',
          deepDive: [
            'During `git rebase origin/main`, Git checks out `origin/main` first and replays your commits one by one, reversing `--ours` (now upstream `main`) and `--theirs` (now your commit).',
            '`zdiff3` shows three sections: `<<<<<<< HEAD` (`origin/main`), `||||||| merged common ancestors` (shared starting point), and `>>>>>>>` (your commit)--making intent crystal clear.',
            '`git rerere` hashes conflict signatures in `.git/rr-cache/` so multi-commit rebases never force you to resolve the same conflict twice.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-2-7-1',
          question:
            'While running `git rebase origin/main` on your branch `feat/watermarks`, a conflict pauses in `src/schema.py`. What does `git checkout --ours src/schema.py` actually select?',
          codeSnippet: `$ git switch feat/watermarks
$ git rebase origin/main
CONFLICT (content): Merge conflict in src/schema.py`,
          options: [
            {
              id: 'a',
              label: 'Your replayed `feat/watermarks` commit version, keeping your edits and dropping `origin/main`.',
              explanation: 'Incorrect: during `rebase`, `HEAD` points to `origin/main`, so `--ours` refers to `origin/main` and discards your commit!',
            },
            {
              id: 'b',
              label: 'An automatic union merge preserving both `origin/main` and `feat/watermarks` edits cleanly.',
              explanation: 'Incorrect: `--ours` takes one side exclusively and discards the other.',
            },
            {
              id: 'c',
              label: '`origin/main` (`HEAD` during rebase), silently wiping out your commit\'s changes on that file.',
              explanation:
                'Correct! Rebase checks out `origin/main` as `HEAD` (`--ours`) and replays your commit (`--theirs`). Always inspect and combine BOTH intents.',
            },
            {
              id: 'd',
              label: 'The common ancestor `|||||||` block shown by `merge.conflictStyle zdiff3` before both branches diverged.',
              explanation: 'Incorrect: `--ours` picks `HEAD` (`origin/main`), not the common base ancestor.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-2-7-2',
          question: 'How do `merge.conflictStyle = zdiff3` and `rerere.enabled = true` make rebasing feature stacks significantly safer?',
          options: [
            {
              id: 'a',
              label: '`zdiff3` reveals the common ancestor block, and `rerere` caches prior conflict fixes.',
              explanation:
                'Correct! Seeing the shared `|||||||` base clarifies what each author changed, and `rerere` avoids repeating manual edits across commits.',
            },
            {
              id: 'b',
              label: '`zdiff3` skips running tests during `git rebase --continue` and auto-pushes with `--force` to `origin`.',
              explanation: 'Incorrect: `zdiff3` is strictly a conflict-marker display setting; you must still run tests and push carefully.',
            },
            {
              id: 'c',
              label: '`rerere` replaces Git commit SHAs on `main` automatically so teammates never encounter remote divergence.',
              explanation: 'Incorrect: `rerere` caches local conflict resolutions inside `.git/rr-cache/` without modifying remote history.',
            },
            {
              id: 'd',
              label: 'Both flags convert `--no-ff` pull requests into single fast-forward commits that bypass branch protection.',
              explanation: 'Incorrect: conflict style and `rerere` operate locally during merges/rebases without altering branch protection.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-2-7-3',
          question:
            'Look at this stacked PR scenario: PR #1 (`feat/schema-v2`) squash-merged onto `origin/main`, leaving PR #2 (`feat/relay`, branched off old `feat/schema-v2`) showing duplicate old commits and conflicts. Which command transplants ONLY PR #2 commits onto `origin/main`?',
          codeSnippet: `origin/main:  ... --- S1  (squash-merged PR #1)
old-pr1-tip:  ... --- A1 --- A2
feat/relay:   ... --- A1 --- A2 --- R1 --- R2`,
          options: [
            {
              id: 'a',
              label: '`git pull --force origin main` inside `feat/relay` to overwrite `S1` with `A1` and `A2`.',
              explanation: 'Incorrect: `--force` is not a pull merge fix and fails to cleanly drop old `A1..A2` commits.',
            },
            {
              id: 'b',
              label: '`git merge --ours origin/main` inside `feat/relay` so `R1` and `R2` hide conflicts with `S1`.',
              explanation: 'Incorrect: `--ours` is not a valid `git merge` flag (and `-s ours` discards upstream `main` fixes completely!).',
            },
            {
              id: 'c',
              label: '`git bisect run` between `old-pr1-tip` and `feat/relay` to drop stale ancestor trees automatically.',
              explanation: 'Incorrect: `git bisect` searches for bug-introducing commits rather than transplanting branch ranges.',
            },
            {
              id: 'd',
              label: '`git rebase --onto origin/main old-pr1-tip feat/relay` to replay solely `R1..R2` onto `S1`.',
              explanation:
                'Correct! `git rebase --onto <newbase> <upstream-cutoff> <branch>` skips already-squashed `A1..A2` and replays `R1..R2` cleanly.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-2-7-4',
          question:
            'When reviewing a teammate\'s streaming CDC worker PR, what subtle bug should trigger an immediate "Request Changes" block before merge?',
          codeSnippet: `for idx, raw in enumerate(batch):
    try:
        ev = json.loads(raw)
        shard = shards[idx % len(shards)]
        shard.upsert(ev["order_id"], ev["amount_cents"], ev["version"])
    except Exception:
        pass`,
          options: [
            {
              id: 'a',
              label: 'Using `enumerate(batch)` instead of a `while` loop increments Python `idx` integers unnecessarily.',
              explanation: 'Incorrect: `enumerate` is idiomatic Python; unkeyed dispatch, missing version guard, and swallowed errors are severe bugs.',
            },
            {
              id: 'b',
              label: '`idx % len(shards)` scrambles order AND `except Exception: pass` drops poison pills.',
              explanation:
                'Correct! Order events must route deterministically by `order_id`, check `version > existing.version`, and emit parse errors to DLQ.',
            },
            {
              id: 'c',
              label: 'Storing `amount_cents` as an integer instead of IEEE-754 `float` breaks JSON schema compatibility.',
              explanation: 'Incorrect: integer minor units (`amount_cents`) are the exact right choice to avoid binary float rounding drift.',
            },
            {
              id: 'd',
              label: 'Handling one record per loop iteration forces `json.loads` to acquire a PostgreSQL `VACUUM` table lock.',
              explanation: 'Incorrect: `json.loads` runs in Python memory and holds zero database locks.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-2-7-5',
          question: 'Why should teams enforce focused atomic PRs (< ~300 lines) and automated formatters instead of 1,500-line monolithic PRs?',
          options: [
            {
              id: 'a',
              label: 'GitHub Branch Protection rejects any commit or pull request touching more than 500 diff lines.',
              explanation: 'Incorrect: GitHub accepts large PRs, which is why team engineering discipline must keep PRs small.',
            },
            {
              id: 'b',
              label: 'Smaller PRs compress `.git/objects/` blobs more tightly during `git push --force-with-lease`.',
              explanation: 'Incorrect: object compression depends on file content similarity, not PR diff size limits.',
            },
            {
              id: 'c',
              label: 'Focused diffs surface concurrency and data-loss bugs cleanly and ease surgical rollbacks.',
              explanation:
                'Correct! Automated linters handle style while small scoped PRs maximize defect detection and enable clean `git revert` if needed.',
            },
            {
              id: 'd',
              label: 'Monolithic PRs force `git rebase --update-refs` to convert all feature commits into Detached HEAD.',
              explanation: 'Incorrect: `--update-refs` moves stacked branch pointers cleanly regardless of commit size.',
            },
          ],
          correctOptionId: 'c',
        },
      ],
      unlocksFlashcardIds: ['fc-git-07', 'fc-git-08', 'fc-git-09'],
      relatedDrillIds: ['git-rebase-conflict-drop', 'git-force-push-recovery', 'git-revert-merge-commit'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'git-cloud',
      relatedLabTab: 'git',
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
  passingScore: 80,
  verifierCmd: 'python3 capstones/tools/verify_capstone.py --capstone cap-02 --repo ~/beelzebub-capstones/cap-02/workspace-you --json --out VERIFY_REPORT.json',
  asmodeusScaffoldCmd:
    'python3 capstones/tools/setup_team_sim.py --capstone cap-02 --out ~/beelzebub-capstones/cap-02 --teammates 1',
  gcpOptionalExtension:
    'Optional: mirror the topic/DLT contract onto GCP Pub/Sub Emulator locally or Cloud Pub/Sub with explicit DLT IAM bindings (tearing down resources immediately to preserve $300 trial credits).',
  cloudLabMode: {
    labId: 'lab-02-pubsub-run',
    labPath: 'cloud-labs/lab-02-pubsub-run',
    title: 'Tier-2 GCP Cloud Lab: Event-Driven Pub/Sub + DLQ + Scale-to-Zero Cloud Run v2 ($0 Idle)',
    estMonthlyUsd: '$0.00/mo (Pub/Sub + Cloud Run min=0)',
    deployCmd:
      'terraform -chdir=cloud-labs/lab-02-pubsub-run init -backend-config="bucket=${PROJECT_ID}-tf-state" -backend-config="prefix=cloud-labs/lab-02-pubsub-run" && terraform -chdir=cloud-labs/lab-02-pubsub-run apply -var="project_id=${PROJECT_ID}"',
    auditCmd:
      'python3 cloud-labs/tools/cloud_audit.py --project "${PROJECT_ID}" --lab-id lab-02-pubsub-run --json --strict-exit > CLOUD_AUDIT.json',
    teardownCmd:
      'bash cloud-labs/tools/teardown_lab.sh cloud-labs/lab-02-pubsub-run "${PROJECT_ID}" lab-02-pubsub-run',
    guardrails: [
      'Cloud Run v2 uses min_instance_count = 0, cpu_idle = true, and INGRESS_TRAFFIC_ALL + IAM roles/run.invoker ($0/mo LB vs $18+/mo Internal LB).',
      'Explicitly grant Pub/Sub Service Agent roles/iam.serviceAccountTokenCreator, roles/pubsub.subscriber, and DLT roles/pubsub.publisher.',
      'Deploy in us-central1 within 10 GB/mo free Pub/Sub volume and verify $0 idle via teardown_lab.sh + cloud_audit.py for $10/mo GDP & $300 Trial.',
    ],
  },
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
        'Review log (PR_BOARD.md or GitHub PR comments) accurately identifies BOTH planted ordering/idempotency and error-handling/DLQ defects in the teammate PR before approving final merge.',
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
