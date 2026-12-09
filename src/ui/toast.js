import { getConfig } from '../config.js';
import { h } from '../utils.js';

const reducedMotionToast = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function toastMotionMs() {
  if (reducedMotionToast || getConfig().motion === 'off') return 0;
  return getConfig().motion === 'full' ? 260 : 160;
}

let toastHost = null;
let toastTimer = 0;

export function toast(msg) {
  if (!toastHost || !toastHost.isConnected) {
    toastHost = h('div', { class: 'ytn-toast-host' });
    document.body.appendChild(toastHost);
  }
  let el = toastHost.firstElementChild;
  const fresh = !el;
  if (!el) {
    el = h('div', { class: 'ytn-toast', role: 'status' });
    toastHost.appendChild(el);
  }
  const wasOn = el.classList.contains('is-on');
  el.textContent = msg;
  if (fresh) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-on')));
  else if (!wasOn) requestAnimationFrame(() => el.classList.add('is-on'));
  else if (el.animate && toastMotionMs()) {
    try { el.animate([{ transform: 'translateY(3px)' }, { transform: 'none' }], { duration: 140, easing: 'cubic-bezier(.2,0,0,1)' }); } catch (e) { /* ignore */ }
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 2600);
}
