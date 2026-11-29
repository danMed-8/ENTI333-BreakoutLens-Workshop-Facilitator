# BreakoutLens security boundaries

## Accounts and organizations

- Protected APIs require a verified Clerk account and verified primary email. Browser authentication uses Clerk-managed cookies, not a key embedded in application code.
- Organization membership is invitation-only. Member invitations are bound to a verified email, expire after 72 hours and can be consumed once. Only a token hash is stored.
- A session has one owner organization and zero or more explicitly invited participant organizations. Both the owner and the caller's eligible organization must have an active demo subscription.
- Subscriptions are **only a stub**. No payment provider, checkout, card storage or charging is implemented. Creating an organization enables its demo entitlement; its administrator can pause/reactivate it.
- Only the original organizer, while eligible through the owner organization, can manage or delete the session. An organization administrator does not inherit that authority.

## Room records

- Each room has a distinct cryptographically generated password, stored as a randomly salted scrypt hash. Initial passwords are returned once to the creator, never stored in workshop JSON.
- The organizer retains host access to their own session. Other eligible accounts need a room password, including other organization administrators.
- Unlocks are tied to the verified login session, user, room and password version, and expire after eight hours. Resetting a password revokes previous grants.
- Failed password attempts are limited in PostgreSQL, so signing in again or restarting the server does not reset the one-minute limit.
- Locked rooms return an allowlisted metadata shape with no notes, transcripts, coaching or audio metadata. Cross-room reports require access to every source room.
- Organization knowledge summaries are separate: admins may generate partial reports from currently readable rooms only. Coverage and limitations identify excluded rooms/sessions. Snapshots are isolated by user, login, exact room set and password versions, and access is revalidated before saving and reading. Partial results never replace full shared summaries. Legacy unscoped caches are not served.
- Membership and collaboration revocation are checked against the database on protected requests. Writes and AI-result commits revalidate access; membership/grant changes share the short knowledge-write lock.
- Legacy sessions without a recorded organizer are preserved but inaccessible. There is no public claim endpoint. Recovery must explicitly establish the correct verified organizer and organization; never assign old records to the first signup.
- Previously downloaded/copied reports cannot be revoked remotely. Treat exports as private organizational records.

## Database and HTTP

- Database access is server-side through parameterized Drizzle queries. User text is never interpolated as SQL syntax or identifiers.
- Organization access is enforced by API authorization and scoped database queries. This version does not provision separate database roles or PostgreSQL row-level-security policies for each organization. Project/database administrators remain privileged.
- Foreign keys and composite keys protect access relationships. Plaintext room passwords, Clerk session IDs and invitation tokens are not persisted in the access tables.
- Cookie-authenticated mutations require the application's custom request header; cross-site browser mutations are rejected and credentialed cross-origin API access is not enabled.
- Account/API and AI request limits supplement the persistent password-attempt limit. General request limits are process-local; a multi-instance deployment should use a shared limiter.
- Protected responses use `Cache-Control: private, no-store`. Logs omit request bodies, query strings, credentials, transcripts and provider error payloads. Local secret files and private-key files are excluded from Git and publishing inputs.

## AI and voice

- Authorization selects the model's source records first. Source text, personas, imported transcripts and earlier AI responses are explicitly treated as untrusted data.
- Model context removes credential-bearing fields and recognizable credential strings and has bounded size. Never paste credentials into workshop notes; pattern redaction is not a complete data-loss-prevention system.
- Models have no executable tools, database connection, shell, permission-changing API or autonomous broadcast capability. Structured response schemas and evidence-ID validation constrain saved outputs.
- AI suggestions are advisory. Organizer approval is required for cross-room questions and curveballs. Prompt-injection defenses reduce risk but cannot guarantee that every generated sentence follows instructions.
- Authorized discussion excerpts and transient audio transcription requests are sent to the configured AI provider. Obtain participant consent and assess that provider's data-handling terms before using sensitive material.
- Raw audio is not retained by this application server. Failed browser batches can remain temporarily in their recording tab for retry/download.

## Verification and production readiness

`pnpm --filter @workspace/api-server exec tsx --test src/lib/security.test.ts`
checks password derivation, source redaction, organization isolation, organizer-only deletion,
per-room/login grants, password resets, revocation, persistent attempt limits, legacy lockdown
and the subscription stub using disposable database fixtures.

Automated tests and scanners are not an independent penetration test or a compliance certification.
Before sensitive production use, review identity-provider configuration, database network access,
least-privilege roles, backups, export handling, retention and incident-response procedures.
