# Speakwise

AI voice coach that helps students and professionals practise spoken English for interviews, client calls and vivas.

## Apps
- `web/` — Next.js 16 + shadcn (Base UI) + Tailwind 4 + Clerk. Landing page, sign-in/sign-up, dashboard.
- `api/` — Node + Express 5 + TypeScript + Clerk. Scenarios, practice sessions, transcript intake, speech-metrics reports, LiveKit room tokens.

The [mistake notebook on desktop](docs/notebook-desktop.png) and [on mobile](docs/notebook-mobile.png) groups corrections across calls. Open a count to revisit the reports, practise the phrase aloud, or mark it **Got it** to hide it.

## Run locally
Needs Postgres (14+) running locally.
```bash
createdb speakwise_dev && createdb speakwise_test
cd api && pnpm install && pnpm dev     # http://localhost:4000 (applies migrations on start)
cd web && pnpm install && pnpm dev     # http://localhost:3000
```
Env: `web/.env.local` (Clerk keys, `NEXT_PUBLIC_API_URL`), `api/.env` (see `api/.env.example`).

## API
| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | /health | – | Status |
| GET | /api/scenarios | – | List scenarios |
| POST | /api/sessions | user | Start a practice session |
| GET | /api/sessions | user | Your sessions |
| GET | /api/sessions/:id | user | One session |
| POST | /api/sessions/:id/token | user | Voice call room token (needs LiveKit) |
| POST | /api/sessions/:id/transcript | user or agent (`x-agent-key`) | Append transcript segments |
| POST | /api/sessions/:id/complete | user or agent | Score the call and build the report |
| GET | /api/sessions/:id/report | user | The report |
| GET | /api/notebook | user | Active corrections grouped by category and normalised target phrase, most calls first |
| PUT | /api/notebook/:id/got-it | user | Hide a correction across calls. Send `{ "sessionId": "…" }` from one of its examples |
| DELETE | /api/notebook/:id/got-it | user | Restore a hidden correction |

Report metrics: words per minute, filler words, hedging phrases, long pauses, slow starts, clarity (speech-to-text confidence), scores 0–100 and three practice tips. Grammar and answer structure are scored later by the language model.

## Database
Postgres via Drizzle ORM. Tables: `sessions` (one row per practice call, report stored as JSONB) and `transcript_segments` (one row per spoken turn, with word timings).
- Schema: `api/src/db/schema.ts`; SQL migrations: `api/drizzle/`
- After changing the schema: `pnpm db:generate`, then `pnpm db:migrate` (or restart the API)
- Without `DATABASE_URL` the API falls back to an in-memory store (data is lost on restart; refused in production)

## Tests
`cd api && pnpm test` runs every API test twice: against the in-memory store and against the `speakwise_test` database (override with `TEST_DATABASE_URL`).

## Voice agent (`agent/`)

LiveKit Agents (Node 24+). Speech-to-text, the language model and text-to-speech all run through LiveKit Inference, so you only need LiveKit keys.

```bash
cd agent
cp .env.example .env.local   # LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET, AGENT_API_KEY (same as api/.env), API_URL
pnpm install
pnpm download-files          # first time only (turn-detector model)
pnpm dev                     # registers as "speakwise-coach"; the API token dispatches it into each practice room
```

Test without a microphone: `npx tsx scripts/simulate-call.ts <sessionId> answer.wav` (48 kHz mono 16-bit WAV).
