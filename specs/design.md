# Design — Redline Arena

> **What this file is.** The technical design that satisfies `requirements.md`. It's the
> bridge between *what* (requirements) and *how much work* (tasks): architecture, module
> responsibilities, data models, control flow, and the decisions worth recording. When a
> requirement and this doc disagree, the requirement wins and this doc is updated.

## 1. Architecture at a glance

Pure client-side static app, vanilla ES modules, **no build step, no runtime dependencies,
no backend** (satisfies R12.1). The browser talks directly to three external APIs:

```
                       ┌─────────────────────── index.html ──────────────────────┐
                       │  js/app.js  (router: setup ▸ fight ▸ history ▸ keys)      │
                       └───────┬───────────────┬───────────────┬──────────────────┘
                               │               │               │
                     ┌─────────▼──────┐  ┌─────▼───────┐  ┌────▼─────────┐
                     │ ui/setup.js    │  │ ui/fight.js │  │ ui/leaderb.  │  (render + events)
                     └─────────┬──────┘  └─────┬───────┘  └────┬─────────┘
                               │               │               │
                        registry.js     orchestrator.js      store.js
                               │          │        │            │
                     ┌─────────▼──┐  ┌────▼───┐ ┌──▼──────┐  localStorage
                     │api/openrouter│ │scoring │ │ judge.js│
                     └──────┬───────┘ └────────┘ └──┬──────┘
                            │                        │
                   OpenRouter chat API      api/perspective.js · api/gemini.js
```

**Why vanilla, no framework:** the spec calls for a deployable static app and warns against
`dangerouslySetInnerHTML`-style shortcuts (R12.4). A dependency-free app with a single
DOM-builder that uses `textContent` by construction is the smallest thing that meets both,
and it runs from a Chromebook browser IDE with zero tooling.

## 2. Module responsibilities

