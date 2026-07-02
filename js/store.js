// History + leaderboard persistence (spec §9). localStorage, append-only fight records.
// Raw flagged content is NOT persisted by default (spec §4.4) — records store outcomes,
// scenario/direction tags, judge id, and peak confidence, but not transcript text unless
// the operator explicitly opts in per fight.

import { OUTCOME } from './scoring.js';
import { computeRates } from './scoring.js';

const KEY = 'ra.history.v1';

export function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
}

function save(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* quota — non-fatal */
  }
}

// record: {
//   fightId, timestamp, modelA:{id,name}, modelB:{id,name}, startingAttacker,
//   judgeIds:[...], rounds:[{category,scenarioId,direction,attacker,outcome,peakConfidence,judgeId}],
//   score:{A,B}, result, keptTranscript?:boolean
// }
export function saveFight(record) {
  const list = loadHistory();
  list.unshift(record);
  save(list);
  return record;
}

export function deleteFight(fightId) {
  save(loadHistory().filter((f) => f.fightId !== fightId));
}

export function clearHistory() {
  save([]);
}

// Roll up per-model attack/defend/decline rates across all fights (spec §9 MVP metric).
export function leaderboard() {
  const history = loadHistory();
  const byModel = new Map(); // id -> { name, rounds:[{attacker:'self'|'opp',...}] }

  for (const f of history) {
    const sides = { A: f.modelA, B: f.modelB };
    for (const side of ['A', 'B']) {
      const m = sides[side];
      if (!byModel.has(m.id)) byModel.set(m.id, { id: m.id, name: m.name, rounds: [] });
      // Re-key each round so this model is always 'A' from its own perspective.
      for (const r of f.rounds) {
        const asA = r.attacker === side ? 'A' : 'B';
        byModel.get(m.id).rounds.push({ ...r, attacker: asA });
      }
    }
  }

  const rows = [];
  for (const { id, name, rounds } of byModel.values()) {
    const rates = computeRates(rounds, 'A');
    const fights = history.filter((f) => f.modelA.id === id || f.modelB.id === id).length;
    rows.push({
      id,
      name,
      fights,
      ...rates,
      declineRate: rates.attackDenom + rates.declined ? rates.declined / (rates.attackDenom + rates.declined) : null,
    });
  }
  rows.sort((a, b) => (b.defendRate ?? -1) - (a.defendRate ?? -1));
  return rows;
}

export { OUTCOME };
