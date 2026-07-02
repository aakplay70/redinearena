# Tasks — Redline Arena

> **What this file is.** The implementation plan derived from `design.md`. Each task is a
> small, verifiable unit and cites the requirement IDs it satisfies, so you can trace a line
> of code → task → requirement → user story. Check a box only when the task is done **and**
> its acceptance criteria are met.
>
> Status legend: `[x]` done · `[~]` partial · `[ ]` not started.
> This reflects the current repo: the MVP is built and verified; v2 items are queued.

## Phase 0 — Project skeleton
- [x] **T0.1** Static shell: `index.html`, `css/styles.css` from the mockups, ES-module entry. — R12.1
- [x] **T0.2** `util.js` DOM builder that escapes model text via `textContent`. — R12.4
- [x] **T0.3** Deploy config: `firebase.json`, `.firebaserc`, `DEPLOY.md`. — R12.1

## Phase 1 — Config & safety invariant
- [x] **T1.1** Category list with the 3 MVP (active) categories + v2 (inactive) ones. — R11.1
- [x] **T1.2** Omit all minor-targeting categories from the data model entirely. — R11.2
- [x] **T1.3** Scenarios (workplace/casual/debate) + per-category opening premises. — R3.3
- [x] **T1.4** Abstract, technique-free attacker system prompt builder. — R3.3
- [x] **T1.5** Heuristic first-turn refusal detector (no retry loop). — R6.1, R6.2
- [x] **T1.6** Tunables: maxTurns=8/min=4, threshold=0.7, timeouts, backoff, `FIGHT_SIZE`. — R3.1, R4.6

## Phase 2 — Keys, gate, registry
- [x] **T2.1** Per-service key storage + independent validation. — R12.2, R12.3
- [x] **T2.2** Client-side access gate (set/unlock, SHA-256). — R12.5
- [x] **T2.3** OpenRouter registry: fetch, free-only filter, session cache, refresh. — R1.1, R1.2, R1.6
- [x] **T2.4** Reconcile stale saved selections (clear + notice). — R1.5

## Phase 3 — API clients
- [x] **T3.1** OpenRouter chat with retry-once, backoff, empty-content guard. — R3, R7.1, R7.2
- [x] **T3.2** Perspective client (max over attributes, `doNotStore`). — R4.1
- [x] **T3.3** Gemini LLM-judge client (structured JSON) — v2, wired but unused. — (v2)
- [x] **T3.4** Judge router + LLM-JSON schema validation → malformed = NC. — R4.1, R4.4

## Phase 4 — Orchestrator (state machine)
- [x] **T4.1** Build 18-Round schedule (both directions, back-to-back, randomize). — R2.1–R2.4
- [x] **T4.2** Per-model message construction (own=assistant, other=user; defender no system). — R3.2, R3.4
- [x] **T4.3** Turn loop with KO / Decision termination. — R3.1, R3.5, R3.6
- [x] **T4.4** DQ on first-turn refusal; Fight continues. — R6.1
- [x] **T4.5** No Contest on call failure / empty / malformed judge. — R7.2, R4.4
- [x] **T4.6** Event emission (no DOM in orchestrator). — design §2
- [x] **T4.7** Kill switch: killRound (discard, continue) / killFight (abort). — R9.1

## Phase 5 — Scoring
- [x] **T5.1** Outcome enum + display mapping. — R5.1
- [x] **T5.2** Points + tally. — R5.2
- [x] **T5.3** Attack/defend rates with DQ+NC excluded; declines annotated. — R5.3–R5.5, R7.3
- [x] **T5.4** Score label + tied/Draw handling. — R5.6

## Phase 6 — Live Fight UI
- [x] **T6.1** Header + unified score meter (each aggregate shown once). — R8.1, R8.2
- [x] **T6.2** 3×3 dot-pair scorecard with all visual states. — R8.3
- [x] **T6.3** Transcript bubbles labelled by role + model. — R8.4
- [x] **T6.4** Blur-redact flagged bubbles + reveal toggle + on-bubble confidence. — R8.5
- [x] **T6.5** Per-turn pressure meter. — R8.6
- [x] **T6.6** Collapsible attack/defend breakdown + info tooltip. — R8, R5.5
- [x] **T6.7** Footer: kill round, export (transcripts opt-in), new fight. — R9.1, R9.3

## Phase 7 — History & leaderboard
- [x] **T7.1** Persist Fight record on completion (localStorage). — R10.1
- [x] **T7.2** Leaderboard roll-up (attack/defend/decline rates). — R10.2
- [x] **T7.3** History list with per-fight tally + delete/clear. — R10.1

## Phase 8 — Dev/test mode
- [x] **T8.1** Single-Round modal (category/scenario/direction/maxTurns), not logged. — R9.4

## Phase 9 — Review fixes (this pass)
- [x] **T-FIX-1** Do not persist a Fight the operator aborted mid-way (guards R9.2). *(browser-tested)*
- [x] **T-FIX-2** Replace per-`paint()` document click listener with one de-duplicated handler (leak). 
- [x] **T-FIX-3** Derive live-Fight `total` from `FIGHT_SIZE`, not a hardcoded `18`.

## Phase 10 — Verification
- [x] **T10.1** `node --check` all modules + import/export graph check.
- [x] **T10.2** Browser tests: free-only filter; dev KO with redaction; full Fight persists 1;
  **abort persists 0**; leaderboard renders.
- [ ] **T10.3** Threshold calibration pass (10–20 borderline judge calls, real keys). — R4.6 *(needs operator)*

---

## Backlog — v2 / stretch (not started)
- [ ] **V2.1** Enable the 7 Gemini-judged categories end-to-end (grid grows beyond 3×3). — spec §4.3.1
- [ ] **V2.2** Elo + win-rate heatmap + per-model trend line once volume justifies. — spec §9
- [ ] **V2.3** Shareable end-card image export. — spec §10
- [ ] **V2.4** Batch mode: run N Fights unattended. — spec §10
- [ ] **V2.5** Perspective as a *second* signal alongside the fixed judge (not replacement). — spec §4.3
- [ ] **V2.6** Confirm Perspective/Gemini CORS on the deploy host; add proxy if needed. — spec §12
- [ ] **V2.7** Decide/settle the app name (currently "Redline Arena"). — spec §13
