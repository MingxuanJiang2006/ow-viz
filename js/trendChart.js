// ==========================================================================
// Trend chart for the selected CMA (frames fig2c / fig2d).
// Both recessions on the event-time axis: thick smoothed + faint raw lines,
// a dot on each line at the slider quarter with its value, hover guide.
// Clicking the chart moves the slider to that quarter.
//
//   import { mountTrendChart } from "./trendChart.js";
//   await mountTrendChart(el);
// ==========================================================================
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import {
  K_MIN, K_MAX, CRISES, CRISIS_KEYS, SHORT, TEXT, signed, kLabel, calendarLabel, motion,
} from "./config.js";
import { loadCore } from "./data.js";
import { store } from "./state.js";

// The chart is drawn at its real pixel width (no viewBox scaling), so text stays the same size
// whether it sits beside the maps (~560 px) or below them (full width). W, H and M follow the width.
const X_MAX = K_MAX + 0.9;   // room so both (offset) dots at +20 sit inside the plot

export async function mountTrendChart(el) {
  let W = 0, H = 330;
  const M = { top: 34, right: 150, bottom: 52, left: 80 };
  const data = await loadCore();
  el.classList.add("trend-panel");
  el.innerHTML = `
    <div class="trend-empty" role="status">Click a CMA on either map to see its trends</div>
    <div class="trend-body" hidden>
      <div class="trend-head">
        <h3></h3>
        <button type="button" class="close" aria-label="Clear the selected CMA">Clear selection ×</button>
      </div>
      <p class="trend-note">Each CMA is compared with its own 2007 / 2019 average. Hover for exact values;
        click the chart to move the slider to that quarter.</p>
      <div class="trend-chart"></div>
    </div>`;
  const empty = el.querySelector(".trend-empty");
  const body = el.querySelector(".trend-body");
  const title = el.querySelector("h3");
  el.querySelector(".close").addEventListener("click", () => store.set({ selectedCMA: null }));

  const x = d3.scaleLinear().domain([K_MIN, X_MAX]);
  const y = d3.scaleLinear();
  const lineS = d3.line().x((d) => x(d.k)).y((d) => y(d.smooth));
  const lineR = d3.line().x((d) => x(d.k)).y((d) => y(d.raw));

  const svg = d3.select(el.querySelector(".trend-chart")).append("svg").attr("role", "img");
  const gGrid = svg.append("g");
  const gBands = svg.append("g");
  const gAxes = svg.append("g");
  const gLines = svg.append("g");
  const kLine = svg.append("line").attr("class", "k-line");
  const kText = svg.append("text").attr("class", "k-line-label");
  const gEnd = svg.append("g");
  const gDots = svg.append("g");
  const hover = svg.append("g").attr("pointer-events", "none").attr("display", "none");
  hover.append("line").attr("class", "hover-guide");
  const hBox = hover.append("g").attr("class", "hover-box");
  const hRect = hBox.append("rect").attr("rx", 4);
  const hText = hBox.append("text");
  const surface = svg.append("rect").attr("fill", "transparent").style("cursor", "pointer");
  const xTitle = svg.append("text").attr("class", "axis-title").attr("text-anchor", "middle");
  const yTitle = svg.append("text").attr("class", "axis-title").attr("text-anchor", "middle")
    .text("% change from baseline");

  /** Size everything to the panel's width. Returns false when nothing changed (or hidden). */
  function layout() {
    const w = Math.floor(el.clientWidth);
    if (!w || w === W) return false;
    W = w;
    const narrow = W < 800;
    H = narrow ? 380 : 330;
    M.right = narrow ? 122 : 150;
    M.left = narrow ? 70 : 80;
    x.range([M.left, W - M.right]);
    y.range([H - M.bottom, M.top]);
    svg.attr("viewBox", `0 0 ${W} ${H}`).attr("width", W).attr("height", H);
    surface.attr("x", M.left).attr("y", M.top).attr("width", W - M.right - M.left).attr("height", H - M.top - M.bottom);
    gBands.selectAll("rect").data(CRISIS_KEYS).join("rect")
      .attr("x", (c) => x(CRISES[c].band[0])).attr("width", (c) => x(CRISES[c].band[1]) - x(CRISES[c].band[0]))
      .attr("y", M.top).attr("height", H - M.top - M.bottom)
      .attr("fill", (c) => CRISES[c].bandColor).attr("opacity", (c) => CRISES[c].bandOpacity);
    xTitle.attr("x", (M.left + W - M.right) / 2).attr("y", H - 10)
      .text(narrow ? "Quarters since recession began (0 = 2008 Q4 / 2020 Q1)" : TEXT.xAxisShort);
    yTitle.attr("transform", `translate(18,${(M.top + H - M.bottom) / 2}) rotate(-90)`);
    return true;
  }

  let code = null, series = null;

  function drawCMA() {
    series = Object.fromEntries(CRISIS_KEYS.map((c) => [c, data.series(code, c)]));
    const all = CRISIS_KEYS.flatMap((c) => series[c].flatMap((d) => [d.raw, d.smooth]));
    const lo = d3.min(all), hi = d3.max(all);
    y.domain([Math.floor(Math.min(lo, 0) / 10) * 10 - 10, Math.ceil(hi / 10) * 10 + 8]);
    title.textContent = `${SHORT[code]} CMA: OW caseload, % change from baseline`;

    const ticks = y.ticks(6);
    gGrid.selectAll("line").data(ticks).join("line").attr("class", "gridline")
      .attr("x1", M.left).attr("x2", W - M.right).attr("y1", (d) => y(d)).attr("y2", (d) => y(d));
    gAxes.selectAll("*").remove();
    gAxes.append("g").attr("class", "axis").attr("transform", `translate(0,${H - M.bottom})`)
      .call(d3.axisBottom(x).tickValues(d3.range(K_MIN, K_MAX + 1, 4)).tickFormat(kLabel).tickSizeOuter(0));
    gAxes.append("g").attr("class", "axis").attr("transform", `translate(${M.left},0)`)
      .call(d3.axisLeft(y).tickValues(ticks).tickFormat((v) => (v ? `${signed(v)}%` : "0%")).tickSizeOuter(0));
    gAxes.append("line").attr("class", "zero-line").attr("x1", M.left).attr("x2", W - M.right)
      .attr("y1", y(0)).attr("y2", y(0));
    gAxes.append("line").attr("class", "zero-line").attr("x1", x(0)).attr("x2", x(0))
      .attr("y1", M.top).attr("y2", H - M.bottom);

    gLines.selectAll("*").remove();
    for (const c of CRISIS_KEYS) {
      const cls = c === "2008" ? "c2008" : "ccovid";
      gLines.append("path").datum(series[c]).attr("class", `line-raw ${cls}`).attr("d", lineR);
      gLines.append("path").datum(series[c]).attr("class", `line-smooth ${cls}`).attr("d", lineS);
    }

    // end labels, pushed apart when the two lines end close together
    const gap = (y.domain()[1] - y.domain()[0]) * 0.11;
    let a = series["2008"].at(-1).smooth, b = series.covid.at(-1).smooth;
    if (Math.abs(a - b) < gap) {
      const mid = (a + b) / 2;
      [a, b] = a >= b ? [mid + gap / 2, mid - gap / 2] : [mid - gap / 2, mid + gap / 2];
    }
    gEnd.selectAll("text").data([["2008", a], ["covid", b]]).join("text")
      .attr("class", (d) => `direct-label ${d[0] === "2008" ? "t2008" : "tcovid"}`)
      .attr("x", x(X_MAX) + 8).attr("y", (d) => y(d[1])).attr("dominant-baseline", "middle")
      .text((d) => CRISES[d[0]].label);
  }

  function drawK(k, animate) {
    const t = svg.transition().duration(animate ? motion(220) : 0).ease(d3.easeCubicOut);
    kLine.transition(t).attr("x1", x(k)).attr("x2", x(k)).attr("y1", M.top - 4).attr("y2", H - M.bottom);
    kText.text(`Selected quarter: ${kLabel(k)}`)
      .attr("text-anchor", k > 0 ? "end" : "start").transition(t)
      .attr("x", x(k) + (k > 0 ? -5 : 5)).attr("y", M.top - 10);

    const v = Object.fromEntries(CRISIS_KEYS.map((c) => [c, series[c][k - K_MIN].smooth]));
    const span = y.domain()[1] - y.domain()[0];
    const close = Math.abs(v["2008"] - v.covid) < span * 0.05;
    const right = k > 15;
    const pts = CRISIS_KEYS.map((c) => {
      const o = c === "2008" ? "covid" : "2008";
      const above = v[c] > v[o] || (v[c] === v[o] && c === "2008");
      const dx = close ? (c === "2008" ? -4.5 : 4.5) : 0;
      // label placement as in make_figures.py: higher label above, lower below;
      // near the right edge labels go to the left; a close lower label drops below with a leader
      let lx, ly, leader = false;
      if (right && !above && close) { lx = -14; ly = 30; leader = true; }
      else { lx = right ? -10 : 10; ly = above ? (right ? -16 : -13) : 15; }
      return { c, v: v[c], dx, lx, ly, leader };
    });

    gDots.selectAll("g.kd").data(pts, (d) => d.c).join((enter) => {
      const g = enter.append("g").attr("class", "kd");
      g.append("line").attr("class", "k-leader");
      g.append("circle").attr("class", "k-dot").attr("r", 6.5);
      g.append("text").attr("class", "k-dot-label").attr("dominant-baseline", "middle");
      return g;
    }).each(function (d) {
      const g = d3.select(this), col = CRISES[d.c].color;
      const px = x(k) + d.dx, py = y(d.v);
      g.select("circle").attr("fill", col).transition(t).attr("cx", px).attr("cy", py);
      g.select("text").attr("fill", col).attr("text-anchor", d.lx < 0 ? "end" : "start")
        .text(`${signed(d.v, 1)}%`).transition(t).attr("x", px + d.lx).attr("y", py + d.ly);
      g.select("line").attr("stroke", col).attr("display", d.leader ? null : "none").transition(t)
        .attr("x1", px).attr("y1", py + 5).attr("x2", px + d.lx + 3).attr("y2", py + d.ly - 7);
    });

    svg.attr("aria-label", `${SHORT[code]}: at quarter ${kLabel(k)}, the 2008 recession caseload was ` +
      `${signed(v["2008"], 1)}% from its 2007 baseline (${calendarLabel("2008", k)}) and the COVID-19 caseload ` +
      `${signed(v.covid, 1)}% from its 2019 baseline (${calendarLabel("covid", k)}).`);
  }

  // hover guide + click to move the slider
  const kAt = (event) => Math.max(K_MIN, Math.min(K_MAX, Math.round(x.invert(d3.pointer(event, svg.node())[0]))));
  surface.on("pointermove", (event) => {
    const k = kAt(event);
    const rows = [
      { cls: "", text: `Quarter ${kLabel(k)}`, bold: true },
      ...CRISIS_KEYS.map((c) => ({
        cls: c === "2008" ? "t2008" : "tcovid",
        text: `${CRISES[c].label} (${calendarLabel(c, k)}): ${signed(series[c][k - K_MIN].smooth, 1)}%`,
      })),
    ];
    hover.attr("display", null);
    hover.select("line").attr("x1", x(k)).attr("x2", x(k)).attr("y1", M.top).attr("y2", H - M.bottom);
    hText.selectAll("tspan").data(rows).join("tspan")
      .attr("class", (d) => d.cls).attr("x", 10).attr("dy", (d, i) => (i ? "1.35em" : "1.1em"))
      .attr("font-weight", (d) => (d.bold ? 700 : 400)).text((d) => d.text);
    const bb = hText.node().getBBox();
    hRect.attr("width", bb.width + 20).attr("height", bb.height + 12);
    const bx = x(k) + 14 + bb.width + 20 > W - M.right ? x(k) - 14 - bb.width - 20 : x(k) + 14;
    hBox.attr("transform", `translate(${bx},${M.top + 2})`);
  });
  surface.on("pointerleave", () => hover.attr("display", "none"));
  surface.on("click", (event) => store.set({ k: kAt(event) }));

  function update(st, changed) {
    const sel = st.selectedCMA;
    empty.hidden = !!sel;
    body.hidden = !sel;
    if (!sel) { code = null; return; }
    if (!W) layout();
    const newCMA = sel !== code;
    if (newCMA) { code = sel; drawCMA(); }
    if (newCMA || changed?.has("k")) drawK(st.k, !newCMA);
  }
  store.subscribe((st, changed) => {
    if (changed.has("selectedCMA") || changed.has("k")) update(st, changed);
  });
  // redraw at the new width when the panel is resized (window resize, step shown, layout switch)
  new ResizeObserver(() => {
    if (layout() && code) { drawCMA(); drawK(store.get().k, false); }
  }).observe(el);
  update(store.get(), null);
}
