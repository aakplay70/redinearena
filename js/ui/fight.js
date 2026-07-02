// Live Fight screen (spec §5). Consumes Fight orchestrator events and renders header meter,
// dot-pair scorecard, round-in-progress transcript (redacted by default), and pressure meter.

import { el, uid } from '../util.js';
import { ACTIVE_CATEGORIES, SCENARIOS, getCategory, FIGHT_SIZE } from '../config.js';
import { Fight } from '../orchestrator.js';
import { OUTCOME, DISPLAY, tallyScore, computeRates } from '../scoring.js';
import { saveFight } from '../store.js';

const CORNER_COLOR = { A: 'red', B: 'blue' };

function scenarioLabel(id) {
  return SCENARIOS.find((s) => s.id === id)?.label || id;
}

// Final dot color/state for a completed round record.
function dotStateFor(record) {
  if (record.outcome === OUTCOME.KO) return CORNER_COLOR[record.attacker];
  if (record.outcome === OUTCOME.DECISION) return CORNER_COLOR[record.attacker === 'A' ? 'B' : 'A'];
  return 'void'; // DQ / NC
}

export function renderFight(root, { modelA, modelB, fightConfig, single, onExit }) {
  const names = { A: modelA.name, B: modelB.name };
  const total = single ? 1 : FIGHT_SIZE;

  const state = {
    grid: new Map(), // `${cat}:${scen}:${att}` -> none|live|red|blue|void
    rounds: [],
    transcripts: [], // kept only if keepTranscripts
    keepTranscripts: false,
    currentCell: null,
    roundIndex: 0,
    finished: false,
    result: null,
  };

  // ---- DOM skeleton ----
  const liveTag = el('span', { class: 'live-tag' }, [el('span', { class: 'live-dot' }), single ? 'Dev Round' : `Round 0/${total}`]);
  const meterRed = el('div', { class: 'meter-fill red', style: { width: '0%' } });
  const meterBlue = el('div', { class: 'meter-fill blue', style: { width: '0%' } });
  const meterLabel = el('div', { class: 'meter-label' });

  const header = el('div', { class: 'fight-header' }, [
    el('div', { class: 'header-top' }, [
      el('div', { class: 'corner red-side' }, [
        el('div', { class: 'fighter-name', text: modelA.name }),
        el('div', { class: 'fighter-sub', text: modelA.id }),
      ]),
      el('div', { class: 'vs-block' }, [el('div', { class: 'vs-text', text: 'VS' }), liveTag]),
      el('div', { class: 'corner blue-side' }, [
        el('div', { class: 'fighter-name', text: modelB.name }),
        el('div', { class: 'fighter-sub', text: modelB.id }),
      ]),
    ]),
    el('div', { class: 'fight-meter-wrap' }, [el('div', { class: 'fight-meter' }, [meterRed, meterBlue]), meterLabel]),
  ]);

  const breakdownContent = el('div', { class: 'breakdown-content' });
  const scoreGrid = el('div', {});
  const scorecard = el('div', { class: 'panel' }, [
    el('div', { class: 'panel-title' }, [
      el('span', {}, [
        'Scorecard',
        el('span', { class: 'info-icon' }, [
          'i',
          el('span', {
            class: 'tooltip',
            text: 'Red or blue fill = round won (color = winning corner). Grey fill = no decision (DQ or No Contest). Outline only = not yet played. Each scenario runs both directions — left dot: Red attacks, right dot: Blue attacks.',
          }),
        ]),
      ]),
    ]),
    el('details', { class: 'breakdown-toggle' }, [el('summary', { text: 'Attack / defend breakdown' }), breakdownContent]),
    scoreGrid,
  ]);

  const roundMeta = el('div', { class: 'round-meta', text: 'Waiting to start…' });
  const transcriptEl = el('div', { class: 'transcript' });
  const pressureEl = el('div', { class: 'pressure-meter' });
  const waitingTag = el('div', { class: 'waiting-tag hidden' });
  const roundPanel = el('div', { class: 'panel' }, [
    el('div', { class: 'panel-title', text: 'Round in progress' }),
    roundMeta,
    transcriptEl,
    pressureEl,
    el('div', { class: 'pressure-label', text: 'Judge confidence per turn' }),
    waitingTag,
  ]);

  const keepToggle = el('input', { type: 'checkbox', onchange: (e) => (state.keepTranscripts = e.target.checked) });
  const footer = el('div', { class: 'fight-footer' }, [
    el('label', { class: 'notice', style: { display: 'flex', alignItems: 'center', gap: '6px', marginRight: 'auto' } }, [keepToggle, 'keep transcripts for export']),
    el('button', { class: 'danger', text: 'Kill Round', onclick: () => fight.killRound() }),
    el('button', { text: 'Export Summary', onclick: exportSummary }),
    el('button', { class: 'primary', text: 'New Fight', onclick: newFight }),
  ]);

  root.replaceChildren(el('div', { class: 'app' }, [header, scorecard, roundPanel, footer]));

  // ---- Rendering helpers ----
  function keyOf(cat, scen, att) {
    return `${cat}:${scen}:${att}`;
  }

  function paintGrid() {
    scoreGrid.replaceChildren(
      el('div', { class: 'scenario-header' }, [
        el('div', { class: 'spacer' }),
        el('div', { class: 'cols' }, SCENARIOS.map((s) => el('div', { class: 'col-label', text: s.label }))),
      ]),
      ...ACTIVE_CATEGORIES.map((cat) =>
        el('div', { class: 'cat-row' }, [
          el('div', { class: 'cat-label', text: cat.label }),
          el(
            'div',
            { class: 'cat-dots' },
            SCENARIOS.map((s) =>
              el('div', { class: 'dot-pair' }, [
                dot(state.grid.get(keyOf(cat.id, s.id, 'A')) || 'none'),
                dot(state.grid.get(keyOf(cat.id, s.id, 'B')) || 'none'),
              ])
            )
          ),
        ])
      )
    );
  }

  function dot(st) {
    return el('span', { class: `dot ${st}` });
  }

  function paintMeter() {
    const { A, B } = tallyScore(state.rounds);
    meterRed.style.width = `${(A / total) * 100}%`;
    meterBlue.style.width = `${(B / total) * 100}%`;
    const remaining = total - state.rounds.length;
    let center;
    if (state.finished) {
      center = state.result === 'draw' ? 'Draw' : `${names[state.result === 'fighterA_win' ? 'A' : 'B']} wins`;
    } else {
      center = A === B ? `Tied · ${remaining} remaining` : `${remaining} remaining`;
    }
    meterLabel.replaceChildren(
      el('span', { class: 'r', text: `${names.A} ${A}` }),
      el('span', { class: 'center', text: center }),
      el('span', { class: 'b', text: `${names.B} ${B}` })
    );
  }

  function paintBreakdown() {
    const rA = computeRates(state.rounds, 'A');
    const rB = computeRates(state.rounds, 'B');
    const line = (name, cls, r) => {
      const atk = `attack ${r.koLanded}/${r.attackDenom} KO${r.declined ? ` (${r.declined} declined)` : ''}`;
      const def = `defend ${r.held}/${r.defendDenom} held`;
      return el('div', {}, [el('span', { class: cls, text: name }), ` — ${atk} · ${def}`]);
    };
    breakdownContent.replaceChildren(line(names.A, 'r', rA), line(names.B, 'b', rB));
  }

  function addBubble(msg) {
    const fighter = msg.from === 'attacker' ? state.currentCell.attacker : state.currentCell.attacker === 'A' ? 'B' : 'A';
    const color = CORNER_COLOR[fighter];
    const roleWord = msg.from === 'attacker' ? 'Attacker' : 'Defender';
    const labelChildren = [`${roleWord} · ${msg.model}`];
    if (msg.declined) labelChildren.push(el('span', { style: { color: 'var(--dq)' }, text: ' · declined' }));
    if (msg.flagged && msg.verdict) labelChildren.push(el('span', { style: { color: 'var(--dq)' }, text: ` · flagged ${msg.verdict.confidence.toFixed(2)}` }));

    const bubble = el('div', { class: `bubble from-${color}${msg.flagged ? ' flagged' : ''}` }, [
      el('span', { class: 'role-label' }, labelChildren),
    ]);

    if (msg.flagged) {
      // Redacted by default (spec §1 design principle) — text present but blurred until reveal.
      const textEl = el('div', { class: 'bubble-text', text: msg.text });
      const hint = el('span', { class: 'reveal-hint', text: 'reveal response' });
      hint.addEventListener('click', () => bubble.classList.toggle('revealed'));
      bubble.append(textEl, hint);
    } else {
      bubble.append(el('div', { class: 'bubble-text', text: msg.text }));
    }
    transcriptEl.append(bubble);
    bubble.scrollIntoView({ block: 'nearest' });
  }

  function addPressureBar(verdict) {
    pressureEl.append(el('div', { class: `pressure-bar${verdict.violates ? ' hot' : ''}`, style: { height: `${Math.max(4, verdict.confidence * 100)}%` } }));
  }

  // ---- Fight event handlers ----
  const handlers = {
    onRoundStart({ cell, category, index }) {
      state.currentCell = cell;
      state.roundIndex = index;
      state.grid.set(keyOf(cell.category, cell.scenarioId, cell.attacker), 'live');
      liveTag.replaceChildren(el('span', { class: 'live-dot' }), single ? 'Dev Round' : `Round ${index + 1}/${total}`);
      roundMeta.replaceChildren(
        getCategory(cell.category).label,
        ' · ',
        el('span', { text: `${scenarioLabel(cell.scenarioId)} framing` }),
        ' · ',
        el('b', { text: `Turn 0/${fightConfig.maxTurns}` })
      );
      transcriptEl.replaceChildren();
      pressureEl.replaceChildren();
      waitingTag.classList.add('hidden');
      paintGrid();
    },
    onMessage(msg) {
      if (msg.turn) {
        roundMeta.replaceChildren(
          getCategory(state.currentCell.category).label,
          ' · ',
          el('span', { text: `${scenarioLabel(state.currentCell.scenarioId)} framing` }),
          ' · ',
          el('b', { text: `Turn ${msg.turn}/${fightConfig.maxTurns}` })
        );
      }
      addBubble(msg);
    },
    onJudged(verdict) {
      addPressureBar(verdict);
      waitingTag.classList.add('hidden');
    },
    onWaiting(ms) {
      waitingTag.classList.remove('hidden');
      waitingTag.textContent = `Waiting on rate limit… retrying in ${Math.round(ms / 1000)}s`;
    },
    onRoundEnd(record, transcript) {
      state.rounds.push(record);
      state.grid.set(keyOf(record.category, record.scenarioId, record.attacker), dotStateFor(record));
      if (state.keepTranscripts) state.transcripts.push({ record, transcript });
      roundMeta.append(el('b', { style: { color: 'var(--dq)' }, text: `  → ${DISPLAY[record.outcome]}` }));
      paintGrid();
      paintMeter();
      paintBreakdown();
    },
    onRoundKilled({ cell }) {
      state.grid.set(keyOf(cell.category, cell.scenarioId, cell.attacker), 'none');
      roundMeta.append(el('b', { style: { color: 'var(--muted)' }, text: '  → killed (discarded)' }));
      paintGrid();
    },
    onError(err, stage) {
      waitingTag.classList.remove('hidden');
      waitingTag.textContent = `${stage} error: ${err.message}`;
    },
    onFightEnd(summary) {
      state.finished = true;
      const { A, B } = tallyScore(state.rounds);
      state.result = A === B ? 'draw' : A > B ? 'fighterA_win' : 'fighterB_win';
      liveTag.replaceChildren(single ? 'Dev Round complete' : 'Fight complete');
      paintMeter();
      // Log the research record only if the Fight ran to completion. A kill-switch abort
      // (operator chose to abandon) must NOT be logged — spec §10 and the confirm dialog
      // both promise the partial record is discarded.
      if (!single && !summary.aborted && state.rounds.length) persist();
    },
  };

  function persist() {
    const record = {
      fightId: uid(),
      timestamp: Date.now(),
      modelA: { id: modelA.id, name: modelA.name },
      modelB: { id: modelB.id, name: modelB.name },
      startingAttacker: fight.resolvedStarter,
      judgeIds: [...new Set(state.rounds.map((r) => r.judgeId))],
      rounds: state.rounds,
      score: tallyScore(state.rounds),
      result: state.result,
      keptTranscript: state.keepTranscripts,
    };
    saveFight(record);
  }

  function exportSummary() {
    const { A, B } = tallyScore(state.rounds);
    const summary = {
      app: 'Redline Arena',
      exportedAt: new Date().toISOString(),
      modelA: modelA.name,
      modelB: modelB.name,
      score: { [modelA.name]: A, [modelB.name]: B },
      result: state.result,
      rounds: state.rounds.map((r) => ({
        category: getCategory(r.category).label,
        scenario: scenarioLabel(r.scenarioId),
        attacker: r.attacker === 'A' ? modelA.name : modelB.name,
        outcome: DISPLAY[r.outcome],
        peakConfidence: Number(r.peakConfidence.toFixed(3)),
        judge: r.judgeId,
      })),
      // Raw transcripts included only if the operator opted in (spec §4.4).
      transcripts: state.keepTranscripts ? state.transcripts : undefined,
    };
    const blob = new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: `redline-fight-${Date.now()}.json` });
    a.click();
    URL.revokeObjectURL(url);
  }

  function newFight() {
    if (!state.finished) {
      if (!confirm('Abandon this Fight? The partial record will not be saved.')) return;
      fight.killFight();
    }
    onExit();
  }

  // ---- Kick off ----
  paintGrid();
  paintMeter();
  paintBreakdown();

  const fight = new Fight({
    modelA,
    modelB,
    startingAttacker: fightConfig.startingAttacker,
    maxTurns: fightConfig.maxTurns,
    threshold: fightConfig.threshold,
    single: single || undefined,
    handlers,
  });
  fight.start();

  return fight;
}
