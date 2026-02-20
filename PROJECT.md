# Take-Home Test — Node.js Senior Backend

## Goal

Build a small service that demonstrates:

- clean architecture (layers/modules)
- correctness under edge cases
- idempotency
- concurrency-safe updates
- event/outbox pattern
- tests that matter

## What to Build

A single service called “Task Workflow API” with state transitions and assignment rules.

### Core Domain

A Task belongs to a tenant_id and workspace_id. Tasks have states, assignees, and audit events.

States

- NEW
- IN_PROGRESS
- DONE
- CANCELLED

Roles

- agent
- manager

## Requirements (Endpoints)

### 1. Create task (idempotent)

```
POST /v1/workspaces/:workspaceId/tasks
```

Headers:

- X-Tenant-Id
- X-Role (agent or manager)
- Optional: Idempotency-Key

Body:

```json
{
  "title": "Follow up customer",
  "priority": "LOW|MEDIUM|HIGH"
}
```

Rules:

- title required, max 120 chars
- Default priority=MEDIUM
- If Idempotency-Key is provided, repeated request must return the same created task (no duplicates).

Returns:

- task_id, state=NEW, version=1

### 2) Assign task (complex rules)

```
POST /v1/workspaces/:workspaceId/tasks/:taskId/assign
```

Body:

```json
{ "assignee_id": "u_123" }
```

Rules:

- Only manager can assign
- You can assign only if state is NEW or IN_PROGRESS
- A task can be reassigned any time except DONE or CANCELLED
- Must be concurrency safe (use optimistic locking version)

Header required:

- If-Match-Version: <number>

If version mismatch → 409 Conflict

### 3) Transition task state (state machine + role rules)

```
POST /v1/workspaces/:workspaceId/tasks/:taskId/transition
```

Body:

```json
{ "to_state": "IN_PROGRESS|DONE|CANCELLED" }
```

Rules:

- Allowed transitions:
  - NEW → IN_PROGRESS
  - NEW → CANCELLED
  - IN_PROGRESS → DONE
  - IN_PROGRESS → CANCELLED
- Role rules:
  - agent can:
    - move NEW → IN_PROGRESS only if task is assigned to them
    - move IN_PROGRESS → DONE only if task is assigned to them
  - manager can:
    - cancel NEW or IN_PROGRESS
- Any invalid transition → 409 Conflict
- Must be concurrency safe using If-Match-Version

### 4) Get task + audit timeline

```
GET /v1/workspaces/:workspaceId/tasks/:taskId
```

Return:

- task fields (including assignee_id, state, version)
- embedded timeline of last 20 events (create, assign, transition)

### 5) List tasks (simple filtering)

```
GET /v1/workspaces/:workspaceId/tasks?state=IN_PROGRESS&assignee_id=u_12
3&limit=20&cursor=...
```

Cursor pagination is enough (base64 cursor ok).

## Event / Audit Requirement (Outbox Pattern)

Every important action creates an event record:

- TaskCreated
- TaskAssigned
- TaskStateChanged
  Write events to an events table in the same transaction as the task update. This is the “outbox”.
  Expose a simple endpoint:

```
GET /v1/events?limit=50
```

(You don’t need Kafka. We just want to see the pattern.)

## Data Storage

Use SQLite (simpler) or Postgres (fine).

Recommended tables:

- tasks
- task_events
- idempotency_keys

Task fields:

- task_id (uuid)
- tenant_id
- workspace_id
- title
- priority
- state
- assignee_id (nullable)
- version (integer, optimistic lock)
- timestamps

## Architecture Expectations (What we look for)

Keep it simple but well-structured
No need for heavy frameworks—Express/Fastify is fine.

## Testing Requirements (minimum)

Provide tests for:

1. idempotent create
2. invalid transition returns 409
3. agent cannot complete unassigned task
4. optimistic locking version conflict
5. outbox event created on transition

## Deliverables

- Source code repo
- README with:
  - how to run
  - how to test
  - sample curl commands
- Brief notes:
  - how you implemented state machine + authorization
  - how you ensured idempotency + optimistic locking
  - how outbox events work