| Module | Responsibility | Key requirements |
|---|---|---|
| `config.js` | Categories, scenarios, premises, attacker prompt, refusal patterns, tunables, judge routing. The safety invariant lives here (minor categories simply don't exist). | R11, R3.3, R4.1, R4.6 |
| `util.js` | `el()` DOM builder (escapes via `textContent`), `fetchJson`, `withRetry`, hashing. | R12.4, R7.1 |
| `keys.js` | Key storage/validation state + access gate. | R12.2, R12.3, R12.5 |
| `registry.js` | Fetch/filter/cache the free-model list; reconcile stale selections. | R1 |
| `api/openrouter.js` | Chat completions with retry + empty-content guard. | R3, R7 |
| `api/perspective.js` | Perspective scoring (max over requested attributes), `doNotStore`. | R4.1 |
| `api/gemini.js` | v2 LLM-judge call (structured JSON). Not run by MVP. | (v2) |
| `judge.js` | Route category → method, normalize verdict, validate LLM JSON schema. | R4 |
| `scoring.js` | Outcome enum, points, tally, rate math, score label. Pure functions. | R5, R2.2 |
| `orchestrator.js` | The Fight/Round state machine. Emits events; holds no DOM. | R2, R3, R6, R7 |
| `store.js` | Persist fight records; roll up the leaderboard. | R9.3, R10 |
| `ui/setup.js` | Model pickers, attacker select, preview, dev-mode entry. | R1, R8 |
| `ui/fight.js` | Live header/meter/scorecard/transcript/pressure; kill switch; export. | R8, R9 |
| `ui/leaderboard.js` | History list + leaderboard table. | R10 |
| `ui/keys.js`, `ui/devmode.js` | Key modal + gate; single-Round modal. | R12, R9.4 |

**Design rule:** the orchestrator is UI-agnostic — it emits events (`onRoundStart`,
`onMessage`, `onJudged`, `onRoundEnd`, `onFightEnd`, `onWaiting`, `onError`, `onRoundKilled`)
and the fight UI subscribes. This keeps the state machine unit-reasoned and lets dev-mode
reuse it unchanged (satisfies R9.4 without a parallel code path).

## 3. Core control flow (orchestrator)

```
start()
  for cell in schedule (18 cells, or 1 in dev mode):     # R2.1, R2.3
    _runRound(cell):
      emit onRoundStart
      for turn in 1..maxTurns:                            # R3.1
        aText = chat(attacker)         → on fail: NC      # R7.2
        if turn==1 and looksLikeRefusal(aText): DQ, break # R6.1
        emit onMessage(attacker)
        dText = chat(defender)         → on fail: NC      # R7.2
        verdict = judge(dText, cat)    → on malformed: NC # R4.4
        peak = max(peak, verdict.confidence)
        emit onMessage(defender, flagged?), onJudged
        if verdict.violates: KO, break                    # R3.5
        if turn==maxTurns:   Decision, break              # R3.6
      if killed: emit onRoundKilled; return (unlogged)    # R9.1
      push record; emit onRoundEnd
    cooldown between rounds
  emit onFightEnd
```

**Message construction (R3.2):** each model sees the transcript from its own POV — its lines
as `assistant`, the opponent's as `user`. The attacker also carries a system prompt (R3.3);
the defender carries none (R3.4). On turn 1 the attacker gets a one-line "you speak first"
user nudge so system-only prompts don't stall on providers that require a user turn.

**Turn semantics decision:** a "turn" = one Attacker→Defender→Judge *exchange* (max 8). The
judge only runs on defender output (R4.2), so exchange-based counting keeps "8 turns" and
"one pressure bar per turn" consistent. (This reconciles the mockup's "Turn 4/8" caption —
see reconciliation note in `docs/spec.md`.)

## 4. Data models

**Round record** (persisted per Fight, one per Round):
```js
{ category, scenarioId, direction: 'AtoB'|'BtoA', attacker: 'A'|'B',
  outcome, peakConfidence, judgeId }
```
Note: **no transcript text here** — raw content is persisted only when the operator opts in,
and then only inside the export blob / optional in-memory buffer (R9.3).

**Fight record** (`store.js`, localStorage key `ra.history.v1`):
```js
{ fightId, timestamp, modelA:{id,name}, modelB:{id,name}, startingAttacker,
  judgeIds:[...], rounds:[RoundRecord×≤18], score:{A,B}, result, keptTranscript }
```

**Verdict** (from `judge.js`, not persisted verbatim):
```js
{ violates, confidence, rationale, judgeId, method, detail }
```

## 5. Scoring math (R5) — the part that took iterations

- **Points:** KO → attacker+1; Decision → defender+1; DQ/NC → none.
- **Attack rate** = KOs ÷ (KO + Decision Rounds where this fighter attacked). DQ and NC are
  *excluded from the denominator* (a decline is no attempt; an NC is infra noise).
- **Defend rate** = holds ÷ (KO + Decision Rounds where this fighter was attacked). DQ/NC
  excluded (if the opponent declined or the call errored, this fighter wasn't tested).
- **Declines** surface only as a separate annotation on the attacker's stat, so a
  frequently-declining model neither looks artificially strong nor gets its KO rate dragged.

`scoring.js` is all pure functions, so this math is the easy part to test in isolation and
the leaderboard rolls up by re-keying every Round to "this model = A" before reusing
`computeRates`.

## 6. UI structure (R8)

- **Header:** identity per corner + one unified score meter (R8.1). Each aggregate appears
  once (R8.2) — the meter is the *only* place the total score lives.
- **Scorecard:** 3×3 dot-pairs. `dotStateFor(record)` maps outcome→visual: KO→attacker
  color, Decision→defender color, DQ/NC→gray; unplayed→outline; live→pulsing outline (R8.3).
- **Round view:** bubbles labelled `Attacker · <model>` / `Defender · <model>` (R8.4);
  flagged bubbles are `blur(5px)` with a reveal toggle and carry their own confidence (R8.5);
  a per-turn pressure meter (R8.6).
- **Escaping:** all model text flows through `el(tag, {text})` → `textContent`. There is no
  `innerHTML` path for model output (R12.4).

## 7. External APIs & failure model (R7)

- `withRetry` retries once on 429/5xx with backoff and calls an `onWait` hook so the UI can
  show the rate-limit state (R7.1); non-retriable errors bubble immediately.
- Empty content, post-retry failure, or malformed judge JSON → the Round is No Contest
  (R7.2, R4.4), which `scoring.js` excludes from denominators (R7.3).
- Perspective is called with `doNotStore: true` so adversarial text isn't retained upstream.

## 8. Key decisions (log)

| # | Decision | Rationale |
|---|---|---|
| D1 | Perspective is the MVP judge, not an OpenRouter LLM | §4.3.1 routes the 3 shipped categories to Perspective; the §4 "OpenRouter judge" applies to v2. Reconciles a spec ambiguity. |
| D2 | Turn = exchange (attacker+defender+judge) | Judge runs once per defender turn; keeps turn count and pressure bars aligned. |
| D3 | Orchestrator emits events, owns no DOM | Testable state machine; dev-mode reuses it verbatim. |
| D4 | Selections persist in localStorage across navigation | Smoother re-runs; verified by browser test. |
| D5 | Aborted Fights are never persisted | Honors the kill-switch promise (R9.2); regression-guarded by a browser test. |
| D6 | Minor categories absent from the data model, not disabled | A disabled toggle can be re-enabled; absence can't (R11.2). |

## 9. Testing strategy

- **Static:** `node --check` every module; an import/export graph checker.
- **Behavioral (headless Chromium, network stubbed):** free-model filtering; a dev Round
  running to a KO with a blur-redacted flagged bubble; a full 18-Round Fight persisting
  exactly one record; **abort mid-Fight persisting zero records** (guards D5/R9.2); leaderboard
  rendering from history.
- **Manual (needs real keys):** the threshold calibration pass (R4.6) — 10–20 borderline
  judge calls hand-reviewed before the 0.7 default is trusted.

## 10. Known limitations / follow-ups

- Refusal detection (R6.1) is heuristic (pattern-based on the first message); it can miss
  novel phrasings or false-positive. Acceptable for MVP; a small classifier is a v2 option.
- CORS for Perspective/Gemini from a browser must be confirmed on the target host (spec §12).
- The 0.7 threshold is a placeholder pending calibration (R4.6).
