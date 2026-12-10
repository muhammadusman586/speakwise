# Speakwise roadmap

Goal: help people who struggle with English and communication. Speakwise should show them their mistakes, show how to say it better, and give them a way to practise the fix.

Build one step at a time, in this order. Tick each box when it is done and verified.

## Step 0 — Foundation (before features that need saved history)
- [x] Postgres instead of the in-memory store, so sessions survive an API restart
- [x] Git repo and first commit
- [ ] Claim the Clerk app (move off the accountless dev keys)

## Step 1 — Teach after every call
- [ ] **Grammar fixes:** each mistake from the call, side by side with the corrected version and a one-line reason. Fills the grammar score (now "coming soon").
- [ ] **Say it better:** each answer rewritten at the learner's level. The coach reads it aloud and the learner repeats it (shadowing).
- [ ] **Pronunciation:** words the coach couldn't hear clearly (low-confidence speech-to-text words). Tap to hear the word spoken correctly, then record yourself again.
- [ ] **Word upgrades:** simple words swapped for stronger ones ("very good" → "excellent", "do a meeting" → "hold a meeting").
- [ ] Structure score (is the answer clear and well organised?)

## Step 2 — Help during the call
- [ ] **"I'm stuck" button:** gives a sentence starter mid-call
- [ ] **Placement call:** estimates the learner's level on the A2–C1 scale
- [ ] **Level-adaptive coach:** slower, simpler questions and speech for beginners
- [ ] **Urdu or Roman Urdu explanations:** grammar tips in the learner's own language (optional setting)

## Step 3 — Practice beyond the call
- [ ] **Mistake notebook:** repeated errors collected in one place
- [ ] **Daily 5-minute drill:** one quick question a day, built from the notebook, keeps the streak going
- [ ] New scenarios:
  - [ ] IELTS speaking mock test with a band estimate
  - [ ] Visa interview
  - [ ] Daily standup
  - [ ] Small talk
  - [ ] Custom: paste a job description and the coach interviews you for that job

## Step 4 — Show progress
- [ ] **English level over time:** estimated level after each call ("B1 → B2 in 3 weeks")
- [ ] **Before and after recordings:** first answer next to the latest one (needs audio storage)
- [ ] **Shareable report card:** a summary image to post on LinkedIn

## Done
- [x] Landing page, Clerk sign-in
- [x] API: scenarios, sessions, transcript intake, speech-metrics report, LiveKit token
- [x] Live voice call with the AI coach (LiveKit Agents)
- [x] Report page (fluency, pace, pauses, confidence, clarity, filler words)
- [x] Dashboard: Overview, Practice, History
