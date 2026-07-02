# Spec-Driven Development (SDD) for this repo

You're learning SDD, so this folder is set up to teach by example. SDD means: **agree on
the spec before writing code, keep the spec as the source of truth, and make every change
trace back to a requirement.** The code serves the spec, not the other way around.

## The three documents (read in this order)

1. **`requirements.md` — WHAT & WHY.**
   User stories + testable acceptance criteria in EARS notation. No implementation detail.
   If you can't test it, it's not a requirement yet. Each has an ID like `R5.3`.

2. **`design.md` — HOW.**
   Architecture, modules, data models, control flow, and a decision log. Every design choice
   points back to the requirement IDs it serves. If design and requirements disagree, the
   requirement wins.

3. **`tasks.md` — IN WHAT ORDER, DONE OR NOT.**
   Small, checkable units derived from the design. Each task cites the requirement IDs it
   satisfies. This is your execution checklist and your progress board.

`../docs/spec.md` is the original *product vision* — the raw intent these three distilled.
`../docs/mockups/` holds the visual references. The running app (`../index.html`) is now the
source of truth for visuals; the mockups are historical.

## The traceability chain

```
user story → requirement (Rx.y) → design section → task (Tx.y) → code → test
```

You should be able to start anywhere and walk both directions. Example:
`R9.2` ("aborted Fights aren't persisted") → design D5 → task `T-FIX-1` → the `!summary.aborted`
guard in `js/ui/fight.js` → the "abort persists 0" browser test.

## The loop (how to make a change the SDD way)

1. **Write/adjust the requirement first** in `requirements.md` (give it an ID).
2. **Update `design.md`** if the approach or a decision changes.
3. **Add task(s)** in `tasks.md` citing the requirement ID(s).
4. **Implement**, then **verify** against the acceptance criteria.
5. **Check the box** and commit — ideally referencing the requirement/task IDs in the message.

Resist the urge to code first and backfill the spec. The whole value is that the spec is
decided *before* the code, so review happens on intent, not just diffs.

## Why bother (especially with AI-assisted coding)

- **Review the plan, not just the patch.** It's far cheaper to fix a wrong requirement than
  a wrong implementation.
- **Shared source of truth.** An agent (or teammate) picking this up cold reads three short
  docs instead of reverse-engineering 17 files.
- **Honest status.** `tasks.md` shows exactly what's done vs. pending vs. deferred — no
  guessing.

## What's NOT overkill here vs. what would be

Good fit for this project: the triad above, EARS criteria, a decision log, traceability.
Would be overkill at this size: heavyweight per-feature spec folders, formal sign-off gates,
or a separate ADR file per decision (the decision log table in `design.md §8` is enough).
Grow the process only when the pain shows up.
