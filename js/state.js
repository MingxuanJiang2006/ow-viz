// ==========================================================================
// Tiny pub/sub store shared by every step.
//   state: { step: 1|2|3, selectedCMA: "535" | null, k: -16..20, hoverCMA }
// Usage:
//   import { store } from "./state.js";
//   store.get().k
//   store.set({ k: 6 })
//   const off = store.subscribe((state, changed) => { if (changed.has("k")) ... });
// The URL hash mirrors step / selectedCMA / k so views are shareable (#step=2&cma=535&k=6).
// ==========================================================================
import { K_MIN, K_MAX, K_DEFAULT } from "./config.js";

const listeners = new Set();
let state = { step: 1, selectedCMA: null, k: K_DEFAULT, hoverCMA: null };

function clampK(k) {
  return Math.max(K_MIN, Math.min(K_MAX, Math.round(+k)));
}

export const store = {
  get: () => state,

  set(patch) {
    const next = { ...state, ...patch };
    if ("k" in patch) next.k = clampK(patch.k);
    const changed = new Set(Object.keys(patch).filter((key) => next[key] !== state[key]));
    if (!changed.size) return;
    state = next;
    for (const fn of listeners) fn(state, changed);
  },

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

// ---- URL hash sync --------------------------------------------------------
export function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const patch = {};
  if (p.has("step")) patch.step = Math.max(1, Math.min(3, +p.get("step") || 1));
  if (p.has("cma")) patch.selectedCMA = p.get("cma") || null;
  if (p.has("k") && !Number.isNaN(+p.get("k"))) patch.k = clampK(p.get("k"));
  return patch;
}

export function writeHash(s = state, { push = false } = {}) {
  const p = new URLSearchParams();
  p.set("step", s.step);
  if (s.step > 1) {
    p.set("k", s.k);
    if (s.selectedCMA) p.set("cma", s.selectedCMA);
  }
  const h = "#" + p.toString();
  if (h === location.hash) return;
  if (push) history.pushState(null, "", h);
  else history.replaceState(null, "", h);
}
