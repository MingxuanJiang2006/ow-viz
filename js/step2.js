// ==========================================================================
// Step 2 · Regions: twin maps + legend + event-time slider + trend chart.
// All pieces talk through store {k, selectedCMA, hoverCMA}, which Step 3 reuses.
// ==========================================================================
import { SHORT } from "./config.js";
import { loadCore } from "./data.js";
import { store } from "./state.js";
import { mountTwinMaps } from "./maps.js";
import { mountSlider } from "./slider.js";
import { mountTrendChart } from "./trendChart.js";

export async function mount(el) {
  const data = await loadCore();
  el.innerHTML = `
    <h2 class="step-question" id="step2-q">Step 2 · Compare the two recessions across 15 Ontario CMAs</h2>
    <div class="step-head">
      <p class="explain grow">Each CMA is coloured by its caseload's % change from its own pre-recession level at the
        quarter chosen on the slider. Hover a CMA for both values; click it, or pick it from the list, to see its trends.</p>
      <label class="cma-picker">CMA
        <select id="s2-cma"><option value="">Choose a CMA…</option>
          ${data.cmas.map((c) => `<option value="${c.code}">${c.name}</option>`).join("")}
        </select>
      </label>
    </div>
    <div id="s2-slider"></div>
    <div class="s2-grid">
      <div id="s2-maps"></div>
      <div id="s2-trend"></div>
    </div>
    <div class="btn-row">
      <span class="spacer"></span>
      <button type="button" class="btn" id="s2-next">Continue to who and why →</button>
    </div>`;

  const pick = el.querySelector("#s2-cma");
  pick.addEventListener("change", () => store.set({ selectedCMA: pick.value || null }));
  const syncPick = (s) => { pick.value = s.selectedCMA && SHORT[s.selectedCMA] ? s.selectedCMA : ""; };
  store.subscribe((s, changed) => { if (changed.has("selectedCMA")) syncPick(s); });
  syncPick(store.get());

  el.querySelector("#s2-next").addEventListener("click", () => {
    store.set({ step: 3 });
    window.scrollTo({ top: 0 });
  });

  await mountTwinMaps(el.querySelector("#s2-maps"), { compact: true, legend: true });
  mountSlider(el.querySelector("#s2-slider"));
  await mountTrendChart(el.querySelector("#s2-trend"));
}
