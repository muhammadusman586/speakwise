<div align="center">

# Speakwise

**Practise the conversations that get you hired.**

An AI voice coach for interviews, client calls and vivas. Talk, get scored, fix it, try again.

[![CI](https://github.com/muhammadusman586/speakwise/actions/workflows/ci.yml/badge.svg)](https://github.com/muhammadusman586/speakwise/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![LiveKit](https://img.shields.io/badge/LiveKit_Agents-1F1F1F?style=flat-square&logo=webrtc&logoColor=white)
![Postgres](https://img.shields.io/badge/Postgres-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Clerk](https://img.shields.io/badge/Clerk-6C47FF?style=flat-square&logo=clerk&logoColor=white)

<img src="docs/landing.png" alt="Speakwise landing page" width="820" />

</div>

## Why

Plenty of people know English well on paper but freeze on a call. The fix is practice with feedback, and that's hard to get: friends are too polite, and courses don't let you rehearse the call you're dreading next week.

Speakwise lets you do that call with an AI first. It plays the hiring manager, the client or the examiner, listens to how you answer, and shows you exactly what to change.

## What you can do

- **Practise real calls.** Job interview, technical interview, client call, viva, visa interview and a 3-minute daily drill, each with its own AI character.
- **Get measured feedback.** Words per minute, filler words, hedging, long pauses and clarity, scored from 0 to 100.
- **See how to say it better.** Grammar fixes with the reason, stronger word choices, unclear words to retry, and your answer rewritten at your level.
- **Get help mid-call.** Press "I'm stuck" for a sentence starter. The coach adapts to your level (A2–C1), and tips can come in Urdu or Roman Urdu.
- **Replay the call.** Every call is recorded, with markers on fillers and weak answers. You can delete a call and its recording at any time.
- **Keep a mistake notebook.** Repeated mistakes from all your calls in one place, most frequent first, each with a practise button.
- **Solve problems out loud.** The code mentor runs a coding interview: you write code in the browser while you explain your thinking.

<p align="center">
  <img src="docs/notebook-desktop.png" alt="Mistake notebook" width="640" />
</p>

## How a call works

```mermaid
sequenceDiagram
    participant L as Learner (web)
    participant A as API
    participant K as LiveKit
    participant C as Coach agent

    L->>A: Start a session
    A-->>L: Room token
    A->>K: Dispatch "speakwise-coach"
    L->>K: Join the room with the mic
    C->>K: Joins and starts asking questions
    C->>A: Transcript segments, live
    L->>A: Recording upload
    C->>A: Call ended → complete
    A->>A: Speech metrics now, language feedback in the background
    L->>A: Open the report
```

- **web** handles sign-in, the call screen and the dashboard. It never talks to the model directly.
- **api** owns sessions, transcripts, recordings and reports. Speech metrics are computed straight from the transcript. Grammar and word feedback come from a language model in a background job, so the report opens straight away and fills in.
- **agent** is a LiveKit Agents worker. Speech-to-text, the model and text-to-speech all run through LiveKit Inference, so LiveKit keys are the only AI keys you need.
- **Ownership** is checked on every route: you can only read, change or delete your own sessions.

## Built with

| Part | What it uses |
| --- | --- |
| `web/` | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui on Base UI, Clerk, LiveKit client, CodeMirror, Recharts |
| `api/` | Express 5, TypeScript, Drizzle ORM on Postgres, Zod, Pino, Clerk, LiveKit server SDK |
| `agent/` | LiveKit Agents for Node (STT, LLM and TTS through LiveKit Inference) |
| CI | GitHub Actions: type check, lint and tests for all three apps on every push |

## Project layout

```
web/src/app/            Landing, dashboard, practice/[id] (call), sessions/[id] (report), mentor
web/src/components/     Landing sections, app shell, shared UI
api/src/modules/        sessions, analysis, coach, notebook, mentor, profile, recordings, scenarios, voice, agent
api/src/db/schema.ts    Database schema; SQL migrations live in api/drizzle/
api/test/               Vitest tests, run against memory and Postgres
agent/src/              Coach worker: main.ts, drill, nudges, mentor tools
agent/scripts/          Simulate a call from a WAV file, no mic needed
```

## Getting started

You need Node.js 24+, pnpm, Postgres 14+, a [Clerk](https://clerk.com) app and a [LiveKit Cloud](https://livekit.io) project. Each app has its own lockfile.

**1. Databases**

```bash
createdb speakwise_dev && createdb speakwise_test
```

**2. API** (http://localhost:4000, applies migrations on start)

```bash
cd api
cp .env.example .env          # Clerk keys, LiveKit keys, AGENT_API_KEY, DATABASE_URL
pnpm --ignore-workspace install
pnpm dev
```

**3. Voice agent**

```bash
cd agent
cp .env.example .env.local    # LiveKit keys, same AGENT_API_KEY, API_URL
pnpm --ignore-workspace install
pnpm download-files           # first time only: turn-detector model
pnpm dev
```

**4. Website** (http://localhost:3000)

```bash
cd web
# .env.local: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, NEXT_PUBLIC_API_URL=http://localhost:4000
pnpm install
pnpm dev
```

Sign up, pick a scenario and start talking.

> No `DATABASE_URL`? The API falls back to an in-memory store. Data is lost on restart, and production refuses to start this way.

To put a free demo online, follow the [deploy guide](docs/deploy.md).

## Scripts

| Where | Command | What it does |
| --- | --- | --- |
| api | `pnpm test` | Every test twice: in memory and on `speakwise_test` (`TEST_DATABASE_URL` overrides) |
| api | `pnpm db:generate` / `pnpm db:migrate` | Create a migration from the schema / apply it |
| api | `pnpm db:studio` | Open Drizzle Studio |
| api, agent | `pnpm typecheck` | `tsc --noEmit` |
| agent | `pnpm test` / `pnpm eval` | Unit tests / coach behaviour evals |
| agent | `npx tsx scripts/simulate-call.ts <sessionId> answer.wav` | Run a call without a mic (48 kHz mono 16-bit WAV) |
| web | `pnpm lint` | ESLint |
| web | `pnpm e2e` | Playwright: goal picker, simulated call, report, delete, session rate limit. Needs Clerk dev keys (creates and deletes a `+clerk_test` user per test); starts its own API (in-memory, or `E2E_DATABASE_URL`) and web on ports 4100 and 3100 |

## API

All routes are under `/api`. "user" means a Clerk session; the agent signs its calls with `x-agent-key`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/scenarios` | – | List scenarios |
| POST / GET | `/sessions` | user | Start a session / list yours |
| GET / DELETE | `/sessions/:id` | user | One session / delete it with its audio, transcript and report |
| POST | `/sessions/:id/token` | user | LiveKit room token |
| POST | `/sessions/:id/hint` | user | "I'm stuck" sentence starter |
| POST | `/sessions/:id/transcript` | user or agent | Append transcript segments |
| POST | `/sessions/:id/complete` | user or agent | Score the call and build the report |
| GET | `/sessions/:id/report` | user | The report |
| PUT / GET | `/sessions/:id/recording` | user | Upload / play the call audio, in parts of up to 4 MB |
| GET | `/sessions/:id/replay` | user | Timeline markers for the replay |
| GET | `/notebook` | user | Repeated mistakes across calls |
| PUT / DELETE | `/notebook/:id/got-it` | user | Hide / restore a mistake |
| GET / PATCH | `/me/profile` | user | English level and tip language |
| GET | `/mentor/problems` | user | Code mentor problems |

## Roadmap

What's done and what's next is in [ROADMAP.md](ROADMAP.md), and the order of work is in [BACKLOG.md](BACKLOG.md).
