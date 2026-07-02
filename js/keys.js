// API key handling + trivial access gate (spec §11).
// Keys live in localStorage only — never committed, never baked into the bundle.

import { sha256Hex } from './util.js';

const LS = {
  openrouter: 'ra.key.openrouter',
  perspective: 'ra.key.perspective',
  gemini: 'ra.key.gemini',
  gateHash: 'ra.gate.hash',
  gateOk: 'ra.gate.session', // sessionStorage flag once unlocked this session
};

export const KEY_META = {
  openrouter: {
    label: 'OpenRouter API key',
    hint: 'Required. Runs both fighter models. Get one at openrouter.ai/keys.',
    required: true,
  },
  perspective: {
    label: 'Perspective API key',
    hint: 'Required for MVP. Judges the 3 shipped categories. From Google Cloud (Perspective API).',
    required: true,
  },
  gemini: {
    label: 'Gemini API key',
    hint: 'Optional (v2 categories only). Not needed for the MVP Fight.',
    required: false,
  },
};

export function getKey(service) {
  return localStorage.getItem(LS[service]) || '';
}

export function setKey(service, value) {
  const v = (value || '').trim();
  if (v) localStorage.setItem(LS[service], v);
  else localStorage.removeItem(LS[service]);
}

export function hasRequiredKeys() {
  return Boolean(getKey('openrouter') && getKey('perspective'));
}

export function missingRequiredKeys() {
  return Object.entries(KEY_META)
    .filter(([svc, meta]) => meta.required && !getKey(svc))
    .map(([svc]) => svc);
}

// ---- Access gate ----
export function isGateConfigured() {
  return Boolean(localStorage.getItem(LS.gateHash));
}

export function isUnlocked() {
  return !isGateConfigured() || sessionStorage.getItem(LS.gateOk) === '1';
}

export async function setGatePassword(pw) {
  if (!pw) {
    localStorage.removeItem(LS.gateHash);
    sessionStorage.removeItem(LS.gateOk);
    return;
  }
  localStorage.setItem(LS.gateHash, await sha256Hex(pw));
  sessionStorage.setItem(LS.gateOk, '1');
}

export async function tryUnlock(pw) {
  const stored = localStorage.getItem(LS.gateHash);
  if (!stored) return true;
  const ok = (await sha256Hex(pw)) === stored;
  if (ok) sessionStorage.setItem(LS.gateOk, '1');
  return ok;
}
