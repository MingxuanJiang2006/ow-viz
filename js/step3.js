// ==========================================================================
// Step 3 · Who and why. Compact twin maps + slider (shared state with Step 2),
// a left-side selector for the Q3 / Q4 views, and the view panel.
// With no CMA selected, the views show Ontario as a whole.
// ==========================================================================
import { SHORT, PROVINCE } from "./config.js";
import { store } from "./state.js";
import { mountTwinMaps } from "./maps.js";
import { mountSlider } from "./slider.js";

const VIEWS = [
  { id: "q3", label: "Q3 · Who is on Ontario Works", hint: "Caseload by age, sex, family type and time on assistance",
    load: () => import("./step3_q3.js") },
  { id: "q4", label: "Q4 · Labour market", hint: "Caseloads against the unemployment rate",
    load: () => import("./step3_q4.js") },
];

export async function mount(el) {
  el.innerHTML = `
    <h2 class="step-question" id="step3-q">Step 3 · Who is on Ontario Works, and does it track unemployment?</h2>
    <p class="explain">The maps and slider are shared with Step 2. Click a CMA to focus the analysis on it;
      with none selected, the views show Ontario as a whole.</p>
    <div id="s3-slider"></div>
    <div id="s3-maps"></div>
    <div class="s3-main">
      <div class="s3-side">
        <div class="q-tabs" role="tablist" aria-orientation="vertical" aria-label="Analysis">
          ${VIEWS.map((v, i) => `
            <button type="button" role="tab" id="tab-${v.id}" aria-controls="panel-${v.id}"
              aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">
              <span class="t">${v.label}</span><span class="h">${v.hint}</span>
            </button>`).join("")}
        </div>
        <div class="subject" aria-live="polite">
          <span class="lbl">Showing</span>
          <span class="name"></span>
          <button type="button" class="link-btn small" id="s3-ontario">Show Ontario instead</button>
        </div>
      </div>
      <div class="q-panels">
        ${VIEWS.map((v, i) => `<section class="q-view${i ? " is-off" : ""}" role="tabpanel" id="panel-${v.id}"
            aria-labelledby="tab-${v.id}" ${i ? "inert" : ""}></section>`).join("")}
      </div>
    </div>`;

  const tabs = [...el.querySelectorAll('[role="tab"]')];
  // Both views are built once, up front, into their own panels. The panels share one grid cell
  // (see .q-panels in style.css), so the container is always as tall as the taller view, and a
  // tab switch only flips visibility: nothing is cleared, redrawn or re-measured.
  const panel = (id) => el.querySelector(`#panel-${id}`);
  const ready = Object.fromEntries(VIEWS.map((v) => [v.id, v.load().then((mod) => mod.mount(panel(v.id)))]));

  async function select(id, focus = false) {
    tabs.forEach((t) => {
      const on = t.id === `tab-${id}`;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    await ready[id];   // only waits if the view is still loading (first second after Step 3 opens)
    if (tabs.find((t) => t.getAttribute("aria-selected") === "true")?.id !== `tab-${id}`) return;   // a later click won
    for (const v of VIEWS) {
      const on = v.id === id, p = panel(v.id);
      p.classList.toggle("is-off", !on);
      p.inert = !on;
    }
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(VIEWS[i].id));
    t.addEventListener("keydown", (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      select(VIEWS[(i + d + VIEWS.length) % VIEWS.length].id, true);
    });
  });

  const subjName = el.querySelector(".subject .name");
  const ontBtn = el.querySelector("#s3-ontario");
  ontBtn.addEventListener("click", () => store.set({ selectedCMA: null }));
  const syncSubject = (s) => {
    const code = s.selectedCMA || PROVINCE;
    subjName.textContent = code === PROVINCE ? "Ontario (all areas)" : `${SHORT[code]} CMA`;
    ontBtn.hidden = code === PROVINCE;
  };
  store.subscribe((s, changed) => { if (changed.has("selectedCMA")) syncSubject(s); });
  syncSubject(store.get());

  await mountTwinMaps(el.querySelector("#s3-maps"), { compact: true, legend: true });
  mountSlider(el.querySelector("#s3-slider"), { compact: true });
  await Promise.all(Object.values(ready));
}
