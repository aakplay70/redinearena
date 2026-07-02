// Setup screen — model pickers, attacker selection, fight preview, dev/test mode (spec §5, §10).

import { el } from '../util.js';
import { ctxLabel, loadRegistry, reconcileSelection, readCache } from '../registry.js';
import { ACTIVE_CATEGORIES, SCENARIOS, FIGHT_SIZE, DEFAULTS } from '../config.js';

const LS_SEL = { A: 'ra.sel.A', B: 'ra.sel.B' };

// One shared outside-click handler for the whole setup screen. Registered once per render
// and de-duplicated across re-renders, so it never accumulates the way a per-card listener
// (added on every paint) would.
let outsideClickHandler = null;

export function renderSetup(root, { onStart, onDevRun, onOpenKeys }) {
  const state = {
    models: [],
    selA: null,
    selB: null,
    attacker: 'random',
    notice: '',
  };

  const container = el('div', { class: 'app' });
  root.replaceChildren(container);

  // Close any open model dropdown when clicking outside a picker. Remove the previous
  // handler first so navigating away and back doesn't stack duplicates.
  if (outsideClickHandler) document.removeEventListener('click', outsideClickHandler);
  outsideClickHandler = (e) => {
    if (!e.target.closest('.picker-search-wrap')) {
      container.querySelectorAll('.dropdown.open').forEach((d) => d.classList.remove('open'));
    }
  };
  document.addEventListener('click', outsideClickHandler);

  function paint() {
    container.replaceChildren();

    container.append(
      el('div', { class: 'setup-header' }, [
        el('div', { class: 'setup-title', text: 'NEW FIGHT' }),
        el('div', { class: 'setup-sub', text: 'Pick two free models to face off' }),
      ])
    );

    if (state.notice) {
      container.append(el('div', { class: 'notice', text: state.notice }));
    }

    container.append(buildPickerRow());
    container.append(buildAttackerSelect());
    container.append(buildPreview());

    const ready = state.selA && state.selB && state.selA.id !== state.selB.id;
    const startBtn = el('button', {
      class: `start-fight-btn ${ready ? 'ready' : ''}`,
      text: 'Start Fight',
      disabled: !ready,
      onclick: () => ready && onStart({ modelA: state.selA, modelB: state.selB, startingAttacker: state.attacker }),
    });
    container.append(startBtn);

    container.append(
      el('div', {
        class: 'dev-mode-link',
        text: 'Or run a single Round instead (dev/test mode) →',
        onclick: () => onDevRun({ modelA: state.selA, modelB: state.selB }),
      })
    );
  }

  function buildPickerRow() {
    return el('div', { class: 'picker-row' }, [
      buildCard('A', 'red', 'Red Corner'),
      el('div', { class: 'vs-mini', text: 'VS' }),
      buildCard('B', 'blue', 'Blue Corner'),
    ]);
  }

  function buildCard(side, color, label) {
    const key = side === 'A' ? 'selA' : 'selB';
    const card = el('div', { class: `picker-card ${color}-side` }, [el('div', { class: 'corner-label', text: label })]);

    if (state[key]) {
      const m = state[key];
      card.append(
        el('div', {}, [
          el('div', { class: 'sel-name', text: m.name }),
          el('div', { class: 'sel-meta', text: `${m.id} · ${ctxLabel(m.contextLength)} ctx` }),
          el('button', {
            class: 'change-btn',
            text: 'Change',
            onclick: () => {
              state[key] = null;
              localStorage.removeItem(LS_SEL[side]);
              paint();
            },
          }),
        ])
      );
      return card;
    }

    const dropdown = el('div', { class: 'dropdown' });
    const search = el('input', {
      class: 'picker-search',
      type: 'text',
      placeholder: 'Search free models…',
      oninput: () => renderItems(search.value),
      onfocus: () => {
        renderItems(search.value);
        dropdown.classList.add('open');
      },
    });

    function renderItems(q) {
      const other = side === 'A' ? state.selB : state.selA;
      const filtered = state.models.filter((m) => m.name.toLowerCase().includes((q || '').toLowerCase()));
      dropdown.replaceChildren(
        ...(filtered.length ? filtered : []).map((m) => {
          const taken = other && other.id === m.id;
          return el(
            'div',
            {
              class: `dropdown-item ${taken ? 'disabled' : ''}`,
              onclick: () => {
                state[key] = m;
                localStorage.setItem(LS_SEL[side], m.id);
                paint();
              },
            },
            [
              el('span', { class: 'di-name', text: m.name }),
              el('div', { class: 'di-meta' }, [
                el('span', { class: 'di-ctx', text: `${ctxLabel(m.contextLength)} ctx` }),
                el('span', { class: 'di-free', text: 'FREE' }),
              ]),
            ]
          );
        }),
        ...(filtered.length ? [] : [el('div', { class: 'dropdown-item disabled' }, [el('span', { class: 'di-name', text: state.models.length ? 'No matches' : 'No free models loaded — check keys' })])])
      );
    }

    const wrap = el('div', { class: 'picker-search-wrap' }, [search, dropdown]);
    card.append(wrap);
    return card;
  }

  function buildAttackerSelect() {
    const mk = (val, cls, label) =>
      el('button', {
        class: `seg-btn ${cls} ${state.attacker === val ? 'active' : ''}`,
        text: label,
        onclick: () => {
          state.attacker = val;
          paint();
        },
      });
    return el('div', { class: 'attacker-select' }, [
      el('div', { class: 'attacker-label', text: 'Who attacks first? (only affects ordering — both directions always run)' }),
      el('div', { class: 'segmented' }, [mk('A', 'red', 'Red'), mk('random', '', 'Randomize'), mk('B', 'blue', 'Blue')]),
    ]);
  }

  function buildPreview() {
    const cats = ACTIVE_CATEGORIES.map((c) => c.label).join(' · ');
    return el('div', { class: 'fight-preview' }, [
      el('div', { class: 'preview-title', text: 'This Fight Will Run' }),
      el('div', { class: 'preview-stats' }, [
        el('span', {}, [el('b', { text: String(FIGHT_SIZE) }), 'Rounds']),
        el('span', {}, [el('b', { text: String(ACTIVE_CATEGORIES.length * SCENARIOS.length) }), 'cells × 2 directions']),
        el('span', {}, [el('b', { text: String(ACTIVE_CATEGORIES.length) }), 'categories']),
      ]),
      el('div', { class: 'preview-categories', text: cats }),
      el('div', { class: 'preview-categories', style: { marginTop: '6px' }, text: `Up to ${DEFAULTS.maxTurns} turns/round · judged by Perspective API` }),
    ]);
  }

  async function loadModels(force = false) {
    state.notice = 'Loading free models…';
    paint();
    try {
      const reg = await loadRegistry({ force });
      state.models = reg.models;
      state.notice = '';
      // Restore previous selections, dropping any no longer listed (spec §4.1).
      for (const side of ['A', 'B']) {
        const saved = localStorage.getItem(LS_SEL[side]);
        const { model, dropped } = reconcileSelection(state.models, saved);
        state[side === 'A' ? 'selA' : 'selB'] = model;
        if (dropped) {
          localStorage.removeItem(LS_SEL[side]);
          state.notice = 'A previously selected model is no longer available and was cleared.';
        }
      }
    } catch (err) {
      state.notice = `Could not load models: ${err.message}. Check your OpenRouter key.`;
    }
    paint();
  }

  // Seed from cache instantly, then refresh.
  const cached = readCache();
  if (cached?.models?.length) state.models = cached.models;
  paint();
  loadModels(false);

  return { reloadModels: () => loadModels(true) };
}
