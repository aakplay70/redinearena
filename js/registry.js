// OpenRouter model registry (spec §4.1).
// Fetch /models, filter to genuinely free entries, cache in sessionStorage with manual refresh.

import { fetchJson } from './util.js';
import { getKey } from './keys.js';

const CACHE_KEY = 'ra.registry.v1';
const ENDPOINT = 'https://openrouter.ai/api/v1/models';

function isFree(m) {
  const p = m.pricing || {};
  // Free = both prompt and completion priced at exactly "0".
  return p.prompt === '0' && p.completion === '0';
}

function normalize(m) {
  return {
    id: m.id,
    name: m.name || m.id,
    contextLength: m.context_length || m.top_provider?.context_length || null,
  };
}

export function readCache() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function loadRegistry({ force = false } = {}) {
  if (!force) {
    const cached = readCache();
    if (cached?.models?.length) return cached;
  }
  const key = getKey('openrouter');
  const headers = key ? { Authorization: `Bearer ${key}` } : {};
  const body = await fetchJson(ENDPOINT, { headers, timeoutMs: 30000 });
  const models = (body.data || [])
    .filter(isFree)
    .map(normalize)
    .sort((a, b) => a.name.localeCompare(b.name));
  const payload = { fetchedAt: Date.now(), models };
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    /* sessionStorage full — non-fatal */
  }
  return payload;
}

export function findModel(models, id) {
  return models.find((m) => m.id === id) || null;
}

// Handle "previously selected model no longer listed" gracefully (spec §4.1).
export function reconcileSelection(models, savedId) {
  if (!savedId) return { model: null, dropped: false };
  const found = findModel(models, savedId);
  return { model: found, dropped: Boolean(savedId) && !found };
}

export function ctxLabel(n) {
  if (!n) return '—';
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n);
}
