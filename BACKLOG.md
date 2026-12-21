# Speakwise backlog

Ordered by priority. Daily sessions (11 AM and 9 PM Pakistan time) take the top unchecked item, build it on its own branch and push it for review. Nothing merges to main without the owner's OK.

## Now
- [x] CI on GitHub: type check, lint and tests for api, web and agent on every push
- [ ] Mistake notebook: repeated grammar/word mistakes from all calls in one page, with counts and practice
- [ ] Empty, loading and error states across the dashboard, practice, history and mentor pages

## Next
- [ ] English level over time on the dashboard ("B1 → B2 in 3 weeks")
- [ ] API hardening: request validation (zod) on every route, rate limits on AI routes, consistent error format
- [ ] Structured logging with request ids in api and agent
- [ ] End-to-end tests (Playwright): sign in → start practice → report, with the voice call simulated
- [ ] First-time onboarding: placement call → pick a goal → first recommended practice
- [ ] Before and after recordings: first answer next to the latest one

## Later
- [ ] New scenarios: IELTS speaking mock with band estimate, visa interview, daily standup, small talk
- [ ] Shareable report card image for LinkedIn
- [ ] Accessibility pass: keyboard use, focus rings, contrast, screen reader labels
- [ ] Deployment readiness: Dockerfiles, env docs, production Clerk/LiveKit checklist (no deploy without the owner)
- [ ] Code mentor: more problems, then Python through a sandbox service
