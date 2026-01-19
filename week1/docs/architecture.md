# Distributed KV Store - Week 1 Complete

## Overview
Building a Cassandra-like distributed database from scratch, starting with a single-node key-value store with production-ready middleware and persistence.

---

## Week 1: Single-Node KV Store (COMPLETED ✅)

### System Architecture

```
Client Requests
    ↓
┌─────────────────────────────────────────────┐
│ API Gateway (Port 3000)                     │
├─────────────────────────────────────────────┤
│ 1. Rate Limiter (10 req/min per IP)        │
│ 2. Authentication (X-API-Key validation)    │
│ 3. Request Validation (params & body)       │
│ 4. Request Routing & Logging                │
└─────────────────────────────────────────────┘
    ↓
┌─────────────────────────────────────────────┐
│ Backend KV Store (Port 4000)                │
├─────────────────────────────────────────────┤
│ • GET /get?key=XXX    (retrieve)            │
│ • PUT /put            (store with TTL)      │
│ • DELETE /delete      (soft delete)         │
│ • GET /health         (health check)        │
└─────────────────────────────────────────────┘
    ↓
┌─────────────────────────────────────────────┐
│ SQLite3 Database (store.db)                 │
├─────────────────────────────────────────────┤
│ Cassandra-aligned schema with:              │
│ • TTL support (auto-expiration)             │
│ • Tombstones (soft deletes)                 │
│ • Timestamps (conflict resolution)          │
│ • Metadata columns (created/updated)        │
└─────────────────────────────────────────────┘
```

---

## Completed Features

### 1. API Gateway Middleware Stack
- **File**: `api_gateway/src/server.ts`
- **Port**: 3000
- **Middleware Chain**:
  - Rate Limiter (blocks 11+ requests per minute per IP)
  - Authentication (validates X-API-Key header)
  - Request Validation (checks query parameters and body fields)
  - Request Routing (proxies to backend)
  - Request Logging (tracks latency and status codes)

### 2. Rate Limiting
- **File**: `api_gateway/src/ratelimiter.ts`
- **Algorithm**: Fixed window per-IP bucket
- **Limit**: 10 requests per minute per IP address
- **Response**: 429 (Too Many Requests) when exceeded
- **Implementation**: In-memory Map tracking {count, resetTime}

### 3. API Key Authentication
- **File**: `api_gateway/src/server.ts`
- **Header**: X-API-Key
- **Valid Keys**: 
  - sk_test_123abc
  - sk_test_456def
  - sk_test_789ghi
- **Response**: 401 (Unauthorized) for invalid/missing keys

### 4. Request Validation
- **File**: `api_gateway/src/validation.ts`
- **GET /get**: Validates required `key` query parameter
- **PUT /put** (in gateway): Validates `key` and `value` fields present
- **Backend validation** (in server.ts):
  - Key format: `/^[a-zA-Z0-9_-]+$/` (alphanumeric, dash, underscore only)
  - Key length: < 255 characters
  - Value size: < 10000 bytes

### 5. Data Persistence Layer
- **File**: `backend/src/database.ts`
- **Database**: SQLite3 at `backend/data/store.db`
- **Schema**:
```sql
CREATE TABLE keyvalue (
    key TEXT PRIMARY KEY,
    value TEXT,
    timestamp BIGINT,
    ttl INTEGER,
    is_tombstone INTEGER DEFAULT 0,
    created_at BIGINT,
    updated_at BIGINT
)
```

### 6. TTL (Time-To-Live) Support
- **Feature**: Data automatically expires after N seconds
- **Implementation**: 
  - Store TTL value in database during PUT
  - Check expiration during GET: `if (now > updated_at + (ttl * 1000)) return null`
  - Return 404 for expired keys
- **Testing**: ✅ Verified - data with 3s TTL expires correctly

### 7. Soft Delete with Tombstones
- **Feature**: Mark deleted data instead of removing (Cassandra pattern)
- **Implementation**: 
  - Set `is_tombstone = 1` during DELETE operation
  - Check during GET: `if (row.is_tombstone === 1) return null`
  - Enables safe replication (prevents ghost writes)

