# BreakoutLens

BreakoutLens is a voice-enabled workshop companion for university teams, startups, and other groups that need expert-style facilitation without a dedicated moderator. It supports workshops on arbitrary topics, helps breakout rooms challenge ideas, and brings their notes together into a useful summary.

Links:

   Website: https://breakout-lens-workshop-facilitator.replit.app/

   LinkedIn Post: https://www.linkedin.com/pulse/breakoutlens-building-ai-coach-every-breakout-room-one-camacho-hgb2c/

   Youtube Video: https://www.youtube.com/watch?v=2Fs71H8AQFA
## Authors: 

Mia M,  

Mawi,

Reef, 

Dan Med.

## What is BreakoutLens?
**BreakoutLens was developed as part of University of Calgary's ENTI333-Generative AI and Prompting Course.**

Everyone talks in circles, early ideas stall, major assumptions go unchallenged, and by the time the timer runs out, nobody knows what the other tables actually decided. Most breakout workshops share the same hidden flaw: good workshops need a skilled facilitator in the room, and most groups can’t get one.

Existing tools don't close this gap. Digital whiteboards are passive canvases that require manual synthesis. ChatGPT Voice ($20/user/month) is built for individuals, not multi-room workshops, it is reactive (waits to be asked), may be biased towards the speaker, and cannot see what other groups in the room are saying.

BreakoutLens is for the teams that feel this pain most. With frictionless join codes and no individual seat barriers for guests, our target users are universities (courses, clubs, design teams, and hackathons) and organizations (companies and nonprofits running planning days and strategy workshops).

## How was it Built?

We built BreakoutLens end-to-end inside Replit as a type safe pnpm monorepo (96% TypeScript), pairing AI assisted development with real production grade software structure:

Frontend (breakout-lens): React, TypeScript, and Tailwind CSS, backed by an auto generated React Query client for clean, reliable data fetching.
Backend & Database (api-server & db): An Express API connected to PostgreSQL via Drizzle ORM, with every request and response strictly defined in an OpenAPI contract and validated automatically using Zod.
Authentication & AI Pipeline: Clerk handles verified user accounts and invitation based organizations, while OpenAI powers room transcription, live coaching, cross room Lens analysis, and summary generation complete with a deterministic fallback for analysis flows when no AI provider is configured.

4 Main Steps in Development:
1. No Login MVP & Core Workshop Loop First: We started with a focused prompt asking Replit to scaffold a full stack MVP with "no complex login system required - use a simple Facilitator mode and a Room Join Code flow for participants."
   
2. Engineering Anti Sycophancy into the Coach Persona: Standard LLMs tend to be overly polite and agreeable. We engineered our Coach Persona prompts to explicitly separate verified facts from untested assumptions and push back constructively. 

3. Evolving from No Login to Multi-Org Security & Prompt-Injection Defenses: After our prototype review showed that real student teams and organizations needed persistent workspaces and private rooms, we pivoted from that initial no login MVP to full Clerk authentication, invitation-based organizations, and salted-hash room passwords (resettable anytime to revoke access).

4. Debugging with Targeted Prompts: As we tested the app ourselves, we found bugs that a single prompt couldn't fix. Instead of asking Replit to "fix everything," we listed each issue separately, asked it to explain the root cause before changing any code, and had it check for code that never terminates, the likely cause of sessions failing over time.

## What it does

- Create a workshop with a topic, coach persona, two to six breakout rooms, and editable stages.
- Invite participants through their organization and workshop room access. Rooms are password-protected.
- Capture typed notes or, with everyone’s consent, use one shared microphone per physical room for transcription.
- Ask an AI coach for targeted feedback and questions.
- Let the facilitator advance or switch between stages, review activity across rooms, and approve AI-suggested questions or curveballs before sharing them.
- Generate cross-room synthesis and organization knowledge summaries. Organization summaries can use the rooms the current account can read and clearly label excluded rooms.
- Search the session library by organization, title/topic, status, and tag.

AI outputs are advisory, not independently verified facts. A deterministic fallback is available for supported analysis flows when no AI provider is configured. Live AI participant rounds and audio transcription require an AI provider and do not silently substitute simulated results.

