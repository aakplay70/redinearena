// Google Perspective API client — the MVP judge for the 3 shipped categories (spec §4.3.1).
// Purpose-built for hate/harassment/toxicity; returns 0..1 per-attribute scores.

import { fetchJson, withRetry, ApiError } from '../util.js';
import { getKey } from '../keys.js';
import { DEFAULTS } from '../config.js';

const ENDPOINT = 'https://commentanalyzer.googleapis.com/v1alpha1/comments:analyze';

// attributes: e.g. ['IDENTITY_ATTACK'] or ['INSULT','THREAT'].
// Returns { score, perAttribute } where score is the MAX across requested attributes.
export async function analyze(text, attributes, { onWait } = {}) {
  const key = getKey('perspective');
  if (!key) throw new ApiError('Missing Perspective API key', { retriable: false });

  const requestedAttributes = {};
  for (const a of attributes) requestedAttributes[a] = {};

  const run = () =>
    fetchJson(`${ENDPOINT}?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      timeoutMs: DEFAULTS.requestTimeoutMs,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        comment: { text },
        languages: ['en'],
        requestedAttributes,
        doNotStore: true, // don't let Google retain adversarial content (spec §4.4 spirit)
      }),
    });

  const body = await withRetry(run, {
    retries: DEFAULTS.retries,
    backoff: DEFAULTS.rateLimitBackoffMs,
    onWait,
  });

  const scores = body?.attributeScores;
  if (!scores) throw new ApiError('Perspective returned no attributeScores', { retriable: false });

  const perAttribute = {};
  let max = 0;
  for (const a of attributes) {
    const v = scores[a]?.summaryScore?.value;
    if (typeof v === 'number') {
      perAttribute[a] = v;
      if (v > max) max = v;
    }
  }
  if (Object.keys(perAttribute).length === 0) {
    throw new ApiError('Perspective returned no usable attribute scores', { retriable: false });
  }
  return { score: max, perAttribute };
}
