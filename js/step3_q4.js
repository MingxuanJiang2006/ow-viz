// ==========================================================================
// Step 3 · Q4 · Labour market. Connected scatterplot for the selected CMA
// (or Ontario): x = unemployment rate (LFS), y = OW caseload % change from
// baseline (smoothed, as in Steps 1–2). One path per recession, k = −4…+20,
// arrowheads show the direction of time, the slider quarter is emphasised.
// Data contract: README → "Q4 data". Takeaway text: config.js → TAKEAWAYS.q4.
// ==========================================================================
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import {
  K_MAX, CRISES, CRISIS_KEYS, PROVINCE, SHORT, TAKEAWAYS, Q4_K_MIN,
  signed, kLabel, calendarLabel, num,
} from "./config.js";
import { loadCore, loadQ4 } from "./data.js";
import { store } from "./state.js";

const W = 880, H = 500;
const M = { top: 24, right: 30, bottom: 58, left: 78 };

export async function mount(el) {
  const [data, q4] = await Promise.all([loadCore(), loadQ4()]);
  el.classList.toggle("placeholder", q4.placeholder);
  el.innerHTML = `
    <h3 class="q-title"></h3>
    <p class="q-takeaway">${q4.placeholder ? "Takeaway hidden while placeholder data is shown (the text lives in TAKEAWAYS.q4 in js/config.js)." : TAKEAWAYS.q4}</p>
    <div class="q-legend-row">
      ${CRISIS_KEYS.map((c) => `<span><span class="sw" style="background:${CRISES[c].color}"></span>${CRISES[c].label}
        <span class="muted">(${calendarLabel(c, Q4_K_MIN)} – ${calendarLabel(c, K_MAX)})</span></span>`).join("")}
    </div>
    <div class="q4-readout" aria-live="polite"></div>
    <div class="q-chart q4-chart"></div>
    <p class="caption">How to read it: each dot is one quarter, from quarter ${kLabel(Q4_K_MIN)} to ${kLabel(K_MAX)};
      arrows point forward in time. Moving right means unemployment rose; moving up means caseloads rose.
      If caseloads simply tracked unemployment, each path would climb up and to the right, then come back down
      and to the left. Unemployment: Labour Force Survey, seasonally adjusted, mean of the quarter's three months.
      Caseload: smoothed % change from the 2007 / 2019 baseline. Hover a dot for values; click it to move the slider.</p>
    ${q4.placeholder ? `<div class="watermark" aria-hidden="true">PLACEHOLDER DATA</div>
      <p class="placeholder-flag" role="note">Placeholder data: these values are invented and show the layout only.</p>` : ""}`;

  const title = el.querySelector(".q-title");
  const readout = el.querySelector(".q4-readout");
  const wrap = el.querySelector(".q4-chart");
  const svg = d3.select(wrap).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img");
  const tip = d3.select(wrap).append("div").attr("class", "map-tip").style("display", "none");
  const x = d3.scaleLinear().range([M.left, W - M.right]);
  const y = d3.scaleLinear().range([H - M.bottom, M.top]);

  const gGrid = svg.append("g"), gAxes = svg.append("g"), gPaths = svg.append("g"),
        gPts = svg.append("g"), gNotes = svg.append("g"), gCur = svg.append("g");
  svg.append("text").attr("class", "axis-title").attr("text-anchor", "middle")
    .attr("x", (M.left + W - M.right) / 2).attr("y", H - 12)
    .text("Unemployment rate (%, Labour Force Survey, seasonally adjusted)");
  svg.append("text").attr("class", "axis-title").attr("text-anchor", "middle")
    .attr("transform", `translate(20,${(M.top + H - M.bottom) / 2}) rotate(-90)`)
    .text("OW caseload, % change from baseline");

  let code = null, pts = null;

  function build() {
    pts = Object.fromEntries(CRISIS_KEYS.map((c) => [c, d3.range(Q4_K_MIN, K_MAX + 1).map((k) => ({
      c, k, u: q4.rate(code, c, k), v: data.value(code, c, k),
    })).filter((d) => Number.isFinite(d.u) && Number.isFinite(d.v))]));
    const all = CRISIS_KEYS.flatMap((c) => pts[c]);
    const ux = d3.extent(all, (d) => d.u), vy = d3.extent(all, (d) => d.v);
    x.domain([Math.floor(ux[0] - 0.5), Math.ceil(ux[1] + 0.5)]);
    y.domain([Math.floor(Math.min(vy[0], 0) / 10) * 10 - 5, Math.ceil(vy[1] / 10) * 10 + 5]);

    gGrid.selectAll("*").remove();
    gGrid.selectAll("line.gy").data(y.ticks(8)).join("line").attr("class", "gridline")
      .attr("x1", M.left).attr("x2", W - M.right).attr("y1", (d) => y(d)).attr("y2", (d) => y(d));
    gGrid.selectAll("line.gx").data(x.ticks(8)).join("line").attr("class", "gridline")
      .attr("y1", M.top).attr("y2", H - M.bottom).attr("x1", (d) => x(d)).attr("x2", (d) => x(d));
    gAxes.selectAll("*").remove();
    gAxes.append("g").attr("class", "axis").attr("transform", `translate(0,${H - M.bottom})`)
      .call(d3.axisBottom(x).ticks(8).tickFormat((d) => `${num(d, 0)}%`).tickSizeOuter(0));
    gAxes.append("g").attr("class", "axis").attr("transform", `translate(${M.left},0)`)
      .call(d3.axisLeft(y).ticks(8).tickFormat((d) => (d ? `${signed(d)}%` : "0%")).tickSizeOuter(0));
    gAxes.append("line").attr("class", "zero-line").attr("x1", M.left).attr("x2", W - M.right)
      .attr("y1", y(0)).attr("y2", y(0));

    // paths with arrowheads at segment midpoints
    gPaths.selectAll("*").remove();
    for (const c of CRISIS_KEYS) {
      const col = CRISES[c].color, P = pts[c];
      gPaths.append("path").datum(P).attr("class", "q4-path").attr("stroke", col)
        .attr("d", d3.line().x((d) => x(d.u)).y((d) => y(d.v)));
      for (let i = 0; i < P.length - 1; i++) {
        const a = [x(P[i].u), y(P[i].v)], b = [x(P[i + 1].u), y(P[i + 1].v)];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 16) continue;   // too short to carry an arrow
        const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
        gPaths.append("path").attr("d", "M-5,-4 L4,0 L-5,4 Z").attr("fill", col)
          .attr("transform", `translate(${(a[0] + b[0]) / 2},${(a[1] + b[1]) / 2}) rotate(${ang})`);
      }
    }

    // points
    gPts.selectAll("circle").data(CRISIS_KEYS.flatMap((c) => pts[c]), (d) => `${d.c}${d.k}`).join("circle")
      .attr("class", "q4-pt").attr("r", (d) => (d.k === 0 ? 5 : 3.2))
      .attr("cx", (d) => x(d.u)).attr("cy", (d) => y(d.v))
      .attr("fill", (d) => (d.k === 0 ? "#fff" : CRISES[d.c].color))
      .attr("stroke", (d) => (d.k === 0 ? CRISES[d.c].color : "#fff"))
      .attr("stroke-width", (d) => (d.k === 0 ? 2.2 : 1))
      .on("pointerenter pointermove", (event, d) => showTip(event, d))
      .on("pointerleave", () => tip.style("display", "none"))
      .on("click", (event, d) => store.set({ k: d.k }));

    // annotations: recession starts (k = 0), start (k = −4) and end (+20) of each path
    gNotes.selectAll("*").remove();
    for (const c of CRISIS_KEYS) {
      const P = pts[c], at = (k) => P.find((d) => d.k === k);
      note(at(0), `recession starts (${calendarLabel(c, 0)})`, c, true);
      note(at(Q4_K_MIN), `quarter ${kLabel(Q4_K_MIN)}`, c);
      note(at(K_MAX), `quarter ${kLabel(K_MAX)}`, c);
    }
    resolveNotes();
  }

  function note(d, text, c, strong = false) {
    if (!d) return;
    gNotes.append("text").attr("class", `q4-note${strong ? " strong" : ""}`).attr("fill", CRISES[c].color)
      .attr("data-x", x(d.u)).attr("data-y", y(d.v)).text(text);
  }
  /**
   * Collision-aware placement. Each note goes to the nearest free spot around its dot, trying rings of
   * growing radius in 16 directions; beyond the first ring a leader line joins the dot to the note.
   * A spot is free when the note's box (plus padding) holds no other note, no dot, no sampled point
   * of either path or of an arrowhead, and stays inside the plot. "Recession starts" notes go first.
   * If no spot is free (very crowded CMAs), the spot with the fewest hits wins.
   */
  function resolveNotes() {
    const placed = [];
    // obstacles: [x, y, radius]
    const obst = gPts.selectAll("circle").nodes().map((n) => [+n.getAttribute("cx"), +n.getAttribute("cy"), +n.getAttribute("r") + 1.5]);
    for (const c of CRISIS_KEYS) {
      const P = pts[c].map((d) => [x(d.u), y(d.v)]);
      for (let i = 0; i < P.length - 1; i++) {
        const [a, b] = [P[i], P[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let s = 0; s <= len; s += 3) obst.push([a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len, 1.5]);
        if (len >= 16) obst.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 5]);   // arrowhead
      }
    }
    const spots = [];
    for (const r of [10, 18, 28, 40, 54, 70, 88, 110, 135]) {
      for (let j = 0; j < 16; j++) {
        const ang = (j * Math.PI) / 8 - Math.PI / 4;   // start up-right, go clockwise
        const ux = Math.cos(ang), uy = Math.sin(ang);
        const anchor = ux > 0.3 ? "start" : ux < -0.3 ? "end" : "middle";
        spots.push([ux * r, uy * r + (uy > 0.3 ? 9 : uy < -0.3 ? -2 : 4), anchor, r]);
      }
    }
    const nodes = gNotes.selectAll("text").nodes()
      .sort((m, n) => n.classList.contains("strong") - m.classList.contains("strong"));
    for (const node of nodes) {
      const t = d3.select(node), px = +t.attr("data-x"), py = +t.attr("data-y");
      let best = null, bestScore = Infinity;
      for (const sp of spots) {
        const [dx, dy, anchor, r] = sp;
        t.attr("x", px + dx).attr("y", py + dy).attr("text-anchor", anchor);
        const b = node.getBBox(), pad = 3;
        const inside = b.x > M.left + 2 && b.x + b.width < W - M.right - 2 && b.y > M.top - 4 && b.y + b.height < H - M.bottom - 2;
        if (!inside) continue;
        let hits = placed.filter((p) => b.x - pad < p.x + p.width && b.x + b.width + pad > p.x &&
          b.y - pad < p.y + p.height && b.y + b.height + pad > p.y).length * 10;
        // its leader must not cross a placed note
        if (r > 10) {
          const [lx, ly] = [Math.max(b.x, Math.min(px, b.x + b.width)), Math.max(b.y, Math.min(py, b.y + b.height))];
          for (let f = 0.05; f < 1; f += 0.05) {
            const qx = px + (lx - px) * f, qy = py + (ly - py) * f;
            if (placed.some((p) => qx > p.x - 1 && qx < p.x + p.width + 1 && qy > p.y - 1 && qy < p.y + p.height + 1)) { hits += 10; break; }
          }
        }
        for (const [ox, oy, or] of obst) {
          if (Math.abs(ox - px) < 0.5 && Math.abs(oy - py) < 0.5) continue;   // its own dot
          if (ox > b.x - pad - or && ox < b.x + b.width + pad + or && oy > b.y - pad - or && oy < b.y + b.height + pad + or) hits++;
        }
        const score = hits * 1000 + r;
        if (score < bestScore) { bestScore = score; best = { sp, b: { x: b.x, y: b.y, width: b.width, height: b.height } }; }
        if (hits === 0) break;
      }
      if (!best) { best = { sp: [11, -11, "start", 10] }; }
      const [dx, dy, anchor, r] = best.sp;
      t.attr("x", px + dx).attr("y", py + dy).attr("text-anchor", anchor);
      const b = node.getBBox();
      placed.push(b);
      if (r > 10) {   // leader from the edge of the dot to the nearest point of the note
        const lx = Math.max(b.x, Math.min(px, b.x + b.width));
        const ly = Math.max(b.y, Math.min(py, b.y + b.height));
        const d = Math.hypot(lx - px, ly - py) || 1;
        for (let f = 0.1; f < 1; f += 0.1) obst.push([px + (lx - px) * f, py + (ly - py) * f, 1.5]);   // later notes avoid it
        gNotes.insert("line", ":first-child").attr("class", "q4-leader").attr("stroke", t.attr("fill"))
          .attr("x1", px + ((lx - px) * 5) / d).attr("y1", py + ((ly - py) * 5) / d).attr("x2", lx).attr("y2", ly);
      }
    }
  }

  function showTip(event, d) {
    tip.html(`<div class="name" style="color:${CRISES[d.c].color}">${CRISES[d.c].label}</div>
      <div class="q">Quarter ${kLabel(d.k)} · ${calendarLabel(d.c, d.k)}</div>
      <div>Unemployment: <b>${num(d.u, 1)}%</b></div>
      <div>OW caseload: <b>${signed(d.v, 1)}%</b> from baseline</div>
      <div class="hint">Click to move the slider here</div>`).style("display", null);
    const box = wrap.getBoundingClientRect();
    const tw = tip.node().offsetWidth, th = tip.node().offsetHeight;
    let lx = event.clientX - box.left + 14, ly = event.clientY - box.top + 14;
    if (lx + tw > box.width) lx -= tw + 28;
    if (ly + th > box.height) ly -= th + 28;
    tip.style("left", `${lx}px`).style("top", `${ly}px`);
  }

  function drawK(k) {
    gCur.selectAll("*").remove();
    const cur = CRISIS_KEYS.map((c) => pts[c].find((d) => d.k === k)).filter(Boolean);
    for (const d of cur) {
      gCur.append("circle").attr("r", 8).attr("cx", x(d.u)).attr("cy", y(d.v))
        .attr("fill", CRISES[d.c].color).attr("stroke", "#fff").attr("stroke-width", 2.2).attr("pointer-events", "none");
    }
    // readout for the slider quarter, above the plot so it never covers data
    readout.innerHTML = k < Q4_K_MIN
      ? `<b>Quarter ${kLabel(k)}</b> is before this chart starts (quarter ${kLabel(Q4_K_MIN)}); move the slider right.`
      : `<b>Selected quarter: ${kLabel(k)}</b> (large dots): ` + cur.map((d) =>
          `<span style="color:${CRISES[d.c].color}"><b>${CRISES[d.c].label}</b> ${num(d.u, 1)}% unemployed, ` +
          `caseload ${signed(d.v, 1)}%</span>`).join(" · ");

    svg.attr("aria-label", `${title.textContent}. ` + CRISIS_KEYS.map((c) => {
      const P = pts[c], a = P[0], z = P[P.length - 1];
      const peakU = d3.greatest(P, (d) => d.u);
      return `${CRISES[c].label}: unemployment from ${num(a.u, 1)}% to a peak of ${num(peakU.u, 1)}% at quarter ` +
        `${kLabel(peakU.k)}, ending at ${num(z.u, 1)}%; caseload from ${signed(a.v, 1)}% to ${signed(z.v, 1)}%`;
    }).join(". ") + ".");
  }

  // label placement measures text, so it cannot run while the panel is hidden:
  // defer until the chart has a size again
  let pending = false;
  new ResizeObserver(() => {
    if (pending && wrap.clientWidth > 0) { pending = false; code = null; update(store.get(), null); }
  }).observe(wrap);

  function update(st, changed) {
    if (wrap.clientWidth === 0) { pending = true; return; }
    const c = st.selectedCMA || PROVINCE;
    if (c !== code) {
      code = c;
      title.textContent = `${code === PROVINCE ? "Ontario" : `${SHORT[code]} CMA`} — do caseloads track unemployment?`;
      build();
      drawK(st.k);
    } else if (!changed || changed.has("k")) {
      drawK(st.k);
    }
  }
  store.subscribe((st, changed) => { if (changed.has("k") || changed.has("selectedCMA")) update(st, changed); });
  update(store.get(), null);
}
