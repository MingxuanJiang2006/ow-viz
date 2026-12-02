// ==========================================================================
// Step 3 · Q3 · Who is on Ontario Works.
// For the selected CMA (or Ontario), one row per demographic group:
//   - dot plot: 2008 vs COVID-19 at the slider quarter k (same x scale for all rows)
//   - small line chart: the group over k = −16…+20, cursor at k
// Measure: change in the group's share of the caseload (pp, default) or the
// group's own caseload % change from baseline (same measure as the maps).
// Data contract: README → "Q3 data". Takeaway text: config.js → TAKEAWAYS.q3.
// ==========================================================================
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import {
  K_MIN, K_MAX, CRISES, CRISIS_KEYS, PROVINCE, SHORT, TAKEAWAYS, Q3_DIMENSIONS,
  signed, kLabel, calendarLabel,
} from "./config.js";
import { loadQ3 } from "./data.js";
import { store } from "./state.js";

const MEASURES = {
  pp: { label: "Share of caseload", unit: "pp", key: "pp", digits: 1,
        axis: "Change in share of caseload (percentage points, pp)",
        note: "Change in each group's share of the caseload, in percentage points (pp), from its average share in " +
              "the baseline year (2007 or 2019); the small text under each value gives the baseline share → the share at " +
              "this quarter. Shares within a dimension add to 100%, so the changes add to " +
              "about zero: one group's gain is another's loss. Smoothed (2×4 moving average)." },
  pct: { label: "Number of cases", unit: "%", key: "pct", digits: 1,
         axis: "Change in the group's cases since baseline (%)",
         note: "Change in each group's number of cases from its own baseline (2007 or 2019 average), in %. " +
               "Same measure as the maps. Smoothed (2×4 moving average)." },
};

const W = 880, ROW = 74, TOP = 54, BOTTOM = 46;
const COL = { label: 0, labelW: 190, dot0: 210, dot1: 500, sp0: 548, sp1: 870 };

