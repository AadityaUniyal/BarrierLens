# Deploying BarrierLens

BarrierLens runs as two processes from one image, plus Postgres:

```
browser ──HTTPS──▶ web (Next.js, port 3000) ──SQL──▶ Postgres ◀──SQL── worker (Playwright + Chromium)
                     enqueue jobs, read runs,          jobs, runs,        claims jobs, audits the target,
                     stream progress (SSE)             audit_run_events   writes findings and events
```

The web process never launches a browser. Audits only run in the worker, which claims jobs from the
`jobs` table (`FOR UPDATE SKIP LOCKED`), so you can run several workers. Live progress travels through
the `audit_run_events` table, which the web process streams to the browser over SSE. Because the two
processes share no memory, either one can be restarted or scaled on its own.

## The image

`Dockerfile` builds one image for both processes:

| Process | Command |
|---|---|
| web | `node server.js` (default) |
| worker | `node --import tsx scripts/worker.mjs` |

The image runs as an unprivileged user, includes Chromium at the version the installed Playwright
expects, and contains no configuration or secrets. The build uses a placeholder auth secret for one
build step only. CI (`container-image` job in `.github/workflows/ci.yml`) checks that:

- the image builds;
- Chromium launches inside it;
- the worker module loads;
- the web server serves `/` and returns 503 from `/api/health` when no database is configured.

## Configuration (runtime environment)

| Variable | web | worker | Notes |
|---|:-:|:-:|---|
| `DATABASE_URL` | ✓ | ✓ | Postgres connection string. `DIRECT_URL` is preferred when both are set |
| `BETTER_AUTH_SECRET` | ✓ | | At least 32 characters. The server refuses to start in production without it |
| `BETTER_AUTH_URL` | ✓ | | Public origin, for example `https://barrierlens.example.org` |
| `AUTH_RP_ID` | ✓ | | Passkey relying-party ID: the public host name |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | ✓ | ✓ | Use these names at runtime. `NEXT_PUBLIC_*` values are fixed when the image is built |
| `BARRIERLENS_AGENT_POLICY` | | ✓ | `rules` for the deterministic, benchmarked agent with no model calls |
| `GROQ_API_KEY`, `GEMINI_API_KEY`, AWS keys | | optional | Model providers for the default policy |
| `PYTHON_BACKEND_URL`, `WORKER_SECRET` | | optional | Only with the optional ML backend (`docker compose --profile ml`) |
| `BROWSER_WS_ENDPOINT` | | optional | Use a remote browser instead of the bundled Chromium |
| `ALLOW_PRIVATE_TARGETS` | | | Leave unset. Production ignores it anyway |

Apply the schema in `supabase/` to the database before first start. `/api/health` returns 200 only
when the required tables and columns exist, so use it as the readiness probe for web.

## Running it

Locally or on a single VM:

```bash
cp .env.example .env   # fill in the values above
docker compose up -d --build web worker
```

On a platform that runs containers, create two services from the same image: a web service with the
default command and health check path `/api/health`, and a background worker with the worker command and
no inbound port. Serverless function hosts can serve the web process, but cannot run the worker: it
needs a long-lived process with a browser.

### Render

`render.yaml` describes the same two services for Render: the web service on the free plan and the
worker on `starter`, in Singapore, near the database. They deploy only after CI passes, and the worker
uses the rules policy. The file validates against Render's schema, and Render's planner accepted
everything except billing: background workers have no free plan. It has not been deployed.

## Security notes

- Target URLs are checked against private and special-use address ranges before each audit and on every
  redirect. Checking a URL does not stop DNS rebinding after the check, so restrict the worker's outbound
  network at the platform level: no access to metadata endpoints or private ranges.
- Give the worker's database role only the access it needs to the job, run, finding and event tables.
- Keep secrets in the platform's secret store, never in the image or the repository.
