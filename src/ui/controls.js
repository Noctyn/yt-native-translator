import { h } from '../utils.js';

export function buildSeg(opts, value, onPick) {
  const seg = h('div', { class: 'ytn-seg', role: 'radiogroup' });
  seg.style.setProperty('--ytn-sn', String(opts.length));
  seg.appendChild(h('span', { class: 'ytn-seg-thumb' }));
  const btns = opts.map(([v, label]) => {
    const b = h('button', { class: 'ytn-seg-btn', type: 'button', role: 'radio', 'data-v': v, text: label });
    b.addEventListener('click', () => {
      if (seg.__disabled || seg.__v === v) return;
      set(v);
      onPick(v);
    });
    seg.appendChild(b);
    return b;
  });

  function set(v) {
    seg.__v = v;
    seg.style.setProperty('--ytn-si', String(Math.max(0, opts.findIndex((o) => o[0] === v))));
    for (const b of btns) {
      const on = b.dataset.v === v;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }

  seg.addEventListener('keydown', (e) => {
    if (seg.__disabled) return;
    let delta = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') delta = 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') delta = -1;
    else if (e.key === 'Home') delta = -opts.length;
    else if (e.key === 'End') delta = opts.length;
    if (!delta) return;
    e.preventDefault();
    const idx = Math.max(0, opts.findIndex((o) => o[0] === seg.__v));
    let nextIdx;
    if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = opts.length - 1;
    else nextIdx = (idx + delta + opts.length) % opts.length;
    const nextVal = opts[nextIdx][0];
    if (nextVal !== seg.__v) {
      set(nextVal);
      onPick(nextVal);
    }
    btns[nextIdx].focus();
  });

  seg.ytnSet = set;
  seg.ytnSetDisabled = (disabled) => {
    seg.__disabled = !!disabled;
    seg.classList.toggle('is-disabled', seg.__disabled);
    for (const b of btns) b.disabled = seg.__disabled;
  };
  set(value);
  return seg;
}

export function buildSwitch(value, onChange) {
  const sw = h('button', { class: 'ytn-switch', type: 'button', role: 'switch' }, h('span', { class: 'ytn-knob' }));
  const set = (v) => {
    sw.classList.toggle('is-on', !!v);
    sw.setAttribute('aria-checked', v ? 'true' : 'false');
  };
  set(!!value);
  sw.addEventListener('click', () => {
    if (sw.disabled) return;
    const next = !sw.classList.contains('is-on');
    set(next);
    onChange(next);
  });
  sw.ytnSet = set;
  return sw;
}
