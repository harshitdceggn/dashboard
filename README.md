# PayFlow — Payment Monitoring Dashboard

A production-quality rebuild of the mobile-money payment monitoring dashboard: real backend, live transaction feed over WebSocket, no database of its own and no login — designed to sit in front of your company's existing dashboard data, which is the intended source of truth going forward.

## What changed from the original prototype

The original app was a single React (Vite) page. All 21,000 transactions were generated in the browser on load and every KPI/filter was computed with `.filter()`/`useMemo` over that array. There was no backend and no live data — `generateLiveTransaction()` existed but was never wired up.

This version is a monorepo with a real backend behind the UI:

```
apps/web/      React 19 + TypeScript + Vite frontend (same visual design, new internals)
apps/api/      Fastify + TypeScript backend (in-memory data + WebSocket)
packages/shared/  Types & zod schemas shared by both, so the contract can't silently drift
```

There's no database, no Redis, and no login/RBAC in this build — by design. Data currently comes from an in-memory fake-data generator; the plan is for your company's existing dashboard to be the real data source, so persisting a second copy of that data here would just be duplication. See **"Plugging in your company's real data"** below for exactly where that swap happens.

## Architecture

**Backend — Fastify + TypeScript, no external infra**
- Holds transactions in memory (`src/lib/store.ts`), seeded with fake historical data at boot and appended to by a live simulator. Capped at 50,000 rows so a long-running process doesn't grow memory unbounded.
- REST API with **cursor pagination** on `/api/transactions` — the table never has to load the whole dataset, and the pattern holds up unchanged if this is later pointed at a real, much larger data source.
- KPI/chart math (`modules/transactions/service.ts`, `modules/analytics/service.ts`) runs as plain JS aggregation over the in-memory array — the same computations a SQL backend would do, just in-process since there's no DB to push them down to.
- **WebSocket live feed** (`/api/live`) backed by an in-process event emitter (`lib/eventBus.ts`) — simulated transactions are pushed to every connected browser in real time.
- No auth — every route is open, there's no login page, and the export button and settings page are available to anyone with the URL. If this needs to sit behind your company's existing auth, the natural place to add it is Fastify `preHandler` hooks checking whatever session/SSO your company dashboard already uses, rather than reintroducing a separate login.
- Streamed-friendly CSV export, structured logging (pino), in-memory rate limiting, Helmet security headers, `/healthz` + `/readyz` probes.
- PII: customer phone numbers are masked (`077***123`) at the point of generation — there's no code path that produces or serves an unmasked number.

**Frontend — React 19 + TypeScript + TanStack Query + TanStack Virtual**
- All data comes from the API via TanStack Query (caching, retries, background refresh) instead of one big client-side array.
- The transactions table is **virtualized** (`@tanstack/react-virtual`) so DOM node count stays constant regardless of how many rows are paged through.
- React Router replaces the old `useState` tab switching — real URLs, working browser back button.
- A WebSocket hook (`useLiveFeed`) with exponential-backoff reconnect surfaces new transactions as a "N new — click to refresh" banner rather than silently going stale after a dropped connection.
- Top-level `ErrorBoundary` so a bad chart render doesn't blank the whole app.

## Plugging in your company's real data

Everything fake-data-related funnels through one file: `apps/api/src/lib/transactionGenerator.ts`. Its two exports are called from exactly two places:

- `apps/api/src/lib/store.ts` — calls `generateHistoricalBatch()` once at boot to seed the in-memory list.
- `apps/api/src/modules/live/simulator.ts` — calls `generateTransaction()` on an interval to simulate new live transactions.

To wire up real data: replace those two call sites with calls to your company's dashboard API (e.g. `fetch()`/an internal client), mapping its response shape into the same `GeneratedTransaction` shape (which matches the shared `Transaction` type in `packages/shared`). If your company's dashboard can push events (webhook, message queue, its own WebSocket), the live feed becomes even more real: have that push handler call `transactionStore.addLive()`-equivalent logic and `transactionEventBus.publishTransaction()` directly instead of running on a timer. Nothing in the REST routes, the WebSocket handler, or the frontend needs to change either way — they only depend on the shared `Transaction` shape, not on where it came from.

## Running locally

**Requirements:** Node 20+, npm. No Docker/database required to run the app itself (Docker is only used if you want to build the production container images).

```bash
npm install
npm run build:shared

cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env

npm run dev:api    # http://localhost:4000
npm run dev:web    # http://localhost:5173 (in a second terminal)
```

Open http://localhost:5173 — no login required. The API seeds ~21k days' worth of fake historical transactions at boot and emits a few new fake ones per second via the live simulator (`LIVE_SIMULATOR_TPS` in `apps/api/.env`).

### Full stack via Docker

```bash
npm run docker:up
```

Builds and runs `api` (port 4000) and `web` (port 8080), no other services needed.

## Notes on the in-memory store

- Data resets every time the API process restarts — there's nothing to persist since this isn't meant to be the system of record.
- Capped at 50,000 transactions (`MAX_STORE_SIZE` in `lib/store.ts`) to keep memory bounded; the live simulator evicts the oldest rows once that's hit.
- All filtering/aggregation is O(n) over that in-memory array. Fine at this scale; if this ever needs to hold millions of rows in-process, that's a sign that a real, indexed data source is warranted for this API's own storage, not just an integration point in front of it.

## What's intentionally not done here

- No test suite yet (recommend Vitest for both workspaces — the module boundaries here were written to be testable in isolation).
- No CI pipeline config (GitHub Actions workflow for typecheck/build would slot in cleanly given the `npm run typecheck` / `npm run build` scripts already exist).
- No auth — add it at the Fastify `preHandler` layer if/when this needs to sit behind your company's existing login rather than being open.
- No real data integration yet — see "Plugging in your company's real data" above.
