# Task Workflow API

A Node.js service demonstrating clean architecture, idempotency, optimistic locking, outbox pattern, and role-based access control.

---

## How to Run

### Prerequisites

- Node.js 22+
- PostgreSQL 14+

### Setup

```bash
# Install dependencies
npm install

# Copy environment file and fill in your database URL
cp .env.example .env
# Edit .env and set DATABASE_URL=postgresql://user:password@localhost:5432/taskdb

# Run database migrations
npm run db:migrate

# Start the server
npm start

# Or for development with auto-reload
npm run dev
```

The server starts on `http://localhost:3000` by default (configurable via `PORT` env var).

---

## How to Test

```bash
# Run all unit tests
npm test

# Run tests in watch mode
npm run test:watch
```

All 5 required test cases are covered:

| #   | Requirement                           | Test location                                                                                                            |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | Idempotent create                     | `task-service.test.js` — "should return existing task for idempotent request"                                            |
| 2   | Invalid transition returns 409        | `task-service.test.js` — "should throw ConflictError for invalid transition - requirement #2"                            |
| 3   | Agent cannot complete unassigned task | `task-service.test.js` — "should throw AuthorizationError when agent tries to complete unassigned task - requirement #3" |
| 4   | Optimistic locking version conflict   | `task-service.test.js` — "should throw ConflictError on version mismatch - requirement #4"                               |
| 5   | Outbox event created on transition    | `task-service.test.js` — "should record task_state_changed audit event - requirement #5"                                 |

---

## Sample curl Commands

All requests require `X-Tenant-Id` and `X-Role` headers.

### 1. Create a Task (idempotent)

```bash
curl -X POST http://localhost:3000/v1/workspaces/ws-001/tasks \
  -H "Content-Type: application/json" \
  -H "X-Tenant-Id: tenant-abc" \
  -H "X-Role: agent" \
  -H "X-User-Id: agent-123" \
  -d '{"title": "Follow up customer", "priority": "HIGH"}'
```

With idempotency (repeat this request — you get the same task, no duplicate):

```bash
curl -X POST http://localhost:3000/v1/workspaces/ws-001/tasks \
  -H "Content-Type: application/json" \
  -H "X-Tenant-Id: tenant-abc" \
  -H "X-Role: agent" \
  -H "Idempotency-Key: my-unique-key-001" \
  -d '{"title": "Follow up customer", "priority": "MEDIUM"}'
```

### 2. Assign a Task (manager only)

```bash
curl -X POST http://localhost:3000/v1/workspaces/ws-001/tasks/<task_id>/assign \
  -H "Content-Type: application/json" \
  -H "X-Tenant-Id: tenant-abc" \
  -H "X-Role: manager" \
  -H "If-Match-Version: 1" \
  -d '{"assignee_id": "agent-123"}'
```

### 3. Transition Task State

**Agent moves their assigned task to IN_PROGRESS:**

```bash
curl -X POST http://localhost:3000/v1/workspaces/ws-001/tasks/<task_id>/transition \
  -H "Content-Type: application/json" \
  -H "X-Tenant-Id: tenant-abc" \
  -H "X-Role: agent" \
  -H "X-User-Id: agent-123" \
  -H "If-Match-Version: 2" \
  -d '{"to_state": "IN_PROGRESS"}'
```

**Manager cancels a task:**

```bash
curl -X POST http://localhost:3000/v1/workspaces/ws-001/tasks/<task_id>/transition \
  -H "Content-Type: application/json" \
  -H "X-Tenant-Id: tenant-abc" \
  -H "X-Role: manager" \
  -H "If-Match-Version: 2" \
  -d '{"to_state": "CANCELLED"}'
```

### 4. Get a Task (with audit timeline)

```bash
curl http://localhost:3000/v1/workspaces/ws-001/tasks/<task_id> \
  -H "X-Tenant-Id: tenant-abc" \
  -H "X-Role: agent"
```

