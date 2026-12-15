# BarrierLens HTTP API

This file lists every route under `app/api/`, as of the Phase 5 rebuild. The app is not hosted
publicly. Run it yourself (see [DEPLOYMENT.md](DEPLOYMENT.md)); paths below are relative to your
deployment.

## Authentication

Every route except `/api/health` and `/api/auth/*` needs one of:

- **Session cookie** from signing in (Better Auth, email and password or passkey).
- **API key**, sent as `Authorization: Bearer bl_live_…`. Create keys at
  `/dashboard/settings`. Only a hash is stored. `GET` requests need the `audits:read` scope; other
  methods need `audits:write`. Each key is limited per minute (default 120, between 1 and 600).

All data is owner-scoped: a request for another user's run, job, finding or target returns 404.
Unauthenticated requests return 401.

## Audits

| Method and path | Purpose |
|---|---|
| `POST /api/audit/enqueue` | Queue a keyboard audit. Body: `targetUrl` (required, public http/https only), `goal`, `maxSteps` (clamped to 4–12, default 8), `websiteId` (an owned saved target). Returns `jobId`, `runId` and `pollUrl`. Returns 429 with `Retry-After` when over quota. `persona` other than `keyboard` and authenticated target sessions are rejected with 400 |
| `GET /api/audit/status/{jobId}` | Job state, attempt and progress, for polling |
| `GET /api/audit/stream/{jobId}` | Server-Sent Events: progress events for the current attempt, resumable with `Last-Event-ID` or `?after=`. Sends a heartbeat every 15 s and closes on `completed`, `failed` or `cancelled`. `event: unavailable` means the client should fall back to polling |
| `GET /api/audit/events/{jobId}?after=` | The same events as JSON, for polling clients |
| `POST /api/audit/cancel` | Cancel a queued or running job |
| `GET /api/audit/{runId}` | A completed run with steps and findings |
| `GET /api/audit/{runId}/export?format=json` | Report as JSON. Without `format` it returns a printable HTML report served with a restrictive Content-Security-Policy |

## Runs, findings and targets

| Method and path | Purpose |
|---|---|
| `GET /api/runs/list?limit=&offset=` | Run history with the linked target's name and environment |
| `GET /api/runs/{runId}` | One run |
| `GET /api/findings/triage?findingId=` | Reviews recorded for an owned finding |
| `POST /api/findings/triage` | Record a review: `{ findingId, label }`, where `label` is `accepted`, `rejected` or `needs_review` |
| `GET, POST /api/websites` | List or create saved targets (`name`, `origin`, `environment`). Create returns 201 |
| `GET, PATCH, DELETE /api/websites/{id}` | Read, rename or change environment, or delete a target |

## Integrations

| Method and path | Purpose |
|---|---|
| `GET, POST, DELETE /api/integrations/api-keys` | List, create (`name`, `scopes`; returns the key once, 201) or revoke (`?id=`) keys |
| `GET, POST, PATCH, DELETE /api/integrations/webhooks` | Manage webhooks. The only event is `audit.completed`. Create returns the signing secret once (201). `PATCH` pauses or resumes |

Webhook deliveries are `POST` requests with these headers: `X-BarrierLens-Event`,
`X-BarrierLens-Delivery`, `X-BarrierLens-Timestamp` and `X-BarrierLens-Signature`. The signature is
`sha256=` followed by the HMAC-SHA256 of the payload with your secret. Failed deliveries are retried
up to 3 times with exponential backoff. A destination must resolve only to public addresses, and the
connection is pinned to the address that was checked, so a DNS change between the check and the request
cannot redirect it.

## Operations

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Readiness: 200 when the database has every required table and column, otherwise 503. It never exposes configuration |
| `/api/auth/*` | Better Auth endpoints used by the sign-in pages |
