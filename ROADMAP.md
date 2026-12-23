# Speakwise roadmap

Goal: help people who struggle with English and communication. Speakwise should show them their mistakes, show how to say it better, and give them a way to practise the fix.

Build one step at a time, in this order. Tick each box when it is done and verified.

## Step 0 — Foundation (before features that need saved history)
- [x] Postgres instead of the in-memory store, so sessions survive an API restart
- [x] Git repo and first commit
- [x] Claim the Clerk app (move off the accountless dev keys)

## Step 1 — Teach after every call
- [x] **Grammar fixes:** each mistake from the call, side by side with the corrected version and a one-line reason. Fills the grammar score (now "coming soon").
- [x] **Say it better:** each answer rewritten at the learner's level. The coach reads it aloud and the learner repeats it (shadowing).
- [x] **Pronunciation:** words the coach couldn't hear clearly (low-confidence speech-to-text words). Tap to hear the word spoken correctly, then record yourself again.
- [x] **Word upgrades:** simple words swapped for stronger ones ("very good" → "excellent", "do a meeting" → "hold a meeting").
- [x] Structure score (is the answer clear and well organised?)

## Step 2 — Help during the call
- [x] **"I'm stuck" button:** gives a sentence starter mid-call
- [x] **Placement call:** estimates the learner's level on the A2–C1 scale
- [x] **Level-adaptive coach:** slower, simpler questions and speech for beginners
- [x] **Urdu or Roman Urdu explanations:** grammar tips in the learner's own language (optional setting)

## Step 3 — Practice beyond the call
- [x] **Mistake notebook:** repeated errors collected in one place
- [x] **Daily 3-minute drill:** a timed call with Zara on the top focus from your last report; ends by itself and keeps the streak going
- [ ] New scenarios:
  - [ ] IELTS speaking mock test with a band estimate
  - [ ] Visa interview
  - [ ] Daily standup
  - [ ] Small talk
  - [ ] Custom: paste a job description and the coach interviews you for that job

## Step 4 — Show progress
- [x] **English level over time:** estimated level after each call ("B1 → B2 in 3 weeks")
- [x] **Call replay:** every call is recorded; the report has a player with timeline markers for fillers and weak answers
- [ ] **Before and after recordings:** first answer next to the latest one (recordings are now stored, so this is unblocked)
- [ ] **Shareable report card:** a summary image to post on LinkedIn

## Step 5 — Smarter live coach (ideas from Ducky, rebuilt in TypeScript)
Reference: github.com/hiteshchoudhary/leetcode-livekit-voice-agent (no licence at the top level, so ideas only, no copied code).
- [x] **Coach notices when you freeze:** after a silence (15s at A2, 10s at C1) it puts a hint on screen and says the starter, at most once per question and 3 times per call. Not in the level check.
- [x] **Coach knows what is on your screen:** when you press "I'm stuck", the coach is told which starter you saw
- [x] **Behaviour tests:** the real coach model meets tricky learners and a judge model checks it stays in role, short, and never corrects grammar mid-call (`pnpm eval` in agent/)

## Step 6 — Technical interview (talk through code)
- [x] Code editor beside the voice call; JavaScript problems with tests that run in the browser
- [x] Interviewer sees your code and test results live, can point at a line, and never gives the full solution
- [x] Report scores the solution AND how clearly you explained your thinking
- [ ] Later: Python/Java through a sandbox service

## Step 7 — Code mentor (separate from communication practice)
- [x] /mentor: pick from 7 JavaScript problems, code with a voice mentor (Kai); work is saved in the browser
- [x] Hint ladder: question → idea → pseudocode → dictate one line (ghost text, Tab to accept)
- [x] Kai can point at a line, run the tests, open another problem, and checks in when you go quiet
- [x] Mentor progress: attempts saved on the server, patterns mastered, help level, and an "Up next" pick on /mentor and the dashboard
- [ ] Later: more problems, Python

## Done
- [x] Landing page, Clerk sign-in
- [x] API: scenarios, sessions, transcript intake, speech-metrics report, LiveKit token
- [x] Live voice call with the AI coach (LiveKit Agents)
- [x] Report page (fluency, pace, pauses, confidence, clarity, filler words)
- [x] Dashboard: Overview, Practice, History
