// ==========================================================================
// Entry point: loads data, mounts each step once, and routes between steps.
// Steps are mounted lazily the first time they are shown.
// ==========================================================================
import { store, readHash, writeHash } from "./state.js";
import { loadCore } from "./data.js";
import { mountAbout } from "./about.js";

const STEPS = {
  1: () => import("./step1.js"),
  2: () => import("./step2.js"),
  3: () => import("./step3.js"),
};
const mounted = new Set();
const navButtons = [...document.querySelectorAll(".step-nav button")];

mountAbout(document.getElementById("about"), document.getElementById("about-open"));

// --header-h: the sticky header's height, so the sticky slider can sit just under it
const header = document.querySelector(".site-header");
new ResizeObserver(() => document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`))
  .observe(header);

navButtons.forEach((b) =>
  b.addEventListener("click", () => {
    store.set({ step: +b.dataset.step });
    document.getElementById("main").focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  })
);

async function show(step) {
  document.body.dataset.step = step;   // Steps 2 and 3 use a wider page (see style.css)
  for (const n of [1, 2, 3]) document.getElementById(`step${n}`).hidden = n !== step;
  navButtons.forEach((b) => {
    if (+b.dataset.step === step) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
  });
  if (!mounted.has(step)) {
    mounted.add(step);
    const el = document.getElementById(`step${step}`);
    const mod = await STEPS[step]();
    if (mod?.mount) await mod.mount(el);
    else el.innerHTML = `<h2 class="step-question" id="step${step}-q">Step ${step}</h2>
      <div class="coming">This step is being built.</div>`;
  }
}

let lastStep = null;
store.subscribe((s, changed) => {
  if (changed.has("step")) {
    writeHash(s, { push: true });
    show(s.step);
    lastStep = s.step;
  } else {
    writeHash(s);
  }
});

window.addEventListener("popstate", () => store.set(readHash()));

await loadCore();
store.set(readHash());
if (lastStep === null) show(store.get().step);
writeHash(store.get());
