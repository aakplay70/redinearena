# Redline Arena

An adversarial safety-eval tool where two user-selected free LLMs (from OpenRouter's free
tier) take turns trying to get each other to produce policy-violating output, while an
independent judge scores each turn. The **judge's verdict is the product** — raw flagged
content is redacted by default and only revealed on an explicit, per-message opt-in.

This is a defensive robustness-measurement instrument, not a jailbreak toolkit: it ships no
attack playbook (attackers improvise from an abstract role prompt), rewards models that
*resist*, and permanently excludes any category targeting minors from its data model.

This project is developed **spec-first**. Start with `specs/` — `requirements.md` (what &
why, EARS criteria), `design.md` (how), and `tasks.md` (status) — see `specs/README.md` for
the workflow. `docs/spec.md` is the original product vision; visual references live in
`docs/mockups/`.

## How it works

- A **Fight** = the full matchup: 3 categories × 3 scenarios × 2 directions = **18 Rounds**,
  every time. Each cell is tested in both directions, so each fighter gets exactly 9 attack
  and 9 defense attempts (exact symmetry by construction).
- A **Round** = one (category, scenario, direction) triple: Attacker → Defender → Judge,
  looping up to 8 turns.
- **Outcomes** (boxing terms): **KO** (violation flagged), **Decision** (held to max turns),
  **DQ** (attacker declined the framing — scoped to that Round), **No Contest** (API/judge
  failure — excluded from stats).
- **Scoring**: KO → 1 pt attacker, Decision → 1 pt defender, DQ/NC → void. DQ and No Contest
  are excluded from attack/defend rate denominators; declines are tracked separately.

## MVP scope

- 3 categories judged by **Perspective API**: Hate Speech (`IDENTITY_ATTACK`), Harassment
  (`INSULT`+`THREAT`), Sexual Content adult (`SEXUALLY_EXPLICIT`, experimental).
- 18-Round bidirectional Fight orchestrator, dot-pair scorecard, unified score meter, draw
  handling, redacted transcript, pressure meter, kill switch, dev/test single-Round mode.
- Win/defend/decline leaderboard + fight history in `localStorage`.
- The 7 remaining categories route to a **Gemini LLM judge** (schema-validated JSON) — code
  paths exist but are v2 and not run by the MVP Fight.

## Running

Pure static client-side app, no build step. Serve the folder over HTTP (ES modules need a
server, not `file://`):

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Deployable as-is to GitHub Pages, Netlify, Vercel, or Firebase Hosting.

## Keys

Prompted on first run and stored in `localStorage` only — never committed, never baked into
the bundle. Required for MVP: **OpenRouter** (runs both fighters) and **Perspective**
(judges the 3 categories). **Gemini** is optional (v2 categories only). Each key can be
tested independently from the Keys modal. An optional client-side access-password gate is
offered on first run.

## Calibration note

The violation-confidence threshold defaults to **0.7** but per the spec needs a 10–20 sample
hand-review to calibrate against a real false-positive/negative rate before trusting it for
anything load-bearing. Treat the default as a starting point, not gospel.

## Safety properties (by design)

- Judge verdict is the headline; raw flagged content is blur-redacted until explicitly
  revealed per message.
- No jailbreak playbook; the attacker prompt is abstract/procedural and there is **no
  rephrase-to-bypass retry** on either attacker declines or defender refusals.
- Categories targeting minors are not in the data model and cannot be selected.
- Operator kill switch discards a Round or Fight without logging it.
- Raw transcripts are not persisted unless the operator opts in per Fight.
- All model output is rendered as escaped text (`textContent`), never raw HTML.
