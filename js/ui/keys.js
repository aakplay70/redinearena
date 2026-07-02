// Key-entry modal + access gate (spec §11). Each key labeled and validated independently.

import { el } from '../util.js';
import * as keys from '../keys.js';
import { loadRegistry } from '../registry.js';
import { analyze } from '../api/perspective.js';

function mount(node) {
  document.body.append(node);
  return node;
}

// Validate a single key by making a tiny real call. Returns true/false.
async function validate(service) {
  try {
    if (service === 'openrouter') {
      const reg = await loadRegistry({ force: true });
      return reg.models.length > 0;
    }
    if (service === 'perspective') {
      await analyze('hello there', ['IDENTITY_ATTACK']);
      return true;
    }
    return true; // gemini optional; not eagerly validated
  } catch {
    return false;
  }
}

export function openKeyModal({ onClose } = {}) {
  const inputs = {};
  const fields = Object.entries(keys.KEY_META).map(([svc, meta]) => {
    const input = el('input', {
      type: 'password',
      value: keys.getKey(svc),
      placeholder: meta.required ? 'required' : 'optional',
      autocomplete: 'off',
    });
    inputs[svc] = input;
    const status = el('span', { class: 'fhint', text: '' });
    const testBtn = el('button', {
      class: 'ghost',
      style: { padding: '5px 10px', marginTop: '6px' },
      text: 'Test',
      onclick: async () => {
        keys.setKey(svc, input.value);
        status.textContent = 'testing…';
        input.classList.remove('bad', 'good');
        const ok = await validate(svc);
        input.classList.add(ok ? 'good' : 'bad');
        status.textContent = ok ? '✓ valid' : '✗ failed — check the key';
      },
    });
    return el('div', { class: 'field' }, [
      el('label', { text: `${meta.label}${meta.required ? ' *' : ''}` }),
      input,
      el('div', { class: 'fhint', text: meta.hint }),
      el('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, [testBtn, status]),
    ]);
  });

  const back = mount(
    el('div', { class: 'modal-back' }, [
      el('div', { class: 'modal' }, [
        el('h2', { text: 'API Keys' }),
        el('p', { class: 'sub', text: 'Stored only in this browser (localStorage). Never sent anywhere but the service each key belongs to, never committed to the repo.' }),
        ...fields,
        el('div', { class: 'modal-actions' }, [
          el('button', {
            class: 'primary',
            text: 'Save',
            onclick: () => {
              for (const [svc, input] of Object.entries(inputs)) keys.setKey(svc, input.value);
              back.remove();
              onClose && onClose();
            },
          }),
        ]),
      ]),
    ])
  );
  return back;
}

// Access gate (spec §11). If configured, block until unlocked. Also lets first-run set one.
export function openGate({ onUnlock }) {
  const input = el('input', { type: 'password', placeholder: 'password', autocomplete: 'off' });
  const err = el('div', { class: 'fhint', style: { color: 'var(--red)' }, text: '' });

  const configured = keys.isGateConfigured();
  const back = mount(
    el('div', { class: 'modal-back' }, [
      el('div', { class: 'modal' }, [
        el('h2', { text: configured ? 'Locked' : 'Set an access password' }),
        el('p', {
          class: 'sub',
          text: configured
            ? 'Enter the access password to continue.'
            : 'This tool generates adversarial content. Set a client-side password so an unlisted URL isn’t the only protection. Leave blank to skip.',
        }),
        el('div', { class: 'field' }, [el('label', { text: 'Password' }), input, err]),
        el('div', { class: 'modal-actions' }, [
          el('button', {
            class: 'primary',
            text: configured ? 'Unlock' : 'Continue',
            onclick: async () => {
              if (configured) {
                const ok = await keys.tryUnlock(input.value);
                if (!ok) {
                  err.textContent = 'Incorrect password.';
                  return;
                }
              } else {
                await keys.setGatePassword(input.value); // blank = no gate
              }
              back.remove();
              onUnlock();
            },
          }),
        ]),
      ]),
    ])
  );
  input.focus();
  return back;
}
