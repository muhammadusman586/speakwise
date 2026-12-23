# Deploy the free demo

Limits were checked against the linked official pages on 22 December 2026.

| Part | Host | Free limits that matter |
| --- | --- | --- |
| Website (`web/`) | [Vercel Hobby](https://vercel.com/docs/plans/hobby) | 100 GB transfer a month, [personal or non-commercial use only](https://vercel.com/legal/terms) |
| API (`api/`) | [Vercel Hobby](https://vercel.com/docs/plans/hobby) | 4 CPU-hours and 1M calls a month, [300 seconds per request](https://vercel.com/docs/functions/limitations) |
| Database | [Neon Free](https://neon.com/pricing) | 1 GB, 100 compute hours a month, sleeps after 5 minutes idle |
| Recordings | [Neon Object Storage](https://neon.com/docs/storage/get-started) | 5 GB, same Neon project and sign-in, no card |
| Voice agent (`agent/`) | [LiveKit Cloud Build](https://livekit.com/pricing) | 1 agent, 5 calls at once, 1,000 agent minutes and $2.50 of AI credit a month |
| Sign-in | [Clerk development instance](https://clerk.com/docs/deployments/environments) | 100 users |

**What runs out first:** the $2.50 AI credit. We estimate about an hour of calls a month in total, less once reports and hints are counted. After that, [new requests fail](https://docs.livekit.io/deploy/admin/quotas-and-limits) until the 1st of the next month. Nothing is charged.

## Before you start

- Merge the API, recordings and agent image pull requests to `main`.
- Sign in to Vercel, Neon, LiveKit Cloud and Clerk. Vercel also needs access to this GitHub repository.
- Create a new `AGENT_API_KEY` with `openssl rand -hex 32`. The API and the agent need the same value.
- Keep every value out of git. This repository is public.
- Write addresses without a slash at the end.

## Environment variables

### API (Vercel project settings)

| Name | Where the value comes from |
| --- | --- |
| `DATABASE_URL` | Neon > Connect, **pooled** address (contains `-pooler`) |
| `CLERK_PUBLISHABLE_KEY` | Clerk > API keys |
| `CLERK_SECRET_KEY` | Clerk > API keys |
| `LIVEKIT_URL` | LiveKit Cloud > project settings |
| `LIVEKIT_API_KEY` | LiveKit Cloud > API keys |
| `LIVEKIT_API_SECRET` | LiveKit Cloud > API keys |
| `AGENT_API_KEY` | The key you created above |
| `CORS_ORIGINS` | The website address, added in step 6 |
| `RECORDINGS_BUCKET` | The bucket name from step 1 |
| `RECORDINGS_S3_ENDPOINT` | Neon `AWS_ENDPOINT_URL_S3` |
| `RECORDINGS_S3_REGION` | Neon `AWS_REGION` |
| `RECORDINGS_S3_ACCESS_KEY_ID` | Neon `AWS_ACCESS_KEY_ID` |
| `RECORDINGS_S3_SECRET_ACCESS_KEY` | Neon `AWS_SECRET_ACCESS_KEY` |
| `COACH_LLM_MODEL`, `HINT_LLM_MODEL` | Optional, leave out to use the defaults |

Set all five `RECORDINGS_` names. Do not set `NODE_ENV` or `PORT`.

### Voice agent (LiveKit secrets)

| Name | Where the value comes from |
| --- | --- |
| `AGENT_API_KEY` | Same value as the API |
| `API_URL` | The API address from step 3 |

LiveKit Cloud [adds its own three `LIVEKIT_` values](https://docs.livekit.io/deploy/agents/secrets).

### Website (Vercel project settings)

| Name | Where the value comes from |
| --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk > API keys |
| `CLERK_SECRET_KEY` | Clerk > API keys |
| `NEXT_PUBLIC_API_URL` | The API address from step 3 |

## Steps

### 1. Database and bucket (dashboard: Neon)

1. Create a project on the Free plan in **AWS US East 1 (N. Virginia)**. It is close to Vercel's default region and supports storage.
2. Open **Connect** and copy both database addresses: pooled for the API, direct for migrations.
3. Open **Object storage** > **New bucket**. Set access to **private**.
4. Open **Connect** > **Storage** > **Parameters only** and copy the four values.

### 2. Migrations (command line)

The API does not change the database on Vercel, so run this first. Paste the **direct** address when it waits; it is not shown or saved in shell history.

```bash
cd api
pnpm --ignore-workspace install
read -rs DATABASE_URL && export DATABASE_URL
pnpm db:migrate
unset DATABASE_URL
```

It should print `Migrations applied`.

### 3. API (dashboard: Vercel)

1. **Add New** > **Project**, import this repository, set **Root Directory** to `api`.
2. Add the API variables for **Production**, all except `CORS_ORIGINS`.
3. Deploy, then copy the production address.
4. Open `/health` on that address. Expect `"status":"ok"`, `"storage":"postgres"`, `"recordings":"bucket"`, and `"configured"` for the rest.

### 4. Voice agent (command line, with one browser approval)

Create `agent/.env.cloud` with the two agent variables. Git ignores it. Stop any local agent first: it uses the same name and would take calls from the cloud one.

```bash
brew install livekit-cli
lk cloud auth
lk project set-default "<project-name>"
cd agent
lk agent create --region us-east --secrets-file .env.cloud
lk agent status
```

Always pass `--secrets-file`. Without it, the tool offers to load `.env.local`, which points at your own computer. The command writes `agent/livekit.toml` with the project and agent ids. Keep it for later deploys.

### 5. Website (dashboard: Vercel)

1. Import the same repository again as a second project, with **Root Directory** set to `web`.
2. Add the website variables for **Production** and deploy.
3. Copy the production address.

`NEXT_PUBLIC_` values are fixed when the site is built, so redeploy after changing one.

### 6. Allowed origins (dashboard: Vercel)

Set `CORS_ORIGINS` in the API project to the website's production address, then **redeploy the API**. Preview addresses are not in this list, so previews cannot reach the API.

## Smoke test

1. `/health` on the API looks as described in step 3.
2. `/api/scenarios` on the API returns a list, and `/api/sessions` returns 401 when signed out.
3. Sign up on the website and complete onboarding.
4. Start a call. The first one may take [10 to 20 seconds](https://docs.livekit.io/deploy/admin/quotas-and-limits) to connect while the agent wakes.
5. Talk for a minute, end the call, and check that the transcript and report appear.
6. Play the recording back. Its files should be in the Neon bucket.
7. Delete a call and check that its files leave the bucket.
8. Optional: a call of about 18 minutes or more is saved in two parts. Checking this uses over a quarter of the month's AI credit.

If something fails, check the Vercel project's **Logs** (kept for 1 hour) and `lk agent logs`. Every API response has an `X-Request-Id`; search the logs for it, or for the session id, to follow one request.

## Later changes

- Merging to `main` redeploys the API and website. Run `pnpm db:migrate` **before** merging a change that adds a migration.
- The agent does not follow `main`. Run `lk agent deploy` from `agent/`.

## Roll back

| Part | How |
| --- | --- |
| Website or API | Vercel > project > **Instant Rollback**. Hobby can go back [one deployment only](https://vercel.com/docs/instant-rollback). Variables are not rolled back, and new merges stay offline until you promote a deployment. |
| Voice agent | Check out the last good commit and run `lk agent deploy` from `agent/`. `lk agent rollback` needs a paid plan. |
| Database | Neon > **Backup & Restore**, up to [6 hours back](https://neon.com/pricing). This replaces all newer data. |
| Recordings | No rollback. [Restoring the database does not restore the bucket](https://neon.com/docs/postgres/backup-restore/branch-restore). |

## Known gaps

- Deleting an account in Clerk does not delete its calls or recordings. Delete the calls in the app first.
- Neon calls a deletion a [soft delete](https://neon.com/docs/storage/s3-compatibility) and does not say when the bytes are erased.
- Request limits are counted in memory, so they reset when the API restarts.
- If Neon's 5 GB of monthly traffic runs out, the database stops until the next billing period.