### 5. List Tasks (with filtering and cursor pagination)

```bash
curl "http://localhost:3000/v1/workspaces/ws-001/tasks?state=IN_PROGRESS&assignee_id=agent-123&limit=20" \
  -H "X-Tenant-Id: tenant-abc" \
  -H "X-Role: manager"

# Next page using cursor from previous response:
curl "http://localhost:3000/v1/workspaces/ws-001/tasks?limit=20&cursor=<nextCursor>" \
  -H "X-Tenant-Id: tenant-abc" \
  -H "X-Role: manager"
```

### 6. List Events (outbox)

```bash
curl "http://localhost:3000/v1/events?limit=50" \
  -H "X-Tenant-Id: tenant-abc" \
  -H "X-Role: manager"
```

---

## Design Notes

### State Machine + Authorization

The state machine is defined in `src/services/state-machine.js` as a simple transition table:

```
NEW         → IN_PROGRESS | CANCELLED
IN_PROGRESS → DONE        | CANCELLED
DONE        → (terminal)
CANCELLED   → (terminal)
```

Role enforcement is layered on top in `src/domain/permissions.js`:

- **agent**: can move `NEW→IN_PROGRESS` or `IN_PROGRESS→DONE` **only if the task is assigned to them** (checked via `task.assigneeId === user.id` from the `X-User-Id` header)
- **manager**: can only **cancel** (`→CANCELLED`) — cannot move tasks to `IN_PROGRESS` or `DONE`

Invalid transitions (state machine) and unauthorized transitions (role rules) both return **409 Conflict** so the client can distinguish them from validation errors (400).

Auth is stateless — roles come from the `X-Role` header, with no database user lookup. The `X-Tenant-Id` header scopes every request to a tenant, and `X-User-Id` identifies the calling agent for assignment checks.

### Idempotency + Optimistic Locking

**Idempotency** (task creation):

The client sends an `Idempotency-Key` HTTP header. On first request, the key and the resulting task are stored in the `idempotency_keys` table (with a 24-hour TTL) **inside the same transaction** as the task insert. On a repeated request with the same key, the stored result is returned immediately — no duplicate task is created.

**Optimistic Locking** (assign + transition):

Every task has an integer `version` field (starts at 1). Mutating operations (assign, transition) require an `If-Match-Version` header from the client. The update SQL is:

```sql
UPDATE tasks SET ..., version = version + 1
WHERE id = $id AND version = $expected_version
RETURNING *
```

If `version` has changed since the client last read the task (concurrent update), the `WHERE` clause matches zero rows. The service detects the empty return and throws a `ConflictError` → **409 Conflict**. The client must re-fetch the task (getting the new `version`) and retry.

### Outbox Pattern

Every write operation (create, assign, transition) records an event row in `task_events` **inside the same database transaction** as the task update. This guarantees events are never lost even if the process crashes mid-flight.

```
DB Transaction
├── UPDATE tasks SET state = 'IN_PROGRESS', version = 2 ...
└── INSERT INTO task_events (event_type, task_id, payload) VALUES (...)
```

Event types written: `task_created`, `task_assigned`, `task_state_changed`.

The `GET /v1/events?limit=50` endpoint exposes the `task_events` table directly so the pattern is observable without needing Kafka or any message broker. The `GET /v1/workspaces/:workspaceId/tasks/:taskId` endpoint also embeds the last 20 events as an audit timeline.

---

## Database Migrations

```bash
# Generate a new migration after changing src/models/
npm run db:generate

# Apply pending migrations
npm run db:migrate

# Browse the database visually
npm run db:studio
```

### Schema Overview

| Table              | Purpose                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------ |
| `tasks`            | Core task records (tenant_id, workspace_id, title, priority, state, version, assignee_id) |
| `task_events`      | Immutable event log — written in the same transaction as every task mutation (outbox)      |
| `idempotency_keys` | Stores idempotency key → result mappings with 24h TTL                                      |