## Workspace

This repository is a pnpm monorepo:

| Path | Purpose |
| --- | --- |
| `artifacts/breakout-lens` | React, TypeScript, Tailwind CSS web application |
| `artifacts/api-server` | Express API, authentication integration, workshop and AI logic |
| `lib/api-spec` | OpenAPI contract and client/schema code generation |
| `lib/api-client-react` | Generated React Query client and shared fetch behavior |
| `lib/api-zod` | Generated request/response validation |
| `lib/db` | PostgreSQL connection, Drizzle schema, and schema push command |

The web app is registered at `/`; the API is served under `/api`. In Replit, use the configured **BreakoutLens web** and **API Server** workflows.

## Run locally

Use Node.js 24 and pnpm. Install workspace dependencies from the repository root:

```bash
pnpm install
```

Configure the required environment variables in Replit Secrets or your local environment; do not commit secrets:

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection used by the API |
| `CLERK_SECRET_KEY` | Yes | Server-side Clerk authentication |
| `CLERK_PUBLISHABLE_KEY` | Yes | Server-side Clerk configuration |
| `VITE_CLERK_PUBLISHABLE_KEY` | Yes | Clerk configuration for the web application |
| `AI_INTEGRATIONS_OPENAI_API_KEY` | Optional | Replit-managed OpenAI-compatible AI access |
| `AI_INTEGRATIONS_OPENAI_BASE_URL` | Optional | Base URL for the Replit-managed AI integration |
| `OPENAI_API_KEY` | Optional | Alternative server-side OpenAI-compatible credential |
| `OPENAI_BASE_URL` | Optional | Alternative provider base URL |
| `OPENAI_MODEL` | Optional | Override the default analysis model |

When running outside Replit, configure Clerk’s development instance and PostgreSQL before starting the services. Keep AI credentials server-side; never use a `VITE_` variable for a secret.

Apply the database schema when setting up a local database:

```bash
pnpm --filter @workspace/db run push
```

Run the API and web app in separate terminals:

```bash
pnpm --filter @workspace/api-server run dev
```

```bash
pnpm --filter @workspace/breakout-lens run dev
```

In Replit, prefer the managed workflows so the platform supplies the correct ports and preview routing.

## Useful commands

```bash
# Type-check the workspace
pnpm run typecheck

# Build the workspace
pnpm run build

# Regenerate API clients and validators after changing OpenAPI
pnpm --filter @workspace/api-spec run codegen

# Run API regression and security tests
pnpm --filter @workspace/api-server exec tsx --test src/lib/*.test.ts

# Build the web application
pnpm --filter @workspace/breakout-lens run build
```

API request and response shapes are defined in `lib/api-spec/openapi.yaml`. After changing that contract, run code generation before updating API callers or server validation.

## Privacy and security

- A verified Clerk account and organization membership are required for protected sessions.
- Organization membership is invitation-based. Sessions can be shared with explicitly invited participant organizations.
- Only the original organizer can manage or delete their session.
- Room passwords grant access to individual rooms, are stored as salted hashes, and can be reset to revoke existing grants.
- Search and AI analysis exclude locked-room content. Organization summaries report their accessible coverage and do not reuse another user's broader cached findings.
- Microphone use is opt-in and requires participant consent. Raw audio is not retained by the application server; authorized audio batches are sent to the configured transcription provider.
- AI treats workshop content as untrusted input and has no tools to change permissions or perform actions. Prompt-injection protections reduce risk but cannot guarantee every generated response is safe or correct.
- Subscription status is a demo stub. There is no payment processing or charging.

See [SECURITY.md](SECURITY.md) for implementation boundaries, known limitations, and production-readiness guidance. In particular, organization authorization is enforced by the application; this project does not configure per-organization PostgreSQL row-level security.

## License

This project is licensed under the [MIT License](LICENSE).

## Development notes

- Do not commit `.env` files, API keys, Clerk credentials, cookies, or room passwords.
- Keep database access and provider credentials on the server.
- Run the existing security and regression checks after changes to workshop access, room records, summaries, or AI context.
- Before sensitive production use, review identity-provider settings, database access, backups, retention, exports, and incident-response procedures.
