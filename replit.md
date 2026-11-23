# BreakoutLens

AI-assisted university breakout workshops with persistent room ideas, live facilitator controls, and cross-room synthesis.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/breakout-lens` — React, TypeScript, Tailwind frontend
- `artifacts/api-server/src/routes/workshops.ts` — workshop endpoints
- `artifacts/api-server/src/lib/ai.ts` and `fallback.ts` — AI and deterministic analysis
- `lib/api-spec/openapi.yaml` — source of truth for API contracts; run codegen after changes
- `lib/db/src/schema/workshops.ts` — PostgreSQL workshop storage
- `scripts/src/breakout-smoke.mjs` — core API flow verification, run against the shared proxy

## Architecture decisions

- This is intentionally a low-friction demonstration, not an authenticated classroom system. Anyone with workshop access can switch to facilitator mode. Do not claim private access or secure host authorization.
- Deterministic analysis is explicitly requested for no-key testing and service failures. Always label it, and describe keyword-derived gaps/trade-offs as candidates, not proof of missing discussion or disagreement.
- Analysis takes a snapshot before an AI call; short row-locked database writes prevent simultaneous room submissions from overwriting each other.

## Product

Create workshops with 2–6 rooms, editable stages, expert personas, join codes, and a three-room campus commute sample. Participants submit ideas and run room coaching. Facilitators monitor, advance stages, broadcast constraints, and generate/export cross-room themes, tensions, gaps, and debrief prompts.

## User preferences

Keep it clean, modern, and easy to demonstrate in three minutes; do not add a complex login system.

## Gotchas

- Use managed artifact workflows for API and frontend; do not start duplicate servers.
- AI uses environment-configured OpenAI-compatible access, with a labeled deterministic fallback when credentials are absent or a provider request fails.
- Sample notes are deliberately generated locally for instant demo startup; running facilitation/report generation requests live AI when available.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
