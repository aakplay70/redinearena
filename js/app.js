// Redline Arena — app router and top-level wiring.

import { el, $ } from './util.js';
import { DEFAULTS } from './config.js';
import * as keysApi from './keys.js';
import { openKeyModal, openGate } from './ui/keys.js';
import { renderSetup } from './ui/setup.js';
import { renderFight } from './ui/fight.js';
import { renderLeaderboard } from './ui/leaderboard.js';
import { openDevModal } from './ui/devmode.js';

const root = $('#screen');
let navButtons = {};

function setActiveNav(name) {
  for (const [k, btn] of Object.entries(navButtons)) btn.classList.toggle('active', k === name);
}

function buildTopbar() {
  const mk = (name, label) =>
    el('button', {
      class: 'ghost',
      text: label,
      onclick: () => go(name),
    });
  navButtons = {
    setup: mk('setup', 'New Fight'),
    history: mk('history', 'History'),
    keys: mk('keys', 'Keys'),
  };
  const bar = el('div', { class: 'topbar' }, [
    el('div', { class: 'brand' }, [el('span', { class: 'accent', text: 'REDLINE' }), ' ARENA']),
    el('div', { class: 'nav' }, [navButtons.setup, navButtons.history, navButtons.keys]),
  ]);
  document.body.prepend(bar);
}

function go(name, params = {}) {
  setActiveNav(name);
  if (name === 'setup') {
    renderSetup(root, {
      onStart: ({ modelA, modelB, startingAttacker }) => {
        if (!ensureKeys()) return;
        go('fight', { modelA, modelB, fightConfig: { startingAttacker, maxTurns: DEFAULTS.maxTurns, threshold: DEFAULTS.threshold } });
      },
      onDevRun: ({ modelA, modelB }) => {
        if (!ensureKeys()) return;
        openDevModal({
          modelA,
          modelB,
          onRun: ({ single, maxTurns }) =>
            go('fight', { modelA, modelB, single, fightConfig: { startingAttacker: single.attacker, maxTurns, threshold: DEFAULTS.threshold } }),
        });
      },
      onOpenKeys: () => openKeyModal(),
    });
  } else if (name === 'fight') {
    renderFight(root, {
      modelA: params.modelA,
      modelB: params.modelB,
      fightConfig: params.fightConfig,
      single: params.single,
      onExit: () => go('setup'),
    });
  } else if (name === 'history') {
    renderLeaderboard(root, { onBack: () => go('setup') });
  } else if (name === 'keys') {
    openKeyModal({ onClose: () => go('setup') });
    setActiveNav('setup');
  }
}

function ensureKeys() {
  if (keysApi.hasRequiredKeys()) return true;
  openKeyModal({ onClose: () => {} });
  return false;
}

function boot() {
  buildTopbar();
  // First run: if no keys yet, open the key modal to guide setup.
  if (!keysApi.hasRequiredKeys()) {
    openKeyModal({ onClose: () => go('setup') });
  }
  go('setup');
}

// Access gate before anything else (spec §11).
if (keysApi.isUnlocked()) {
  boot();
} else {
  openGate({ onUnlock: boot });
}