// ---- label placement for the dot plot -------------------------------------
// Each dot gets its value label ("+12.8 pp") and, in the share view, the shares under it
// ("55% → 68%"). Candidates are tried in order (two lines on the natural sides, then on the
// other sides, then one line, then one line stacked above/below); the first with no clash
// against the other label, the dots, the row label column or the small charts wins.
// The shares are always in the dot's tooltip, so dropping the second line loses nothing.
const ctx = document.createElement("canvas").getContext("2d");
function textW(str, size, weight) {
  ctx.font = `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`;
  return ctx.measureText(str).width;
}
function labelEnd(grp, base) {
  const w1 = textW(grp, 14.5, 700);
  const w2 = base.every(Number.isFinite) ? textW(`Baseline share ${Math.round(base[0])}% · ${Math.round(base[1])}%`, 12, 400) : 0;
  return 8 + Math.max(w1, w2);
}
function placeLabels(xs, hiIdx, vals, subs, left, cy) {
  const L = left + 6, R = COL.sp0 - 10, pad = 2;
  const lo = 1 - hiIdx;
  const sideSets = [[true, false], [true, true], [false, false], [false, true]]; // [hi right?, lo right?]
  const cands = [];
  const hasSub = subs.every(Boolean);
  for (const two of hasSub ? [true, false] : [false])
    for (const [hr, lr] of sideSets) cands.push({ two, side: { [hiIdx]: hr, [lo]: lr }, dy: { [hiIdx]: 0, [lo]: 0 } });
  for (const [hr, lr] of sideSets)
    for (const d of [-15, 15]) cands.push({ two: false, side: { [hiIdx]: hr, [lo]: lr }, dy: { [hiIdx]: d, [lo]: -d } });
  const box = (j, c) => {
    const w = Math.max(textW(vals[j], 13, 700), c.two ? textW(subs[j], 12, 400) : 0);
    const x0 = c.side[j] ? xs[j] + 11 : xs[j] - 11 - w;
    const y0 = c.two ? cy - 13 : cy + c.dy[j] - 7, y1 = c.two ? cy + 17 : cy + c.dy[j] + 7;
    return { x0, x1: x0 + w, y0, y1 };
  };
  const hit = (a, b) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 && b.y0 < a.y1;
  const dots = xs.map((x) => ({ x0: x - 8, x1: x + 8, y0: cy - 8, y1: cy + 8 }));
  let best = null, bestScore = Infinity;
  for (const c of cands) {
    const b = [0, 1].map((j) => box(j, c));
    let score = 0;
    for (const bb of b) {
      if (bb.x0 < L) score += L - bb.x0;
      if (bb.x1 > R) score += bb.x1 - R;
      for (const d of dots) if (hit(bb, d)) score += 50;
    }
    if (hit(b[0], b[1])) score += 100;
    if (score === 0) { best = c; break; }
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return [0, 1].map((j) => ({ right: best.side[j], two: best.two, dy: best.dy[j] }));
}

export async function mount(el) {
  const q3 = await loadQ3();
  const dims = Object.keys(Q3_DIMENSIONS).filter((d) => q3.dimensions.includes(d))
    .concat(q3.dimensions.filter((d) => !(d in Q3_DIMENSIONS)));
  let dim = dims.includes("Months on assistance") ? "Months on assistance" : dims[0];
  let measure = "pp";

  el.classList.toggle("placeholder", q3.placeholder);
  el.innerHTML = `
    <h3 class="q-title"></h3>
    <p class="q-unit"><b>pp = percentage points:</b> a group going from 56% to 68% of the caseload is +12 pp.</p>
    <p class="q-takeaway">${q3.placeholder ? "Takeaway hidden while placeholder data is shown (the text lives in TAKEAWAYS.q3 in js/config.js)." : TAKEAWAYS.q3}</p>
    <div class="q-controls">
      <div class="seg" role="radiogroup" aria-label="Demographic dimension">
        ${dims.map((d) => `<button type="button" role="radio" data-dim="${d}">${d}</button>`).join("")}
      </div>
      <div class="seg" role="radiogroup" aria-label="Measure">
        ${Object.entries(MEASURES).map(([k, m]) => `<button type="button" role="radio" data-m="${k}">${m.label}</button>`).join("")}
      </div>
    </div>
    <p class="q-dimdef"></p>
    <div class="q-chart"></div>
    <p class="caption q-note"></p>
    ${q3.placeholder ? `<div class="watermark" aria-hidden="true">PLACEHOLDER DATA</div>
      <p class="placeholder-flag" role="note">Placeholder data: these values are invented and show the layout only.</p>` : ""}`;

  const title = el.querySelector(".q-title");
  const note = el.querySelector(".q-note");
  const dimdef = el.querySelector(".q-dimdef");
  const dimBtns = [...el.querySelectorAll("[data-dim]")];
  const mBtns = [...el.querySelectorAll("[data-m]")];
  const radios = (btns, attr, value) => btns.forEach((b) => {
    const on = b.dataset[attr] === value;
    b.setAttribute("aria-checked", on);
    b.tabIndex = on ? 0 : -1;
  });
  const radioKeys = (btns, onPick) => btns.forEach((b, i) => {
    b.addEventListener("click", () => onPick(b));
    b.addEventListener("keydown", (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const nb = btns[(i + d + btns.length) % btns.length];
      onPick(nb); nb.focus();
    });
  });
  radioKeys(dimBtns, (b) => { dim = b.dataset.dim; render(); });
  radioKeys(mBtns, (b) => { measure = b.dataset.m; render(); });

  const svg = d3.select(el.querySelector(".q-chart")).append("svg").attr("role", "img");
  const xs = d3.scaleLinear([K_MIN, K_MAX], [COL.sp0, COL.sp1]);

  // hover/click on the small charts: guide on every row, click moves the slider
  const hoverG = svg.append("g").attr("pointer-events", "none").attr("display", "none");
  const body = svg.insert("g", ":first-child");

  function render() {
    const st = store.get(), k = st.k;
    const code = st.selectedCMA || PROVINCE;
    const m = MEASURES[measure];
    const groups = q3.groups(dim);
    const H = TOP + groups.length * ROW + BOTTOM;
    radios(dimBtns, "dim", dim);
    radios(mBtns, "m", measure);
    title.textContent = `${code === PROVINCE ? "Ontario" : `${SHORT[code]} CMA`} — who is on Ontario Works`;
    note.textContent = m.note;
    dimdef.textContent = `${dim}: ${Q3_DIMENSIONS[dim] || ""}.`;

    // series per crisis × group
    const S = {};
    for (const c of CRISIS_KEYS) {
      const rows = q3.rows(code, c, dim);
      S[c] = d3.group(rows, (r) => r.group);
    }
    const all = CRISIS_KEYS.flatMap((c) => [...S[c].values()].flat().map((r) => r[m.key])).filter(Number.isFinite);
    const ext = Math.max(1, d3.max(all, Math.abs) || 1);
    const xd = d3.scaleLinear([-ext, ext], [COL.dot0, COL.dot1]).nice();
    const ys = d3.scaleLinear(xd.domain(), [ROW - 14, 10]);
    const fmt = (v) => `${signed(v, m.digits)}${m.unit === "%" ? "%" : " pp"}`;
    // share at k = baseline share + smoothed pp change (so the two numbers always agree)
    const shareText = (base, pp) => Number.isFinite(base) ? `${Math.round(base)}% → ${Math.round(base + pp)}%` : "";
    const tipText = (c, grp, r, val) => {
      const yr = c === "2008" ? "2007" : "2019";
      if (measure === "pp") {
        const base = r?.baseShare;
        return Number.isFinite(base)
          ? `${CRISES[c].label}: ${base.toFixed(1)}% of cases in ${yr} → ${(base + val).toFixed(1)}% at quarter ${kLabel(k)} (${fmt(val)})`
          : `${CRISES[c].label}: ${fmt(val)}`;
      }
      return `${CRISES[c].label}: number of cases ${fmt(val)} compared with the ${yr} average`;
    };

    svg.attr("viewBox", `0 0 ${W} ${H}`);
    body.selectAll("*").remove();

    // headings + legend
    body.append("text").attr("class", "q-colhead").attr("x", (COL.dot0 + COL.dot1) / 2).attr("y", 16)
      .attr("text-anchor", "middle").text(`At quarter ${kLabel(k)}  (${calendarLabel("2008", k)} / ${calendarLabel("covid", k)})`);
    body.append("text").attr("class", "q-colhead").attr("x", (COL.sp0 + COL.sp1) / 2).attr("y", 16)
      .attr("text-anchor", "middle").text("Over time (click to move the slider)");
    const lg = body.append("g").attr("transform", `translate(${COL.dot0},${34})`);
    CRISIS_KEYS.forEach((c, i) => {
      const g = lg.append("g").attr("transform", `translate(${i * 150},0)`);
      g.append("circle").attr("r", 5.5).attr("fill", CRISES[c].color);
      g.append("text").attr("class", "q-legend").attr("x", 10).attr("dy", "0.35em").text(CRISES[c].label);
    });

    groups.forEach((grp, i) => {
      const y0 = TOP + i * ROW;
      const row = body.append("g").attr("transform", `translate(0,${y0})`);
      if (i % 2 === 0) row.append("rect").attr("class", "q-row-bg").attr("x", 0).attr("width", W).attr("height", ROW);
      // label
      const base = CRISIS_KEYS.map((c) => S[c].get(grp)?.[0]?.baseShare);
      row.append("text").attr("class", "q-group").attr("x", 8).attr("y", ROW / 2 - 6).text(grp);
      if (base.every(Number.isFinite)) {
        row.append("text").attr("class", "q-base").attr("x", 8).attr("y", ROW / 2 + 13)
          .text(`Baseline share ${Math.round(base[0])}% · ${Math.round(base[1])}%`)
          .append("title").text(`Share of cases in the baseline year: ${base[0].toFixed(1)}% in 2007, ${base[1].toFixed(1)}% in 2019`);
      }
      // dot plot
      const cy = ROW / 2;
      row.append("line").attr("class", "q-zero").attr("x1", xd(0)).attr("x2", xd(0)).attr("y1", 6).attr("y2", ROW - 6);
      const v = CRISIS_KEYS.map((c) => S[c].get(grp)?.[k - K_MIN]?.[m.key]);
      if (v.every(Number.isFinite)) {
        row.append("line").attr("class", "q-conn").attr("x1", xd(v[0])).attr("x2", xd(v[1])).attr("y1", cy).attr("y2", cy);
        const hiIdx = v[0] >= v[1] ? 0 : 1;
        const tips = CRISIS_KEYS.map((c, j) => tipText(c, grp, S[c].get(grp)?.[k - K_MIN], v[j]));
        row.append("title").text(`${grp} at quarter ${kLabel(k)}\n${tips.join("\n")}`);
        const subs = CRISIS_KEYS.map((c, j) => (measure === "pp" ? shareText(S[c].get(grp)?.[0]?.baseShare, v[j]) : ""));
        const place = placeLabels(v.map(xd), hiIdx, v.map(fmt), subs, labelEnd(grp, base), cy);
        CRISIS_KEYS.forEach((c, j) => {
          row.append("circle").attr("class", "q-dot").attr("r", 7).attr("cx", xd(v[j])).attr("cy", cy)
            .attr("fill", CRISES[c].color).append("title").text(tips[j]);
          const p = place[j], x = xd(v[j]) + (p.right ? 11 : -11), anchor = p.right ? "start" : "end";
          row.append("text").attr("class", "q-val").attr("fill", CRISES[c].color)
            .attr("x", x).attr("y", cy + p.dy + (p.two ? -6 : 0)).attr("dy", "0.35em")
            .attr("text-anchor", anchor).text(fmt(v[j]));
          if (p.two) row.append("text").attr("class", "q-share").attr("fill", CRISES[c].color)
            .attr("x", x).attr("y", cy + 10).attr("dy", "0.35em").attr("text-anchor", anchor).text(subs[j]);
        });
      } else {
        row.append("text").attr("class", "q-base").attr("x", (COL.dot0 + COL.dot1) / 2).attr("y", cy)
          .attr("text-anchor", "middle").text("No data for this quarter");
      }
      // small multiple
      const sp = row.append("g");
      for (const c of CRISIS_KEYS) {
        const b = CRISES[c].band;
        sp.append("rect").attr("x", xs(b[0])).attr("width", xs(b[1]) - xs(b[0])).attr("y", 6).attr("height", ROW - 12)
          .attr("fill", CRISES[c].bandColor).attr("opacity", CRISES[c].bandOpacity);
      }
      sp.append("line").attr("class", "q-zero").attr("x1", COL.sp0).attr("x2", COL.sp1).attr("y1", ys(0)).attr("y2", ys(0));
      for (const c of CRISIS_KEYS) {
        const rows = (S[c].get(grp) || []).filter((r) => Number.isFinite(r[m.key]));
        sp.append("path").datum(rows).attr("class", `q-spark ${c === "2008" ? "c2008" : "ccovid"}`)
          .attr("d", d3.line().defined((r) => Number.isFinite(r[m.key])).x((r) => xs(r.k)).y((r) => ys(r[m.key])));
        const r = S[c].get(grp)?.[k - K_MIN];
        if (r && Number.isFinite(r[m.key])) {
          sp.append("circle").attr("r", 3.5).attr("cx", xs(k)).attr("cy", ys(r[m.key])).attr("fill", CRISES[c].color);
        }
      }
      sp.append("line").attr("class", "k-line").attr("x1", xs(k)).attr("x2", xs(k)).attr("y1", 4).attr("y2", ROW - 4);
    });

    // axes
    const yAxis = TOP + groups.length * ROW;
    body.append("g").attr("class", "axis").attr("transform", `translate(0,${yAxis})`)
      .call(d3.axisBottom(xd).ticks(5).tickFormat((d) => (d ? `${signed(d)}` : "0")).tickSizeOuter(0));
    body.append("text").attr("class", "q-axis-title").attr("x", (COL.dot0 + COL.dot1) / 2).attr("y", yAxis + 38)
      .attr("text-anchor", "middle").text(m.axis);
    body.append("g").attr("class", "axis").attr("transform", `translate(0,${yAxis})`)
      .call(d3.axisBottom(xs).tickValues([-16, -8, 0, 8, 16, 20]).tickFormat(kLabel).tickSizeOuter(0));
    body.append("text").attr("class", "q-axis-title").attr("x", (COL.sp0 + COL.sp1) / 2).attr("y", yAxis + 38)
      .attr("text-anchor", "middle").text("Quarters since recession began (rows use the dot-plot scale)");

    // hover / click surface over the small charts
    body.append("rect").attr("fill", "transparent").style("cursor", "pointer")
      .attr("x", COL.sp0).attr("width", COL.sp1 - COL.sp0).attr("y", TOP).attr("height", groups.length * ROW)
      .on("pointermove", (event) => {
        const kk = Math.max(K_MIN, Math.min(K_MAX, Math.round(xs.invert(d3.pointer(event, svg.node())[0]))));
        hoverG.attr("display", null).selectAll("*").remove();
        hoverG.append("line").attr("class", "hover-guide").attr("x1", xs(kk)).attr("x2", xs(kk))
          .attr("y1", TOP).attr("y2", yAxis);
        hoverG.append("text").attr("class", "q-hover").attr("x", xs(kk)).attr("y", TOP - 4)
          .attr("text-anchor", xs(kk) > COL.sp1 - 60 ? "end" : "middle").text(`Quarter ${kLabel(kk)}`);
      })
      .on("pointerleave", () => hoverG.attr("display", "none"))
      .on("click", (event) => {
        store.set({ k: Math.round(xs.invert(d3.pointer(event, svg.node())[0])) });
      });
    svg.node().appendChild(hoverG.node());

    // text alternative
    const desc = groups.map((g) => {
      const vv = CRISIS_KEYS.map((c) => S[c].get(g)?.[k - K_MIN]?.[m.key]);
      if (measure !== "pp") return `${g}: 2008 ${fmt(vv[0])}, COVID-19 ${fmt(vv[1])}`;
      const bb = CRISIS_KEYS.map((c) => S[c].get(g)?.[0]?.baseShare);
      return `${g}: 2008 ${shareText(bb[0], vv[0])} (${fmt(vv[0])}), COVID-19 ${shareText(bb[1], vv[1])} (${fmt(vv[1])})`;
    }).join("; ");
    svg.attr("aria-label", `${title.textContent}. ${dim}, ${m.label.toLowerCase()} at quarter ${kLabel(k)}. ${desc}.`);
  }

  store.subscribe((st, changed) => {
    if (changed.has("k") || changed.has("selectedCMA")) render();
  });
  render();
}
