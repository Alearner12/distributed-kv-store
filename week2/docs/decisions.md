# Week 2: Peer-to-Peer Replication - Decisions

## Architecture Decision

**Chosen:** Peer-to-Peer (Multi-Master)
**Rejected:** Master-Slave

**Why Peer-to-Peer?**
- Every node is equal (no single point of failure)
- Any node can accept writes
- Better for learning real distributed systems (Cassandra, DynamoDB pattern)
- More complex but more powerful

**Master-Slave drawback:**
- Master = bottleneck for writes
- Master dies = system stops accepting writes

---

## Node Structure

**Chosen:** 3 Local SQLite Nodes → Then Cloud Nodes
**Why?**
- Start simple (local testing)
- No cloud dependency initially
- Add Aiven/Neon later as Node 4, Node 5
- Week 1 database = fallback if all nodes down

```
Node1 (Port 4001) ↔ Node2 (Port 4002) ↔ Node3 (Port 4003)
        ↓                                      ↓
    (Later) Node4 (Aiven PostgreSQL)
    (Later) Node5 (Neon PostgreSQL)
```

---

## Shared Code (DRY Principle)

**Chosen:** Shared database.ts in `week2/shared/src/`
**Why?**
- Don't Repeat Yourself (DRY)
- Fix bug once, all nodes benefit
- Same logic for all nodes
- Easy to maintain

**Structure:**
```
week2/
├── shared/           ← Shared code (database layer)
│   └── src/database.ts
├── node1/            ← Uses shared
├── node2/            ← Uses shared
├── node3/            ← Uses shared
```

---

## Conflict Resolution

**Chosen:** Version-based (higher version wins)
**Why?**
- Simple to implement
- Deterministic (same result everywhere)
- Prevents stale writes from winning

**Rule:**
```
Local version=2, Remote version=5 → Keep Remote (5 > 2)
Local version=6, Remote version=3 → Keep Local (6 > 3)
```

**Alternative rejected:** Last-write-wins (timestamp based)
- Clocks can drift between nodes
- Network delays can cause wrong ordering

---

## Schema Extension

**Week 1 Schema:**
```sql
key, value, timestamp, ttl, is_tombstone, created_at, updated_at
```

**Week 2 Addition:**
```sql
version BIGINT DEFAULT 1  ← NEW
```

**Why version column?**
- Tracks how many times a key was updated
- Used for conflict resolution
- Used for sync: "give me changes since version X"

---

## Replication Method

**Chosen:** Pull-based with getChangesSince()
**How it works:**
1. Node1 asks Node2: "What changed since version 10?"
2. Node2 returns: records with version > 10
3. Node1 applies those changes locally

**Why pull-based?**
- Simpler than push-based
- Node controls when it syncs
- Handles network failures gracefully

---

## Soft Deletes (Tombstones)

**Chosen:** Mark deleted instead of removing
**Why?**
- Replication safety
- Prevents "ghost writes" (deleted data coming back)
- Audit trail

**How:**
```sql
UPDATE SET is_tombstone = 1  -- NOT DELETE FROM
```

---

## Module System

**Shared folder:** ES Modules (`"module": "esnext"`)
- Library code, imported by others

**Node folders:** CommonJS (`"module": "commonjs"`)
- Application code, runs with ts-node

---

## Next Decisions (To Be Made)

- [ ] Sync interval (every N seconds?)
- [ ] Gossip protocol vs direct sync?
- [ ] Quorum reads/writes?
- [ ] Health check mechanism?
- [ ] Failover to Week 1 database?
