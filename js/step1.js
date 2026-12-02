// ==========================================================================
// Step 1 · You draw it (province level), frames fig1a–1c.
// The reader draws the COVID-19 caseload path from quarter −1 to +20, then
// checks it against the real smoothed line.
// ==========================================================================
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import {
  K_MIN, K_MAX, CRISES, PROVINCE, COVID_GUESS_START, GUESS_MIN_K, TEXT,
  signed, kLabel, calendarLabel, motion,
} from "./config.js";
import { loadCore } from "./data.js";
import { store } from "./state.js";

const W = 1136, H = 420;
const M = { top: 22, right: 118, bottom: 58, left: 80 };
const Y_DOMAIN = [-40, 50];          // same range in 1a, 1b and 1c
const REVEAL_MS = 1500;

export async function mount(el) {
  const data = await loadCore();
  const s08 = data.series(PROVINCE, "2008");
  const scv = data.series(PROVINCE, "covid");
  const at = (arr, k) => arr[k - K_MIN];
  const startV = at(scv, COVID_GUESS_START).smooth;

  // ---------------------------------------------------------------- DOM
  el.innerHTML = `
    <aside class="intro" aria-label="About this tool">
      <p><b>Ontario Works (OW)</b> is Ontario's last-resort income support for people in financial need.
        This tool is for <b>social policy analysts</b>. It asks one question: <b>do OW caseloads behave the same
        way in every recession?</b> It compares the <span class="c08">2008 recession</span> with
        <span class="ccv">COVID-19</span> for Ontario and its 15 census metropolitan areas (CMAs):
        first your own guess (Step 1), then the regions (Step 2), then who is on OW and why (Step 3).</p>
      <button type="button" class="close-x" aria-label="Hide this introduction">×</button>
    </aside>
    <h2 class="step-question" id="step1-q">${TEXT.step1.question}</h2>
    <p class="explain">${TEXT.baseline}</p>
    <div class="takeaway pending" aria-live="polite"></div>
    <div class="chart" id="s1-chart"></div>
    <p class="caption">${TEXT.lineCaption}</p>
    <div class="btn-row">
      <button type="button" class="btn" id="s1-check" disabled
        aria-describedby="s1-hint">Check my guess</button>
      <button type="button" class="link-btn" id="s1-reveal">Reveal the result</button>
      <span class="hint" id="s1-hint"></span>
      <span class="spacer"></span>
      <button type="button" class="link-btn" id="s1-again" hidden>Draw again</button>
      <button type="button" class="btn" id="s1-continue" hidden>Continue to regions →</button>
    </div>
    <p class="visually-hidden" aria-live="polite" id="s1-live"></p>`;

  const $ = (sel) => el.querySelector(sel);

  // intro: dismissible, remembered for this browser (storage may be unavailable)
  const intro = $(".intro");
  try { if (localStorage.getItem("ow-intro-hidden") === "1") intro.hidden = true; } catch {}
  intro.querySelector(".close-x").addEventListener("click", () => {
    intro.hidden = true;
    try { localStorage.setItem("ow-intro-hidden", "1"); } catch {}
    $("#step1-q").setAttribute("tabindex", "-1");
    $("#step1-q").focus();
  });
  const question = $("#step1-q");
  const banner = $(".takeaway");
  const btnCheck = $("#s1-check"), btnReveal = $("#s1-reveal");
  const btnAgain = $("#s1-again"), btnContinue = $("#s1-continue");
  const hint = $("#s1-hint"), live = $("#s1-live");

  // ---------------------------------------------------------------- scales
  const x = d3.scaleLinear([K_MIN, K_MAX], [M.left, W - M.right]);
  const y = d3.scaleLinear(Y_DOMAIN, [H - M.bottom, M.top]);
  const lineSmooth = d3.line().x((d) => x(d.k)).y((d) => y(d.smooth));
  const lineRaw = d3.line().x((d) => x(d.k)).y((d) => y(d.raw));
  const lineGuess = d3.line().x((d) => x(d.k)).y((d) => y(d.v));

  const svg = d3.select($("#s1-chart")).append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`).attr("width", "100%")
    .attr("role", "group")
    .attr("aria-label", "Ontario OW caseload, % change from baseline, by quarters since the recession began");

  // draw zone (behind everything)
  const zone = svg.append("rect").attr("class", "draw-zone")
    .attr("x", x(COVID_GUESS_START)).attr("width", x(K_MAX) - x(COVID_GUESS_START))
    .attr("y", M.top).attr("height", y(Y_DOMAIN[0]) - M.top);

  // grid
  svg.append("g").selectAll("line").data(y.ticks(9)).join("line")
    .attr("class", "gridline").attr("x1", M.left).attr("x2", W - M.right)
    .attr("y1", (d) => y(d)).attr("y2", (d) => y(d));

  // recession bands (2008 first, COVID on top, as in the mocks)
  for (const c of ["2008", "covid"]) {
    const cr = CRISES[c];
    svg.append("rect").attr("x", x(cr.band[0])).attr("width", x(cr.band[1]) - x(cr.band[0]))
      .attr("y", M.top).attr("height", y(Y_DOMAIN[0]) - M.top)
      .attr("fill", cr.bandColor).attr("opacity", cr.bandOpacity);
  }
  svg.append("text").attr("class", "band-label").attr("text-anchor", "middle")
    .attr("x", x(1)).attr("y", y(Y_DOMAIN[0]) - 22)
    .call((t) => {
      t.append("tspan").attr("x", x(1)).text("recession");
      t.append("tspan").attr("x", x(1)).attr("dy", "1.15em").text("periods");
    });

  // axes
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${y(Y_DOMAIN[0])})`)
    .call(d3.axisBottom(x).tickValues(d3.range(K_MIN, K_MAX + 1, 4)).tickFormat(kLabel).tickSizeOuter(0));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${M.left},0)`)
    .call(d3.axisLeft(y).ticks(9).tickFormat((v) => (v ? `${signed(v)}%` : "0%")).tickSizeOuter(0));
  svg.append("line").attr("class", "zero-line").attr("x1", M.left).attr("x2", W - M.right)
    .attr("y1", y(0)).attr("y2", y(0));
  svg.append("line").attr("class", "zero-line").attr("x1", x(0)).attr("x2", x(0))
    .attr("y1", M.top).attr("y2", y(Y_DOMAIN[0]));
  svg.append("text").attr("class", "axis-title").attr("text-anchor", "middle")
    .attr("x", (M.left + W - M.right) / 2).attr("y", H - 12).text(TEXT.xAxis);
  svg.append("text").attr("class", "axis-title").attr("text-anchor", "middle")
    .attr("transform", `translate(22,${(M.top + y(Y_DOMAIN[0])) / 2}) rotate(-90)`).text(TEXT.yAxis);

  // drawing prompt
  const prompt = svg.append("g").attr("pointer-events", "none");
  prompt.append("text").attr("class", "draw-prompt").attr("text-anchor", "middle")
    .attr("x", x(10)).attr("y", y(-9) + 14)
    .call((t) => TEXT.step1.prompt.forEach((line, i) =>
      t.append("tspan").attr("x", x(10)).attr("dy", i ? "1.25em" : 0).text(line)));
  prompt.append("text").attr("class", "draw-hint").attr("text-anchor", "middle")
    .attr("x", x(10)).attr("y", y(-21) + 22).text(TEXT.step1.hint);

  // 2008 line (always complete)
  svg.append("path").datum(s08).attr("class", "line-raw c2008").attr("d", lineRaw);
  svg.append("path").datum(s08).attr("class", "line-smooth c2008").attr("d", lineSmooth);
  svg.append("text").attr("class", "direct-label t2008")
    .attr("x", x(K_MAX) + 8).attr("y", y(at(s08, K_MAX).smooth))
    .call((t) => {
      t.append("tspan").attr("x", x(K_MAX) + 8).attr("dy", "-0.25em").text("2008");
      t.append("tspan").attr("x", x(K_MAX) + 8).attr("dy", "1.1em").text("recession");
    });

  // COVID line: full series drawn, clipped to k ≤ −1 until reveal
  const clipId = "s1-covid-clip";
  const clipRect = svg.append("clipPath").attr("id", clipId).append("rect")
    .attr("x", 0).attr("y", 0).attr("height", H);
  const covidG = svg.append("g").attr("clip-path", `url(#${clipId})`);
  covidG.append("path").datum(scv).attr("class", "line-raw ccovid").attr("d", lineRaw);
  covidG.append("path").datum(scv).attr("class", "line-smooth ccovid").attr("d", lineSmooth);
  const covidEnd = svg.append("circle").attr("r", 5).attr("fill", CRISES.covid.color)
    .attr("cx", x(COVID_GUESS_START)).attr("cy", y(startV));
  const covidLabel = svg.append("text").attr("class", "direct-label tcovid");

  // guess
  const guessPath = svg.append("path").attr("class", "line-guess");
  const guessLabel = svg.append("text").attr("class", "direct-label tguess")
    .attr("text-anchor", "middle").attr("opacity", 0).text("Your guess");
  const cursorDot = svg.append("circle").attr("r", 4.5).attr("fill", "var(--guess)")
    .attr("pointer-events", "none").attr("opacity", 0);

  // interaction surfaces
  const surface = svg.append("rect").attr("class", "draw-surface")
    .attr("x", x(COVID_GUESS_START) - 12).attr("width", x(K_MAX) - x(COVID_GUESS_START) + 24)
    .attr("y", M.top - 10).attr("height", y(Y_DOMAIN[0]) - M.top + 20)
    .attr("tabindex", 0).attr("role", "application")
    .attr("aria-roledescription", "drawing area")
    .attr("aria-label", "Draw your guess. With a mouse or finger, drag across the shaded area. " +
      "With the keyboard, press Right arrow to add the next quarter, Up or Down arrow to change it " +
      "(hold Shift for bigger steps), Left arrow to remove it.");

  const hover = svg.append("g").attr("pointer-events", "none").attr("display", "none");
  hover.append("line").attr("class", "hover-guide").attr("y1", M.top).attr("y2", y(Y_DOMAIN[0]));
  const hoverBox = hover.append("g").attr("class", "hover-box");
  const hoverRect = hoverBox.append("rect").attr("rx", 4);
  const hoverText = hoverBox.append("text");
  const hoverSurface = svg.append("rect").attr("fill", "transparent").attr("display", "none")
    .attr("x", M.left).attr("width", W - M.right - M.left)
    .attr("y", M.top).attr("height", y(Y_DOMAIN[0]) - M.top);

  // ---------------------------------------------------------------- state
  let guess;          // Map k -> value; k = −1 is anchored to the end of the green line
  let revealed = false;
  let last = null;    // last pointer sample while drawing {k, v}

  const maxK = () => d3.max(guess.keys());
  const guessArr = () => [...guess].map(([k, v]) => ({ k, v })).sort((a, b) => a.k - b.k);

  function setPoint(k, v) {
    guess.set(k, Math.max(Y_DOMAIN[0], Math.min(Y_DOMAIN[1], v)));
  }
  /** Linear fill so the guess is always continuous from k = −1. */
  function fill(k0, v0, k1, v1) {
    if (k0 === k1) return setPoint(k1, v1);
    const step = k1 > k0 ? 1 : -1;
    for (let k = k0; k !== k1 + step; k += step) setPoint(k, v0 + (v1 - v0) * (k - k0) / (k1 - k0));
  }
  function sample(event) {
    const [px, py] = d3.pointer(event, svg.node());
    const k = Math.max(0, Math.min(K_MAX, Math.round(x.invert(px))));
    return { k, v: y.invert(py) };
  }

  function render() {
    guessPath.datum(guessArr()).attr("d", guess.size > 1 ? lineGuess : null);
    const mk = maxK();
    const ready = mk >= GUESS_MIN_K;
    btnCheck.disabled = !ready;
    prompt.attr("opacity", guess.size > 1 || revealed ? 0 : 1);
    hint.textContent = revealed ? "" :
      guess.size <= 1 ? `Draw to at least quarter ${kLabel(GUESS_MIN_K)} to check your guess.` :
      ready ? `Your guess reaches quarter ${kLabel(mk)}.` :
      `Your guess reaches quarter ${kLabel(mk)}. Keep drawing to ${kLabel(GUESS_MIN_K)}.`;
  }

  function reset() {
    revealed = false;
    guess = new Map([[COVID_GUESS_START, startV]]);
    question.textContent = TEXT.step1.question;
    showPending();
    zone.attr("display", null);
    surface.attr("display", null);
    hoverSurface.attr("display", "none");
    hover.attr("display", "none");
    clipRect.interrupt().attr("width", x(COVID_GUESS_START));
    covidEnd.attr("opacity", 1);
    covidLabel.attr("x", x(COVID_GUESS_START) - 8).attr("y", y(startV - 7))
      .attr("text-anchor", "end").attr("dominant-baseline", "middle").text("COVID-19").attr("opacity", 1);
    guessLabel.attr("opacity", 0);
    btnCheck.hidden = false; btnReveal.hidden = false;
    btnAgain.hidden = true; btnContinue.hidden = true;
    render();
  }

  // ---------------------------------------------------------------- drawing (pointer events: mouse, pen, touch)
  surface.on("pointerdown", (event) => {
    if (revealed) return;
    event.preventDefault();
    try { surface.node().setPointerCapture(event.pointerId); } catch { /* synthetic events */ }
    const p = sample(event);
    // connect from the nearest point already drawn to the left (always exists: k = −1)
    const kPrev = d3.max([...guess.keys()].filter((k) => k < p.k));
    fill(kPrev, guess.get(kPrev), p.k, p.v);
    last = p;
    cursorDot.attr("cx", x(p.k)).attr("cy", y(guess.get(p.k))).attr("opacity", 1);
    render();
  });
  surface.on("pointermove", (event) => {
    if (!last || revealed) return;
    const p = sample(event);
    fill(last.k, last.v, p.k, p.v);  // overwrite every quarter swept over
    // drop anything to the right of a gap so the line stays continuous
    last = p;
    cursorDot.attr("cx", x(p.k)).attr("cy", y(guess.get(p.k)));
    render();
  });
  const endStroke = () => { last = null; cursorDot.attr("opacity", 0); };
  surface.on("pointerup pointercancel lostpointercapture", endStroke);

  // keyboard drawing
  surface.on("keydown", (event) => {
    if (revealed) return;
    const mk = maxK();
    const big = event.shiftKey ? 10 : 2;
    let handled = true;
    if (event.key === "ArrowRight" && mk < K_MAX) setPoint(mk + 1, guess.get(mk));
    else if (event.key === "ArrowLeft" && mk > COVID_GUESS_START) guess.delete(mk);
    else if (event.key === "ArrowUp" && mk > COVID_GUESS_START) setPoint(mk, guess.get(mk) + big);
    else if (event.key === "ArrowDown" && mk > COVID_GUESS_START) setPoint(mk, guess.get(mk) - big);
    else handled = false;
    if (!handled) return;
    event.preventDefault();
    const k = maxK();
    live.textContent = `Quarter ${kLabel(k)}: ${signed(guess.get(k), 0)}%`;
    render();
  });

  // ---------------------------------------------------------------- reveal
  // The takeaway banner's space is reserved from the start (CSS min-height), so the chart never moves:
  // before the reveal it holds a short note saying the result will appear there.
  function showPending() {
    banner.classList.add("pending");
    banner.style.transition = "none";
    banner.style.opacity = 1;
    banner.innerHTML = `<span>Your result will appear here. Draw your guess in the grey area, then press
      <b>Check my guess</b>, or press <b>Reveal the result</b> to skip drawing.</span>`;
  }

  function reveal({ withGuess }) {
    revealed = true;
    if (!withGuess) guess = new Map([[COVID_GUESS_START, startV]]);
    question.textContent = TEXT.step1.revealed;
    zone.attr("display", "none");
    surface.attr("display", "none");
    covidEnd.attr("opacity", 0);
    covidLabel.attr("opacity", 0);
    btnCheck.hidden = true; btnReveal.hidden = true;
    render();

    // banner: its space is already reserved; the text fades in after the line has drawn
    const kMin = d3.least(scv.filter((d) => d.k >= 0), (d) => d.smooth).k;
    const vMin = at(scv, kMin).smooth, vEnd = at(scv, K_MAX).smooth;
    banner.innerHTML =
      `Takeaway: unlike after 2008, caseloads first fell (${signed(vMin)}% by quarter ${kLabel(kMin)}), ` +
      `then rose to ${signed(vEnd)}% by ${calendarLabel("covid", K_MAX)}` +
      `<span class="sub">(values from the thick, smoothed line).</span>` +
      `<span class="compare">${compareText(withGuess)}</span>`;
    banner.classList.remove("pending");
    banner.style.transition = "none";
    banner.style.opacity = 0;

    clipRect.interrupt().transition().duration(motion(REVEAL_MS)).ease(d3.easeLinear)
      .attr("width", W)
      .on("end", () => {
        covidLabel.attr("x", x(K_MAX) + 8).attr("y", y(vEnd - 1)).attr("text-anchor", "start")
          .attr("dominant-baseline", "middle").transition().duration(300).attr("opacity", 1);
        if (withGuess) placeGuessLabel();
        banner.style.transition = "opacity 300ms";
        banner.style.opacity = 1;
        btnAgain.hidden = false;
        btnContinue.hidden = false;
        hoverSurface.attr("display", null);
        btnContinue.focus({ preventScroll: true });
      });
  }

  /** "Your guess was 41 points too high at quarter +5" — compared with the smoothed line. */
  function compareText(withGuess) {
    if (!withGuess) return "You skipped the guess. Choose “Draw again” to try it yourself.";
    const diffs = guessArr().filter((d) => d.k >= 0)
      .map((d) => ({ k: d.k, g: d.v, real: at(scv, d.k).smooth, diff: d.v - at(scv, d.k).smooth }));
    const worst = d3.greatest(diffs, (d) => Math.abs(d.diff));
    const mean = d3.mean(diffs, (d) => Math.abs(d.diff));
    const pts = Math.round(Math.abs(worst.diff));
    const dir = worst.diff > 0 ? "too high" : "too low";
    if (pts < 3) return `Your guess was within ${Math.max(pts, 1)} points of the real line at every quarter. Well done.`;
    return `Your guess was ${pts} percentage points ${dir} at quarter ${kLabel(worst.k)} ` +
      `(you drew ${signed(worst.g)}%, the smoothed line shows ${signed(worst.real)}%). ` +
      `On average it was ${Math.round(mean)} points off.`;
  }

  function placeGuessLabel() {
    // at quarter +14, above or below the dashed line, whichever is farther from the real lines
    const k = 14, g = guess.get(k);
    if (g == null) return;
    const others = [at(s08, k).smooth, at(scv, k).smooth];
    const cand = [g - 6.5, g + 6.5].filter((v) => v > Y_DOMAIN[0] + 3 && v < Y_DOMAIN[1] - 3);
    const best = d3.greatest(cand, (v) => d3.min(others, (o) => Math.abs(o - v))) ?? g - 6.5;
    guessLabel.attr("x", x(k)).attr("y", y(best)).attr("dominant-baseline", "middle")
      .transition().duration(300).attr("opacity", 1);
  }

  // ---------------------------------------------------------------- hover read-out after reveal
  hoverSurface.on("pointermove", (event) => {
    const [px] = d3.pointer(event, svg.node());
    const k = Math.max(K_MIN, Math.min(K_MAX, Math.round(x.invert(px))));
    const rows = [
      { cls: "", text: `Quarter ${kLabel(k)}`, bold: true },
      { cls: "t2008", text: `2008 (${calendarLabel("2008", k)}): ${signed(at(s08, k).smooth, 1)}%` },
      { cls: "tcovid", text: `COVID-19 (${calendarLabel("covid", k)}): ${signed(at(scv, k).smooth, 1)}%` },
    ];
    if (guess.has(k) && guess.size > 1 && k >= 0) rows.push({ cls: "tguess", text: `Your guess: ${signed(guess.get(k), 1)}%` });
    hover.attr("display", null);
    hover.select("line").attr("x1", x(k)).attr("x2", x(k));
    hoverText.selectAll("tspan").data(rows).join("tspan")
      .attr("class", (d) => d.cls).attr("x", 10).attr("dy", (d, i) => (i ? "1.35em" : "1.1em"))
      .attr("font-weight", (d) => (d.bold ? 700 : 400)).text((d) => d.text);
    const bb = hoverText.node().getBBox();
    hoverRect.attr("width", bb.width + 20).attr("height", bb.height + 12);
    const bx = x(k) + 12 + bb.width + 20 > W - M.right ? x(k) - 12 - bb.width - 20 : x(k) + 12;
    hoverBox.attr("transform", `translate(${bx},${M.top + 4})`);
  });
  hoverSurface.on("pointerleave", () => hover.attr("display", "none"));

  // ---------------------------------------------------------------- buttons
  btnCheck.addEventListener("click", () => reveal({ withGuess: true }));
  btnReveal.addEventListener("click", () => reveal({ withGuess: false }));
  btnAgain.addEventListener("click", () => { reset(); surface.node().focus(); });
  btnContinue.addEventListener("click", () => {
    store.set({ step: 2 });
    window.scrollTo({ top: 0 });
  });

  reset();
}
