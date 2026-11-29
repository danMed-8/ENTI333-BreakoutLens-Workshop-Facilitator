# BreakoutLens

A voice-first workshop companion for any topic, with persistent transcripts and typed notes, expert-informed coaching, cross-room findings, and purpose-appropriate summaries.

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
- `artifacts/api-server/src/lib/security.test.ts` — account/organization/room authorization regression fixtures; run with `pnpm --filter @workspace/api-server exec tsx --test src/lib/*.test.ts`. Older public-demo smoke scripts predate sign-in and must not be used to bypass authentication.

## Architecture decisions

- Accounts use Replit-managed Clerk with verified email and cookie authentication. Organization membership is invitation-only; session access requires an eligible organization membership and an active subscription **stub**, with no payment integration or charges.
- Sessions have one immutable owner organization and may invite participant organizations. Only the original organizing account, while eligible through the owner organization, can manage or delete a session; organization admin is not session organizer.
- Each breakout room has a separately salted scrypt password. Only the organizer bypasses room unlock; other eligible accounts require a password grant tied to their verified login session. Password resets and collaboration/member removal revoke grants.
- Legacy sessions without a recorded organizer are preserved but locked; never assign them automatically to the first signup or any organization admin. Ownership recovery requires an explicit verified assignment outside the public API.
- Keep credentials, access tables and plaintext one-time room passwords out of workshop JSON, model context, logs, query caches and exports. AI receives authorized source data as untrusted context and has no executable tools or authority to change permissions or broadcast content.
- Deterministic analysis is explicitly requested for no-key testing and service failures. Always label it, and describe keyword-derived gaps/trade-offs as candidates, not proof of missing discussion or disagreement.
- Analysis takes a snapshot before an AI call; short row-locked database writes prevent simultaneous room submissions from overwriting each other.
- Demo response validation must be stage-specific: models sometimes include blank/null placeholders for inactive stages. Ignore those unused fields, but strictly require the current stage's fields and exact participant roster.

## Product

Create sessions about any topic with 2–6 rooms, optional goals and background material, editable stages, expert-informed coach personas and join codes. Use one explicitly consented shared microphone per physical room, typed notes, or previewed external meeting-note imports (60,000-character limit, losslessly split). On-request coaching remains available; proactive hand-raises are explicitly opt-in per room with paid-credit confirmation, a 15-second debounce and a two-minute cooldown. Facilitators review findings, approve targeted questions, assess replies and advance stages. Standard gap summaries, meeting minutes, technical documentation and safe structured flowcharts have independent saved snapshots alongside the original adaptive reports.

Organizations scope the searchable session library and shared-session membership. Legacy unassigned sessions are not public. Library search covers titles, topics and tags, never locked-room text. Organization knowledge requires admin generation but can use only currently readable rooms, with explicit included/excluded room/session coverage. Scope-specific snapshots are bound to user, login, room set and password versions; legacy unscoped caches are not served. Partial summaries never overwrite full shared records. Reads and saves revalidate authorization; changed source membership or access cannot reuse a broader snapshot. Short knowledge-write locks must never encompass model requests. Organizers can select earlier or later valid stages; stage changes preserve original contribution attribution.

## User preferences

Keep it clean, modern, and easy to demonstrate in three minutes. Account and organization security is now required; use a straightforward sign-in and invitation flow.

Support arbitrary workshop topics, not just the provided examples or startup/venture topics. Summaries must use a format appropriate to the session's topic and purpose. The user found the feature-heavy interface confusing: simplify navigation and progressively disclose advanced controls.

Voice should keep listening throughout the room's session, rather than requiring record/review/submit for each contribution. Recording must be explicitly started, visibly indicated, pausable and stoppable; never silently start the microphone.

Curveballs should be generated by AI from the gaps, assumptions, and tensions it observes across rooms, not just entered manually. Facilitators review the suggested challenge and its reasoning before broadcasting.

The live demo uses on-demand AI participants: the facilitator explicitly asks for each round, advances stages, and pushes curveballs. Never make these actions automatic. Demo voices are disclosed simulations, not real student testimony; generate the six voices together in a single AI call per round to keep rehearsal usage bounded. Unlike coaching/report fallback, live participant rounds must fail explicitly rather than silently substitute canned responses.

## Gotchas

- Use managed artifact workflows for API and frontend; do not start duplicate servers.
- AI uses environment-configured OpenAI-compatible access, with a labeled deterministic fallback when credentials are absent or a provider request fails.
- Sample notes are deliberately generated locally for instant demo startup; running facilitation/report generation requests live AI when available.
- Continuous listening uses short independent PCM WAV transcription batches, not word-by-word streaming or spoken AI responses. Transcription is separate from the on-demand textual coach. Raw audio is not retained server-side; failed batches stay temporarily in the recording tab for retry/download.
- Keep microphone capture visibly opt-in, one shared active microphone per room, and pause on hidden tabs. Shared microphone transcripts do not identify individual speakers or measure individual participation.
- Keep existing summaries as explicitly stale snapshots when discussion changes; do not erase useful output every time a new transcript batch arrives.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
