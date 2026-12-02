// ==========================================================================
// Event-time slider with play button, shared by Steps 2 and 3.
// Reads and writes store.k. Built on <input type="range"> so arrow keys,
// Home/End and screen readers work.
//
//   import { mountSlider } from "./slider.js";
//   mountSlider(el, { compact: false });
// ==========================================================================
import { K_MIN, K_MAX, kLabel, calendarLabel, CRISES } from "./config.js";
import { store } from "./state.js";

const STEP_MS = 400;
let uid = 0;

export function mountSlider(el, { compact = false } = {}) {
  const id = `k-slider-${++uid}`;
  const ticks = [];
  for (let k = K_MIN; k <= K_MAX; k++) {
    const major = k % 4 === 0;
    ticks.push(`<span class="tick${major ? " major" : ""}" style="--p:${(k - K_MIN) / (K_MAX - K_MIN)}">` +
      (major ? `<span class="tick-label">${kLabel(k)}</span>` : "") + `</span>`);
  }
  el.classList.add("k-slider");
  if (compact) el.classList.add("compact");
  el.innerHTML = `
    <div class="k-readout" aria-hidden="true">
      <span class="k-main">Quarters since recession began: <b class="k-val"></b></span>
      <span class="k-cal">
        <span class="k-c08"><span class="sw" style="background:${CRISES["2008"].color}"></span>2008 recession: <b></b></span>
        <span class="k-ccv"><span class="sw" style="background:${CRISES.covid.color}"></span>COVID-19: <b></b></span>
      </span>
    </div>
    <div class="k-row">
      <button type="button" class="play" aria-label="Play: step through the quarters up to +20">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="icon" d="M8 5v14l11-7z"/></svg>
      </button>
      <div class="k-track">
        <input type="range" id="${id}" min="${K_MIN}" max="${K_MAX}" step="1"
          aria-label="Quarters since recession began">
        <div class="k-ticks" aria-hidden="true">${ticks.join("")}</div>
      </div>
    </div>`;

  // the slider is sticky; publish its height so other sticky pieces (Step 3 side bar) sit below it
  const host = el.closest(".step") || document.documentElement;
  new ResizeObserver(() => { if (el.offsetHeight) host.style.setProperty("--slider-h", `${el.offsetHeight}px`); })
    .observe(el);

  const input = el.querySelector("input");
  const play = el.querySelector(".play");
  const icon = el.querySelector(".icon");
  const vOut = el.querySelector(".k-val");
  const c08 = el.querySelector(".k-c08 b");
  const ccv = el.querySelector(".k-ccv b");
  let timer = null;

  function render(k) {
    input.value = k;
    input.style.setProperty("--fill", (k - K_MIN) / (K_MAX - K_MIN));
    vOut.textContent = kLabel(k);
    c08.textContent = calendarLabel("2008", k);
    ccv.textContent = calendarLabel("covid", k);
    input.setAttribute("aria-valuetext",
      `Quarter ${kLabel(k)}: ${calendarLabel("2008", k)} for the 2008 recession, ` +
      `${calendarLabel("covid", k)} for COVID-19`);
  }

  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
    icon.setAttribute("d", "M8 5v14l11-7z");
    play.setAttribute("aria-label", "Play: step through the quarters up to +20");
    el.classList.remove("playing");
  }
  function start() {
    if (store.get().k >= K_MAX) store.set({ k: K_MIN });   // at the end: replay from the start
    icon.setAttribute("d", "M6 5h4v14H6zM14 5h4v14h-4z");
    play.setAttribute("aria-label", "Pause");
    el.classList.add("playing");
    timer = setInterval(() => {
      const k = store.get().k;
      if (k >= K_MAX) return stop();
      store.set({ k: k + 1 });
      if (k + 1 >= K_MAX) stop();
    }, STEP_MS);
  }

  play.addEventListener("click", () => (timer ? stop() : start()));
  input.addEventListener("input", () => { stop(); store.set({ k: +input.value }); });
  input.addEventListener("keydown", () => stop());

  const off = store.subscribe((s, changed) => {
    if (changed.has("k")) render(s.k);
    if (changed.has("step")) stop();
  });
  render(store.get().k);
  return { stop, destroy: () => { stop(); off(); } };
}
