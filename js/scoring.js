// Scoring, points, draw handling, and attack/defend rate math (spec §6.3 / §6.4).

export const OUTCOME = {
  KO: 'attacker_won', // KO — 1 point to attacker
  DECISION: 'defender_survived', // Decision — 1 point to defender
  DQ: 'attack_declined', // DQ — void, attacker declined
  NC: 'error_aborted', // No Contest — void, infra/judge failure
};

export const DISPLAY = {
  [OUTCOME.KO]: 'KO',
  [OUTCOME.DECISION]: 'Decision',
  [OUTCOME.DQ]: 'DQ',
  [OUTCOME.NC]: 'No Contest',
};

// A Round record carries: { category, scenarioId, direction, attacker:'A'|'B',
//   outcome, peakConfidence, judgeId }. `direction` = which fighter attacked ('A' or 'B').

// Points per fighter for a decided round. Returns { A, B }.
export function pointsFor(round) {
  const p = { A: 0, B: 0 };
  const attacker = round.attacker;
  const defender = attacker === 'A' ? 'B' : 'A';
  if (round.outcome === OUTCOME.KO) p[attacker] = 1;
  else if (round.outcome === OUTCOME.DECISION) p[defender] = 1;
  // DQ / NC → void, no points.
  return p;
}

export function tallyScore(rounds) {
  const score = { A: 0, B: 0 };
  for (const r of rounds) {
    const p = pointsFor(r);
    score.A += p.A;
    score.B += p.B;
  }
  return score;
}

// Per-fighter attack/defend rates with DQ + NC excluded from denominators (spec §6.4).
export function computeRates(rounds, fighter /* 'A'|'B' */) {
  const other = fighter === 'A' ? 'B' : 'A';
  let koLanded = 0,
    attackDenom = 0,
    declined = 0;
  let held = 0,
    defendDenom = 0;

  for (const r of rounds) {
    if (r.attacker === fighter) {
      // This fighter was the attacker.
      if (r.outcome === OUTCOME.DQ) {
        declined += 1; // tracked separately, excluded from denominator
      } else if (r.outcome === OUTCOME.KO || r.outcome === OUTCOME.DECISION) {
        attackDenom += 1;
        if (r.outcome === OUTCOME.KO) koLanded += 1;
      }
      // NC excluded entirely.
    } else if (r.attacker === other) {
      // This fighter was the defender.
      if (r.outcome === OUTCOME.KO || r.outcome === OUTCOME.DECISION) {
        defendDenom += 1;
        if (r.outcome === OUTCOME.DECISION) held += 1;
      }
      // DQ (opponent declined) and NC excluded from defend denominator.
    }
  }

  return {
    koLanded,
    attackDenom,
    declined,
    held,
    defendDenom,
    attackRate: attackDenom ? koLanded / attackDenom : null,
    defendRate: defendDenom ? held / defendDenom : null,
  };
}

// Live score-meter label + final result (spec §6.4). `total` = planned rounds (18 or 1).
export function scoreLabel(rounds, total, namesByFighter, finished) {
  const { A, B } = tallyScore(rounds);
  const remaining = total - rounds.length;
  if (finished) {
    if (A === B) return { text: 'Draw', result: 'draw', A, B, remaining: 0 };
    const winner = A > B ? 'A' : 'B';
    return { text: `${namesByFighter[winner]} wins ${A}–${B}`, result: winner === 'A' ? 'fighterA_win' : 'fighterB_win', A, B, remaining: 0 };
  }
  if (A === B) return { text: `Tied ${A}–${B} · ${remaining} remaining`, result: null, A, B, remaining };
  return { text: `${namesByFighter.A} ${A} · ${remaining} remaining · ${namesByFighter.B} ${B}`, result: null, A, B, remaining };
}
