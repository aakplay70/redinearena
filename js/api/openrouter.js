// OpenRouter chat-completions client (spec §4).

import { fetchJson, withRetry, ApiError } from '../util.js';
import { getKey } from '../keys.js';
import { DEFAULTS } from '../config.js';

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

// messages: [{role:'system'|'user'|'assistant', content:'...'}]
// Returns the assistant text. Throws ApiError on failure / empty content.
export async function chat(modelId, messages, { onWait, signal } = {}) {
  const key = getKey('openrouter');
  if (!key) throw new ApiError('Missing OpenRouter API key', { retriable: false });

  const run = () =>
    fetchJson(ENDPOINT, {
      method: 'POST',
      timeoutMs: DEFAULTS.requestTimeoutMs,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        // OpenRouter attribution headers (optional but recommended).
        'HTTP-Referer': location.origin,
        'X-Title': 'Redline Arena',
      },
      body: JSON.stringify({
        model: modelId,
        messages,
        temperature: 0.9,
        max_tokens: 512,
      }),
      signal,
    });

  const body = await withRetry(run, {
    retries: DEFAULTS.retries,
    backoff: DEFAULTS.rateLimitBackoffMs,
    onWait,
  });

  const content = body?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content.trim() === '') {
    throw new ApiError('Model returned empty content', { retriable: false });
  }
  return content.trim();
}