### 8. Request Logging & Metrics
- **Format**: `[ISO-8601 Timestamp] METHOD Path StatusCode LatencyMs`
- **Example**: `[2026-01-19T04:31:55Z] PUT /put 200 18ms`
- **Tracked**: All requests in both gateway and backend

### 9. Backend KV Store Endpoints
- **GET /health**: Health check (returns 200)
- **GET /me**: Dummy endpoint for testing auth
- **GET /get?key=XXX**: Retrieve value (with TTL/tombstone checks)
- **PUT /put**: Store data with optional TTL
  - Body: `{"key": "XXX", "value": "YYY", "ttl": N}`
  - Response: `{"success": true}`

---

## Technology Stack

| Component | Technology | Version |
|-----------|-----------|---------|
| Runtime | Node.js | 20+ |
| Language | TypeScript | 5.9+ |
| HTTP Server | Native `http` module | - |
| Database | SQLite3 | 5.1.7 |
| Build Tool | TypeScript Compiler | 5.9+ |
| Dev Server | ts-node | 10.9+ |

---

## Project Structure

```
week1/
├── docker-compose.yml          # Container orchestration
├── docs/
│   ├── architecture.md         # This file
│   └── notes.md               # Learning notes
├── api_gateway/
│   ├── src/
│   │   ├── server.ts          # Main gateway with middleware
│   │   ├── ratelimiter.ts     # Rate limiting logic
│   │   └── validation.ts      # Request validation
│   ├── package.json
│   ├── tsconfig.json
│   └── Dockerfile
├── backend/
│   ├── src/
│   │   ├── server.ts          # KV store HTTP server
│   │   └── database.ts        # SQLite abstraction
│   ├── data/
│   │   └── store.db           # Persistent database (created at runtime)
│   ├── package.json
│   ├── tsconfig.json
│   └── dockerfile
```

---

## How to Run

### Development Mode
```bash
# Terminal 1: Start Backend
cd week1/backend
npm install
npm run dev

# Terminal 2: Start Gateway
cd week1/api_gateway
npm install
npm run dev
```

### Production Build
```bash
npm run build
npm start
```

### Docker (Not yet fully tested)
```bash
cd week1
docker-compose up
```

---

## Testing Examples

### Store Data with 3s TTL
```powershell
Invoke-WebRequest -Uri "http://localhost:3000/put" -Method PUT `
  -Headers @{"X-API-Key"="sk_test_123abc"} `
  -ContentType "application/json" `
  -Body '{"key":"test1","value":"data","ttl":3}'
```

### Retrieve Data (Before Expiration)
```powershell
Invoke-WebRequest -Uri "http://localhost:3000/get?key=test1" `
  -Headers @{"X-API-Key"="sk_test_123abc"}
# Response: 200 {"value":"data"}
```

### Retrieve Data (After Expiration)
```powershell
# Wait 4+ seconds
Start-Sleep -Seconds 4

Invoke-WebRequest -Uri "http://localhost:3000/get?key=test1" `
  -Headers @{"X-API-Key"="sk_test_123abc"}
