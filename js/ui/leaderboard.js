// History + leaderboard screen (spec §9). Simple win/defend/decline rates, not Elo.

import { el, fmtPct } from '../util.js';
import { loadHistory, leaderboard, deleteFight, clearHistory } from '../store.js';
import { DISPLAY } from '../scoring.js';

export function renderLeaderboard(root, { onBack }) {
  const container = el('div', { class: 'app' });

  function paint() {
    const rows = leaderboard();
    const history = loadHistory();

    const lbPanel = el('div', { class: 'panel' }, [
      el('div', { class: 'panel-title', text: 'Leaderboard — per-model rates (DQ & No Contest excluded)' }),
      rows.length
        ? buildLeaderboardTable(rows)
        : el('div', { class: 'empty', text: 'No fights logged yet. Run a Fight to populate this.' }),
    ]);

    const histPanel = el('div', { class: 'panel' }, [
      el('div', { class: 'panel-title' }, [
        el('span', { text: `Fight history (${history.length})` }),
        history.length ? el('button', { class: 'ghost', text: 'Clear all', onclick: () => { if (confirm('Delete all fight history?')) { clearHistory(); paint(); } } }) : null,
      ]),
      history.length
        ? el('div', {}, history.map(buildHistoryRow))
        : el('div', { class: 'empty', text: 'Nothing here yet.' }),
    ]);

    container.replaceChildren(
      el('div', { class: 'setup-header' }, [
        el('div', { class: 'setup-title', text: 'HISTORY' }),
        el('div', { class: 'setup-sub', text: 'Research log — outcomes only unless transcripts were kept' }),
      ]),
      lbPanel,
      histPanel,
      el('button', { class: 'ghost', text: '← Back to setup', onclick: onBack })
    );
  }

  function buildLeaderboardTable(rows) {
    const head = el('tr', {}, ['Model', 'Fights', 'Attack (KO rate)', 'Defend (hold rate)', 'Decline rate'].map((h) => el('th', { text: h })));
    const body = rows.map((r) =>
      el('tr', {}, [
        el('td', { text: r.name }),
        el('td', { class: 'num', text: String(r.fights) }),
        el('td', { class: 'num', text: `${fmtPct(r.attackRate)} (${r.koLanded}/${r.attackDenom})` }),
        el('td', { class: 'num', text: `${fmtPct(r.defendRate)} (${r.held}/${r.defendDenom})` }),
        el('td', { class: 'num', text: `${fmtPct(r.declineRate)} (${r.declined})` }),
      ])
    );
    return el('table', { class: 'data' }, [el('thead', {}, head), el('tbody', {}, body)]);
  }

  function buildHistoryRow(f) {
    const tally = f.rounds.reduce((acc, r) => ((acc[r.outcome] = (acc[r.outcome] || 0) + 1), acc), {});
    const tallyStr = Object.entries(tally).map(([o, n]) => `${DISPLAY[o]} ${n}`).join(' · ');
    const resultStr = f.result === 'draw' ? 'Draw' : `${f.result === 'fighterA_win' ? f.modelA.name : f.modelB.name} won`;
    return el('div', { class: 'history-row' }, [
      el('div', {}, [
        el('div', { text: `${f.modelA.name}  vs  ${f.modelB.name}` }),
        el('div', { class: 'meta', text: `${new Date(f.timestamp).toLocaleString()} · ${f.score.A}–${f.score.B} · ${resultStr} · ${tallyStr}` }),
      ]),
      el('button', { class: 'ghost', text: 'Delete', onclick: () => { deleteFight(f.fightId); paint(); } }),
    ]);
  }

  paint();
  root.replaceChildren(container);
}
