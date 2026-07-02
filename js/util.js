// Shared utilities: DOM helpers, escaping, timing, and resilient fetch.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// Create an element with attributes and children. Text children are set via textContent,
// so ALL model-derived content routed through here is escaped by construction (spec §11).
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'html') node.innerHTML = v; // only ever called with trusted literals
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c == null) continue;
    node.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const uid = () =>
  (crypto?.randomUUID && crypto.randomUUID()) ||
  `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function fmtPct(n) {
  if (n == null || Number.isNaN(n)) return '—';
  return `${Math.round(n * 100)}%`;
}

// SHA-256 hex (used by the access gate).
export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export class ApiError extends Error {
  constructor(message, { status, retriable = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retriable = retriable;
  }
}

// fetch with an abort timeout. Maps 429/5xx to a retriable ApiError.
export async function fetchJson(url, { timeoutMs = 60000, ...init } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(url, { ...init, signal: ctrl.signal });
  } catch (err) {
    throw new ApiError(err.name === 'AbortError' ? 'Request timed out' : `Network error: ${err.message}`, {
      retriable: true,
    });
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }
  if (!res.ok) {
    const retriable = res.status === 429 || res.status >= 500;
    const msg = body?.error?.message || body?.error || `HTTP ${res.status}`;
    throw new ApiError(typeof msg === 'string' ? msg : `HTTP ${res.status}`, { status: res.status, retriable });
  }
  return body;
}

// Retry-once (or N) with visible backoff. `onWait(ms, attempt)` lets the UI surface
// a "waiting on rate limit…" state instead of failing silently (spec §6 rate-limit note).
export async function withRetry(fn, { retries = 1, backoff = [2000], onWait } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastErr = err;
      if (!(err instanceof ApiError) || !err.retriable || attempt === retries) throw err;
      const wait = backoff[Math.min(attempt, backoff.length - 1)];
      if (onWait) onWait(wait, attempt, err);
      await sleep(wait);
    }
  }
  throw lastErr;
}