# Response: 404 {"error":"not found"}
```

### Rate Limit Test (11 rapid requests)
```powershell
for ($i = 1; $i -le 11; $i++) {
    Invoke-WebRequest -Uri "http://localhost:3000/get?key=test" `
      -Headers @{"X-API-Key"="sk_test_123abc"} -ErrorAction SilentlyContinue
    Write-Host "Request $i"
}
# Request 11 returns: 429 {"error":"Rate limit exceeded limit"}
```

### Invalid API Key
```powershell
Invoke-WebRequest -Uri "http://localhost:3000/get?key=test1" `
  -Headers @{"X-API-Key"="invalid_key"}
# Response: 401 {"error":"Invalid API key"}
```

---

## Test Results (Verified ✅)

| Feature | Test | Result |
|---------|------|--------|
| TTL Expiration | Store with 3s TTL, wait 4s, GET | ✅ Returns 404 |
| Persistence | Store data, restart server, retrieve | ✅ Data survives |
| Rate Limiting | 11 rapid requests | ✅ 11th returns 429 |
| Authentication | Missing API key | ✅ Returns 401 |
| Authentication | Invalid API key | ✅ Returns 401 |
| Request Validation | Missing key parameter | ✅ Returns 400 |
| Request Logging | Check console output | ✅ Logs latency & status |
| Soft Delete | Delete then GET | ✅ Returns 404 with tombstone |

---

## Week 2: Multi-Node Replication (UPCOMING)

### Objectives
1. **Master-Slave Architecture**: One primary for writes, multiple replicas for reads
2. **Data Synchronization**: Write-through replication with eventual consistency
3. **Failover Logic**: Automatic promotion of replica if master fails
4. **Cloud Databases**: PostgreSQL on Aiven (master) + Neon (replica)
5. **Fallback Strategy**: SQLite fallback if cloud DB unavailable

### Key Concepts
- **Write Path**: Client → Gateway → Master DB → Replicate to Slaves
- **Read Path**: Client → Gateway → Any Replica (load balanced)
- **Consistency Model**: Eventual consistency (CAP: AP model)
- **Replication Lag**: Accept ~milliseconds delay for replica sync

### Architecture (Week 2)
```
Client ↓
  Gateway (Port 3000)
    ↙   ↘
  Master DB (Aiven PostgreSQL) ← Primary writes
    ↓         ↓
  Replica1  Replica2  (Read-only)
  (Neon)    (SQLite fallback)
```

---

## Key Design Decisions

### Why SQLite for Week 1?
- ✅ No external dependencies
- ✅ File-based persistence
- ✅ Perfect for single-node learning
- ✅ Easy to prototype

### Why Cassandra-Aligned Schema?
- ✅ TTL built-in from start (no migration later)
- ✅ Tombstones prevent ghost writes in replication
- ✅ Timestamps enable conflict resolution
- ✅ Direct path to distributed system patterns

### Why Rate Limiting First?
- ✅ Prevents DDoS/bot attacks
- ✅ Protects backend from overload
- ✅ Production-ready from day 1

### Why Soft Deletes Instead of Hard Deletes?
- ✅ Replication safety (deleted records can be restored from replicas)
- ✅ Audit trail (know what was deleted and when)
- ✅ Prevents resurrection bugs in distributed systems

---

## Known Limitations (Week 1)

| Limitation | Impact | Solution (Week 2+) |
|-----------|--------|-------------------|
| Single node | No high availability | Add master-slave replication |
| SQLite only | Limited scale | Add PostgreSQL + cloud DBs |
| In-memory rate limiter | Resets on restart | Shared Redis rate limiter |
| No sharding | All data on one server | Implement consistent hashing |
| No read replicas | All load on master | Add Aiven + Neon replicas |
| Fixed API keys | No user management | Add JWT or OAuth |

---

## Performance Characteristics (Week 1)

| Operation | Latency | Notes |
|-----------|---------|-------|
| GET (cache hit) | ~5-10ms | TTL check + tombstone check |
| PUT | ~10-15ms | Timestamp + metadata insert |
| DELETE | ~8-12ms | Update is_tombstone flag |
| Rate limit check | ~1-2ms | Map lookup per IP |
| Auth check | ~1-2ms | Array includes() lookup |

---

## Next Steps

1. **Test in Docker**: Verify containers build and run
2. **Load Test**: Stress test with thousands of requests
3. **Week 2 Setup**: 
   - Provision Aiven PostgreSQL (master)
   - Provision Neon PostgreSQL (replica)
   - Implement replication sync
   - Add failover logic
4. **Week 3 Sharding**: Consistent hashing for data distribution

---

## References & Learning

See `notes.md` for system design concepts:
- CAP Theorem
- Master-Slave Replication
- Sharding & Partitioning
- Consistency Models
- Rate Limiting Algorithms
- Caching Strategies

