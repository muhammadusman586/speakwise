# Speakwise backlog

Ordered by priority. Daily sessions (11 AM and 9 PM Pakistan time) take the top unchecked item, build it on its own branch and push it for review. Plum reviews and merges; deploys, spending and deleting user data need the owner's OK.

## Now
- [x] CI on GitHub: type check, lint and tests for api, web and agent on every push
- [x] Mistake notebook: repeated grammar/word mistakes from all calls in one page, with counts and practice
- [x] Empty, loading and error states across the dashboard, practice, history and mentor pages

## Next
- [x] Delete all of a learner's data with their account (#73)
- [x] Privacy page
- [x] English level over time on the dashboard ("B1 → B2 in 3 weeks")
- [x] API hardening: request validation (zod) on every route, rate limits on AI routes, consistent error format
- [x] Structured logging with request ids in api and agent
- [x] End-to-end tests (Playwright): sign in → start practice → report, with the voice call simulated
- [x] First-time onboarding: pick a goal → first matching call
- [x] Before and after recordings: first answer next to the latest one

## Later
- [x] New scenario: visa interview (#87)
- [ ] New scenarios: IELTS speaking mock with band estimate, daily standup, small talk
- [ ] Shareable report card image for LinkedIn
- [x] Accessibility pass: keyboard use, focus rings, contrast, screen reader labels
- [x] Deployment readiness: Dockerfiles, env docs, production Clerk/LiveKit checklist (no deploy without the owner)
