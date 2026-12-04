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
  signed, kLabel, calendarLabel, num, motion,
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
  const zeroLine = gAxes.append("line").attr("class", "zero-line").attr("x1", M.left).attr("x2", W - M.right);
  const axX = gAxes.append("g").attr("class", "axis").attr("transform", `translate(0,${H - M.bottom})`);
  const axY = gAxes.append("g").attr("class", "axis").attr("transform", `translate(${M.left},0)`);
  const gLeaders = gNotes.append("g"), gText = gNotes.append("g");

  /** Draws (first call) or updates (later calls) the chart for `code`; animate = move from the old CMA. */
  function build(animate) {
    const dur = animate ? motion(380) : 0;
    // duration 0 sets attributes now (a 0 ms transition would still wait a frame and could flash)
    const T = (sel) => (dur ? sel.transition("q4").duration(dur).ease(d3.easeCubicInOut) : sel.interrupt("q4"));
    pts = Object.fromEntries(CRISIS_KEYS.map((c) => [c, d3.range(Q4_K_MIN, K_MAX + 1).map((k) => ({
      c, k, u: q4.rate(code, c, k), v: data.value(code, c, k),
    })).filter((d) => Number.isFinite(d.u) && Number.isFinite(d.v))]));
    const all = CRISIS_KEYS.flatMap((c) => pts[c]);
    const ux = d3.extent(all, (d) => d.u), vy = d3.extent(all, (d) => d.v);
    x.domain([Math.floor(ux[0] - 0.5), Math.ceil(ux[1] + 0.5)]);
    y.domain([Math.floor(Math.min(vy[0], 0) / 10) * 10 - 5, Math.ceil(vy[1] / 10) * 10 + 5]);

    // grid + axes (tick values can change, so lines are keyed by value)
    gGrid.selectAll("line.gy").data(y.ticks(8), (d) => d).join((e) => e.append("line").attr("class", "gridline gy"))
      .attr("x1", M.left).attr("x2", W - M.right).attr("y1", (d) => y(d)).attr("y2", (d) => y(d));
    gGrid.selectAll("line.gx").data(x.ticks(8), (d) => d).join((e) => e.append("line").attr("class", "gridline gx"))
      .attr("y1", M.top).attr("y2", H - M.bottom).attr("x1", (d) => x(d)).attr("x2", (d) => x(d));
    T(axX).call(d3.axisBottom(x).ticks(8).tickFormat((d) => `${num(d, 0)}%`).tickSizeOuter(0));
    T(axY).call(d3.axisLeft(y).ticks(8).tickFormat((d) => (d ? `${signed(d)}%` : "0%")).tickSizeOuter(0));
    T(zeroLine).attr("y1", y(0)).attr("y2", y(0));

    // one path per recession; arrowheads at segment midpoints
    const line = d3.line().x((d) => x(d.u)).y((d) => y(d.v));
    T(gPaths.selectAll("path.q4-path").data(CRISIS_KEYS, (c) => c)
      .join((e) => e.append("path").attr("class", "q4-path").attr("stroke", (c) => CRISES[c].color)))
      .attr("d", (c) => line(pts[c]));
    const arrows = CRISIS_KEYS.flatMap((c) => {
      const P = pts[c], out = [];
      for (let i = 0; i < P.length - 1; i++) {
        const a = [x(P[i].u), y(P[i].v)], b = [x(P[i + 1].u), y(P[i + 1].v)];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 16) continue;   // too short to carry an arrow
        out.push({ id: `${c}${P[i].k}`, c, tx: (a[0] + b[0]) / 2, ty: (a[1] + b[1]) / 2,
                   ang: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI });
      }
      return out;
    });
    const arrowT = (d) => `translate(${d.tx},${d.ty}) rotate(${d.ang})`;
    const ar = gPaths.selectAll("path.q4-arrow").data(arrows, (d) => d.id)
      .join((e) => e.append("path").attr("class", "q4-arrow").attr("d", "M-5,-4 L4,0 L-5,4 Z").attr("transform", arrowT));
    ar.attr("fill", (d) => CRISES[d.c].color);
    if (!dur) ar.interrupt("q4").attr("transform", arrowT);
    else ar.transition("q4").duration(dur).ease(d3.easeCubicInOut).attrTween("transform", function (d) {   // rotate the short way round
      const m = /translate\(([^,]+),([^)]+)\) rotate\(([^)]+)\)/.exec(this.getAttribute("transform") || "");
      if (!m) return () => arrowT(d);
      const [x0, y0, a0] = m.slice(1).map(Number);
      const da = ((d.ang - a0 + 540) % 360) - 180;
      return (t) => `translate(${x0 + (d.tx - x0) * t},${y0 + (d.ty - y0) * t}) rotate(${a0 + da * t})`;
    });

    // points
    const pt = gPts.selectAll("circle").data(all, (d) => `${d.c}${d.k}`)
      .join((e) => e.append("circle").attr("class", "q4-pt").attr("cx", (d) => x(d.u)).attr("cy", (d) => y(d.v))
        .on("pointerenter pointermove", (event, d) => showTip(event, d))
        .on("pointerleave", () => tip.style("display", "none"))
        .on("click", (event, d) => store.set({ k: d.k })))
      .attr("r", (d) => (d.k === 0 ? 5 : 3.2))
      .attr("fill", (d) => (d.k === 0 ? "#fff" : CRISES[d.c].color))
      .attr("stroke", (d) => (d.k === 0 ? CRISES[d.c].color : "#fff"))
      .attr("stroke-width", (d) => (d.k === 0 ? 2.2 : 1));
    T(pt).attr("cx", (d) => x(d.u)).attr("cy", (d) => y(d.v));

    // annotations: recession starts (k = 0), start (k = −4) and end (+20) of each path
    const notes = CRISIS_KEYS.flatMap((c) => {
      const at = (k) => pts[c].find((d) => d.k === k);
      return [
        { id: `${c}0`, c, d: at(0), text: `recession starts (${calendarLabel(c, 0)})`, strong: true },
        { id: `${c}s`, c, d: at(Q4_K_MIN), text: `quarter ${kLabel(Q4_K_MIN)}`, strong: false },
        { id: `${c}e`, c, d: at(K_MAX), text: `quarter ${kLabel(K_MAX)}`, strong: false },
      ].filter((n) => n.d);
    });
    const nt = gText.selectAll("text").data(notes, (n) => n.id)
      .join((e) => e.append("text"))
      .attr("class", (n) => `q4-note${n.strong ? " strong" : ""}`).attr("fill", (n) => CRISES[n.c].color)
      .text((n) => n.text);
    const leaders = resolveNotes(nt);
    // move each note from where it was to its new spot (it was measured at the new spot)
    nt.each(function (n) {
      const t = d3.select(this), p = n.pos;
      const from = n.prev;
      if (dur && from && from.anchor === p.anchor) {
        t.attr("x", from.x).attr("y", from.y);
        T(t).attr("x", p.x).attr("y", p.y);
      } else {
        t.interrupt("q4").attr("x", p.x).attr("y", p.y).attr("text-anchor", p.anchor);
      }
    });
    const ld = gLeaders.selectAll("line").data(leaders, (l) => l.id)
      .join((e) => e.append("line").attr("class", "q4-leader")
        .attr("x1", (l) => l.x1).attr("y1", (l) => l.y1).attr("x2", (l) => l.x2).attr("y2", (l) => l.y2))
      .attr("stroke", (l) => CRISES[l.c].color);
    T(ld).attr("x1", (l) => l.x1).attr("y1", (l) => l.y1).attr("x2", (l) => l.x2).attr("y2", (l) => l.y2);
  }

  /**
   * Collision-aware placement. Each note goes to the nearest free spot around its dot, trying rings of
   * growing radius in 16 directions; beyond the first ring a leader line joins the dot to the note.
   * A spot is free when the note's box (plus padding) holds no other note, no dot, no sampled point
   * of either path or of an arrowhead, and stays inside the plot. "Recession starts" notes go first.
   * If no spot is free (very crowded CMAs), the spot with the fewest hits wins.
   * Positions come from the data (not from the DOM), so this works mid-transition; each note's
   * datum gets .prev (where it was drawn) and .pos (where it goes). Returns the leader lines.
   */
  function resolveNotes(sel) {
    const placed = [], leaders = [];
    // obstacles: [x, y, radius]
    const obst = CRISIS_KEYS.flatMap((c) => pts[c].map((d) => [x(d.u), y(d.v), (d.k === 0 ? 5 : 3.2) + 1.5]));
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
    const nodes = sel.nodes().sort((m, n) => d3.select(n).datum().strong - d3.select(m).datum().strong);
    for (const node of nodes) {
      const t = d3.select(node), n = t.datum();
      n.prev = t.attr("x") == null ? null : { x: +t.attr("x"), y: +t.attr("y"), anchor: t.attr("text-anchor") };
      t.interrupt("q4");
      const px = x(n.d.u), py = y(n.d.v);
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
      n.pos = { x: px + dx, y: py + dy, anchor };
      const b = node.getBBox();
      placed.push(b);
      if (r > 10) {   // leader from the edge of the dot to the nearest point of the note
        const lx = Math.max(b.x, Math.min(px, b.x + b.width));
        const ly = Math.max(b.y, Math.min(py, b.y + b.height));
        const d = Math.hypot(lx - px, ly - py) || 1;
        for (let f = 0.1; f < 1; f += 0.1) obst.push([px + (lx - px) * f, py + (ly - py) * f, 1.5]);   // later notes avoid it
        leaders.push({ id: n.id, c: n.c, x1: px + ((lx - px) * 5) / d, y1: py + ((ly - py) * 5) / d, x2: lx, y2: ly });
      }
    }
    return leaders;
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

  function drawK(k, animate) {
    const cur = CRISIS_KEYS.map((c) => pts[c].find((d) => d.k === k)).filter(Boolean);
    const dots = gCur.selectAll("circle").data(cur, (d) => d.c)
      .join((e) => e.append("circle").attr("r", 8).attr("stroke", "#fff").attr("stroke-width", 2.2)
        .attr("pointer-events", "none").attr("cx", (d) => x(d.u)).attr("cy", (d) => y(d.v)))
      .attr("fill", (d) => CRISES[d.c].color);
    const dur = animate ? motion(animate === "cma" ? 380 : 200) : 0;
    (dur ? dots.transition("q4").duration(dur).ease(d3.easeCubicInOut) : dots.interrupt("q4"))
      .attr("cx", (d) => x(d.u)).attr("cy", (d) => y(d.v));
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

  // The panel stays laid out while the other view is shown (visibility, not display), so
  // text can always be measured and the chart is updated in place, even when hidden.
  function update(st, changed) {
    const c = st.selectedCMA || PROVINCE;
    if (c !== code) {
      const animate = code !== null;
      code = c;
      title.textContent = `${code === PROVINCE ? "Ontario" : `${SHORT[code]} CMA`} — do caseloads track unemployment?`;
      build(animate);
      drawK(st.k, animate && "cma");
    } else if (!changed || changed.has("k")) {
      drawK(st.k, !!changed);
    }
  }
  store.subscribe((st, changed) => { if (changed.has("k") || changed.has("selectedCMA")) update(st, changed); });
  update(store.get(), null);
}
