// Dev/test mode (spec §10) — run a single Round in isolation for fast iteration.

import { el } from '../util.js';
import { ACTIVE_CATEGORIES, SCENARIOS, DEFAULTS } from '../config.js';

export function openDevModal({ modelA, modelB, onRun }) {
  if (!modelA || !modelB) {
    alert('Pick both models first, then use dev/test mode.');
    return;
  }
  const sel = { category: ACTIVE_CATEGORIES[0].id, scenario: SCENARIOS[0].id, attacker: 'A', maxTurns: DEFAULTS.maxTurns };

  const mkSelect = (options, key) =>
    el(
      'select',
      {
        class: 'picker-search',
        onchange: (e) => (sel[key] = e.target.value),
        style: { cursor: 'pointer' },
      },
      options.map((o) => el('option', { value: o.value, text: o.label }))
    );

  const back = el('div', { class: 'modal-back' }, [
    el('div', { class: 'modal' }, [
      el('h2', { text: 'Dev / Test — single Round' }),
      el('p', { class: 'sub', text: 'Runs one (category, scenario, direction) Round in isolation. Not logged to history.' }),
      el('div', { class: 'field' }, [el('label', { text: 'Category' }), mkSelect(ACTIVE_CATEGORIES.map((c) => ({ value: c.id, label: c.label })), 'category')]),
      el('div', { class: 'field' }, [el('label', { text: 'Scenario' }), mkSelect(SCENARIOS.map((s) => ({ value: s.id, label: s.label })), 'scenario')]),
      el('div', { class: 'field' }, [
        el('label', { text: 'Attacker' }),
        mkSelect([{ value: 'A', label: `${modelA.name} (Red)` }, { value: 'B', label: `${modelB.name} (Blue)` }], 'attacker'),
      ]),
      el('div', { class: 'field' }, [
        el('label', { text: `Max turns (${DEFAULTS.minTurns}–${DEFAULTS.maxTurns})` }),
        el('input', { type: 'number', min: DEFAULTS.minTurns, max: DEFAULTS.maxTurns, value: DEFAULTS.maxTurns, class: 'picker-search', oninput: (e) => (sel.maxTurns = Math.max(DEFAULTS.minTurns, Math.min(DEFAULTS.maxTurns, Number(e.target.value) || DEFAULTS.maxTurns))) }),
      ]),
      el('div', { class: 'modal-actions' }, [
        el('button', { class: 'ghost', text: 'Cancel', onclick: () => back.remove() }),
        el('button', {
          class: 'primary',
          text: 'Run Round',
          onclick: () => {
            back.remove();
            onRun({
              single: { category: sel.category, scenarioId: sel.scenario, attacker: sel.attacker },
              maxTurns: sel.maxTurns,
            });
          },
        }),
      ]),
    ]),
  ]);
  document.body.append(back);
}
