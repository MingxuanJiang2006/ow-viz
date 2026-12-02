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
// The hash is the only place step / k / cma live: nothing is kept in localStorage,
// so the bare URL always opens Step 1 with the defaults, and a shared link opens
// exactly the state it names (keys it leaves out fall back to the defaults).
export function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const k = p.has("k") && p.get("k") !== "" && !Number.isNaN(+p.get("k")) ? clampK(p.get("k")) : K_DEFAULT;
  return {
    step: Math.max(1, Math.min(3, Math.round(+p.get("step")) || 1)),
    selectedCMA: p.get("cma") || null,
    k,
  };
}

export function writeHash(s = state, { push = false } = {}) {
  // Step 1 has no k or CMA, so it keeps the bare URL
  let url = location.pathname + location.search;
  if (s.step > 1) {
    const p = new URLSearchParams();
    p.set("step", s.step);
    p.set("k", s.k);
    if (s.selectedCMA) p.set("cma", s.selectedCMA);
    url += "#" + p.toString();
  }
  if (url === location.pathname + location.search + location.hash) return;
  if (push) history.pushState(null, "", url);
  else history.replaceState(null, "", url);
}
