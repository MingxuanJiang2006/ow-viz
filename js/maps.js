// ==========================================================================
// Twin choropleth maps (2008 recession | COVID-19) + shared legend.
// Reusable: Step 2 mounts the full version, Step 3 a compact one.
// Everything is driven by store { k, selectedCMA, hoverCMA }.
//
//   import { mountTwinMaps } from "./maps.js";
//   await mountTwinMaps(el, { compact: false, legend: true });
//
// Layout follows make_figures.py (frames fig2a–2d): map extent, label
// offsets and leader lines, Northern Ontario inset in the upper-left corner.
// ==========================================================================
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import {
  CRISES, CRISIS_KEYS, PROVINCE, NORTH, MAP_LABEL, MAP_LABEL_COMPACT, SHORT, LABEL_OFFSETS, LABEL_OFFSETS_COMPACT, MAP_EXTENT,
  MAP_COLORS, BREAK_LABELS, CLASS_LABELS, mapClass, mapColor, signed, kLabel, calendarLabel,
} from "./config.js";
import { loadCore, loadGeo } from "./data.js";
import { store } from "./state.js";

// map canvas in "mock inches" (3.85 × 3.55 in) scaled to px
const IN = 145.45;
const MW = 3.85 * IN, MH = 3.55 * IN;
const INSET = { x: 0.05, y: 0.05, w: 1.45, h: 1.3 };
const PANEL = (INSET.w - 0.15) / 2;  // each Northern panel is square

let uid = 0;

export async function mountTwinMaps(el, { compact = false, legend = true } = {}) {
  const [data, geo] = await Promise.all([loadCore(), loadGeo()]);
  const id = ++uid;
  const features = geo.cma.features;
  const south = features.filter((f) => !NORTH.includes(f.properties.cma_code));
  const north = NORTH.map((c) => features.find((f) => f.properties.cma_code === c));

  // ---------------------------------------------------------------- projection (equal scale, fit EXTENT)
  const [minx, maxx, miny, maxy] = MAP_EXTENT;
  const s = Math.max((maxx - minx) / MW, (maxy - miny) / MH);
  const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
  const proj = d3.geoIdentity().reflectY(true).scale(1 / s).translate([MW / 2 - cx / s, MH / 2 + cy / s]);
  const path = d3.geoPath(proj);
  const P = ([X, Y]) => proj([X, Y]);

  el.classList.add("twin-maps-wrap");
  if (compact) el.classList.add("compact");
  el.innerHTML = `<div class="twin-maps"></div>${legend ? `<div class="map-legend"></div>` : ""}`;
  const grid = d3.select(el).select(".twin-maps");
  let legendClass = null;   // legend hover: highlight one class on both maps

  const maps = CRISIS_KEYS.map((crisis) => buildMap(crisis));
  const legendApi = legend ? buildLegend(el.querySelector(".map-legend")) : null;

  // ---------------------------------------------------------------- one map
  function buildMap(crisis) {
    const panel = grid.append("div").attr("class", `map-panel${compact ? " compact" : ""}`);
    panel.append("h3").attr("class", "map-title").text(CRISES[crisis].label);
    const sub = panel.append("p").attr("class", "map-sub").attr("aria-hidden", "true");
    const svg = panel.append("svg").attr("class", "map-svg")
      .attr("viewBox", `0 0 ${MW} ${MH}`).attr("role", "img");
    const tip = panel.append("div").attr("class", "map-tip").style("display", "none");

    const clip = `map-clip-${id}-${crisis}`;
    svg.append("clipPath").attr("id", clip).append("rect").attr("width", MW).attr("height", MH);
    const root = svg.append("g").attr("clip-path", `url(#${clip})`);
    root.append("rect").attr("class", "map-frame").attr("width", MW).attr("height", MH);
    root.append("path").datum(geo.quebec).attr("class", "map-quebec").attr("d", path);
    root.append("path").datum(geo.ontario).attr("class", "map-land").attr("d", path);

    const cmaSel = root.append("g").selectAll("path").data(south).join("path")
      .attr("class", "map-cma").attr("d", path);
    const hoverPath = root.append("path").attr("class", "map-hover");
    const selPath = root.append("path").attr("class", "map-selected");

    // labels + leader lines (offsets in km from make_figures.py)
    const labels = root.append("g");
    for (const f of south) {
      const code = f.properties.cma_code;
      const [dx, dy, anchor] = (compact ? LABEL_OFFSETS_COMPACT : LABEL_OFFSETS)[code];
      const a = P([f.properties.lx, f.properties.ly]);
      const t = P([f.properties.lx + dx * 1e3, f.properties.ly + dy * 1e3]);
      const lines = [].concat((compact ? MAP_LABEL_COMPACT : MAP_LABEL)[code]);
      const fs = compact ? 16.5 : 12.5, lh = fs * 0.98;
      // leader: from the anchor to the near edge of the label block, shortened 2 px at the label
      const ang = Math.atan2(t[1] - a[1], t[0] - a[0]);
      const len = Math.hypot(t[0] - a[0], t[1] - a[1]) - 4;
      labels.append("line").attr("class", "map-leader")
        .attr("x1", a[0]).attr("y1", a[1])
        .attr("x2", a[0] + Math.cos(ang) * len).attr("y2", a[1] + Math.sin(ang) * len);
      const txt = labels.append("text").attr("class", "map-label").attr("data-code", code)
        .attr("text-anchor", anchor).attr("x", t[0])
        .attr("y", t[1] - ((lines.length - 1) * lh) / 2).attr("dominant-baseline", "central");
      lines.forEach((ln, i) => txt.append("tspan").attr("x", t[0]).attr("dy", i ? lh : 0).text(ln));
    }

    // Northern Ontario inset
    const ins = svg.append("g").attr("transform", `translate(${INSET.x * IN},${INSET.y * IN})`);
    ins.append("rect").attr("class", "inset-frame").attr("width", INSET.w * IN).attr("height", INSET.h * IN);
    ins.append("text").attr("class", "inset-title").attr("text-anchor", "middle")
      .attr("x", (INSET.w * IN) / 2).attr("y", 15)
      .call((t) => {
        t.append("tspan").attr("x", (INSET.w * IN) / 2).text("Inset: Northern Ontario");
        t.append("tspan").attr("x", (INSET.w * IN) / 2).attr("dy", "1.05em").text("(enlarged, own scale)");
      });
    const insetParts = north.map((f, j) => {
      const code = f.properties.cma_code;
      const [[bx0, by0], [bx1, by1]] = d3.geoPath(d3.geoIdentity()).bounds(f);
      const half = Math.max(bx1 - bx0, by1 - by0) * 0.6;
      const pc = [(bx0 + bx1) / 2, (by0 + by1) / 2];
      const side = PANEL * IN, ss = (2 * half) / side;
      const pj = d3.geoIdentity().reflectY(true).scale(1 / ss)
        .translate([side / 2 - pc[0] / ss, side / 2 + pc[1] / ss]);
      const pp = d3.geoPath(pj);
      const gx = (0.05 + j * (PANEL + 0.05)) * IN, gy = (0.42 - INSET.y) * IN;
      const g = ins.append("g").attr("transform", `translate(${gx},${gy})`);
      const cid = `inset-clip-${id}-${crisis}-${code}`;
      g.append("clipPath").attr("id", cid).append("rect").attr("width", side).attr("height", side);
      const gc = g.append("g").attr("clip-path", `url(#${cid})`);
      gc.append("path").datum(geo.ontario).attr("class", "map-land").attr("d", pp);
      const cmaPath = gc.append("path").datum(f).attr("class", "map-cma").attr("d", pp);
      const hov = gc.append("path").datum(f).attr("class", "map-hover").attr("d", pp).attr("display", "none");
      const sel = gc.append("path").datum(f).attr("class", "map-selected").attr("d", pp).attr("display", "none");
      const lines = [].concat(MAP_LABEL[code]);
      const lt = ins.append("text").attr("class", "inset-label map-label").attr("data-code", code)
        .attr("text-anchor", "middle").attr("x", gx + side / 2);
      lines.forEach((ln, i) => lt.append("tspan").attr("x", gx + side / 2)
        .attr("y", INSET.h * IN - 6 - (lines.length - 1 - i) * (compact ? 15 : 12)).text(ln));
      return { code, cmaPath, hov, sel };
    });

    const allCma = svg.selectAll(".map-cma");

    // ---------------------------------------------------------------- interaction
    allCma
      .on("pointerenter", (event, f) => {
        store.set({ hoverCMA: f.properties.cma_code });
        showTip(event, f.properties.cma_code);
      })
      .on("pointermove", (event, f) => showTip(event, f.properties.cma_code))
      .on("pointerleave", () => { store.set({ hoverCMA: null }); tip.style("display", "none"); })
      .on("click", (event, f) => {
        const code = f.properties.cma_code;
        store.set({ selectedCMA: store.get().selectedCMA === code ? null : code });
        showTip(event, code);
      });

    function showTip(event, code) {
      const k = store.get().k;
      const v08 = data.value(code, "2008", k), vcv = data.value(code, "covid", k);
      const selected = store.get().selectedCMA === code;
      tip.html(`<div class="name">${SHORT[code]}</div>
        <div class="q">Quarter ${kLabel(k)} · ${calendarLabel("2008", k)} / ${calendarLabel("covid", k)}</div>
        <div>2008 recession: <span class="v08">${signed(v08, 1)}%</span></div>
        <div>COVID-19: <span class="vcv">${signed(vcv, 1)}%</span></div>
        <div class="hint">${selected ? "Click to clear the selection" : "Click to see its trends"}</div>`)
        .style("display", null);
      const box = panel.node().getBoundingClientRect();
      const tw = tip.node().offsetWidth, th = tip.node().offsetHeight;
      let x = event.clientX - box.left + 16, y = event.clientY - box.top + 16;
      if (x + tw > box.width - 4) x = event.clientX - box.left - tw - 16;
      if (y + th > box.height - 4) y = event.clientY - box.top - th - 16;
      tip.style("left", `${x}px`).style("top", `${y}px`);
    }

    // ---------------------------------------------------------------- render
    function render(st, changed = null) {
      const all = !changed;
      if (all || changed.has("k")) {
        allCma.style("fill", (f) => mapColor(data.value(f.properties.cma_code, crisis, st.k)));
        describe(st.k);
      }
      if (all || changed.has("hoverCMA")) {
        const h = south.find((f) => f.properties.cma_code === st.hoverCMA);
        hoverPath.attr("d", h ? path(h) : null);
        insetParts.forEach((p) => p.hov.attr("display", p.code === st.hoverCMA ? null : "none"));
      }
      if (all || changed.has("selectedCMA")) {
        const f = south.find((f) => f.properties.cma_code === st.selectedCMA);
        selPath.attr("d", f ? path(f) : null);
        insetParts.forEach((p) => p.sel.attr("display", p.code === st.selectedCMA ? null : "none"));
        svg.selectAll(".map-label").classed("sel", function () { return this.dataset.code === st.selectedCMA; });
      }
      allCma.classed("dim", (f) =>
        legendClass != null && mapClass(data.value(f.properties.cma_code, crisis, st.k)) !== legendClass);
    }

    /** Subtitle + aria-label: a text summary of the map at quarter k. */
    function describe(k) {
      const vals = data.cmas.map((c) => ({ ...c, v: data.value(c.code, crisis, k) }));
      const above = vals.filter((d) => d.v >= 5).length;
      const below = vals.filter((d) => d.v < -5).length;
      const hi = d3.greatest(vals, (d) => d.v), lo = d3.least(vals, (d) => d.v);
      const prov = data.value(PROVINCE, crisis, k);
      sub.html(`Ontario overall <b>${signed(prov, 1)}%</b> · ` +
        (below > above ? `<b>${below}</b> of 15 CMAs below −5%` : `<b>${above}</b> of 15 CMAs above +5%`));
      svg.attr("aria-label", `${CRISES[crisis].label} map at quarter ${kLabel(k)} ` +
        `(${calendarLabel(crisis, k)}). Ontario overall ${signed(prov, 1)}%. ${above} of 15 CMAs above +5% ` +
        `and ${below} below −5% of their baseline. Highest: ${hi.name} ${signed(hi.v, 1)}%. ` +
        `Lowest: ${lo.name} ${signed(lo.v, 1)}%.`);
    }

    return { render };
  }

  // ---------------------------------------------------------------- legend
  function buildLegend(node) {
    const LW = 760, sw = LW / MAP_COLORS.length, top = 44;
    const root = d3.select(node);
    root.append("p").attr("class", "legend-title")
      .text("Colour: % change in OW caseload from baseline at the slider quarter (smoothed; one scale for both maps)");
    const svg = root.append("svg").attr("viewBox", `0 -2 ${LW} ${top + 64}`)
      .attr("role", "group").attr("aria-label", "Colour legend. Hover a colour to highlight its CMAs on both maps.");
    // header for the count row, so "3 · 0" reads as "3 CMAs in 2008, 0 in COVID-19"
    svg.append("text").attr("class", "count-head").attr("x", LW / 2).attr("y", 12).attr("text-anchor", "middle")
      .html(`Number of CMAs in each colour: <tspan class="t2008" font-weight="700">2008</tspan> · ` +
        `<tspan class="tcovid" font-weight="700">COVID-19</tspan>`);
    const counts = svg.append("g");
    svg.selectAll("rect.swatch").data(MAP_COLORS).join("rect").attr("class", "swatch")
      .attr("x", (d, i) => i * sw).attr("y", top).attr("width", sw).attr("height", 18).attr("fill", (d) => d)
      .on("pointerenter", (e, d) => { legendClass = MAP_COLORS.indexOf(d); renderAll(); })
      .on("pointerleave", () => { legendClass = null; renderAll(); });
    BREAK_LABELS.forEach((lab, i) => {
      const x = (i + 1) * sw;
      svg.append("line").attr("x1", x).attr("x2", x).attr("y1", top + 18).attr("y2", top + 24)
        .attr("stroke", "#555").attr("stroke-width", 0.8);
      svg.append("text").attr("class", "tick-text").attr("text-anchor", "middle")
        .attr("x", x).attr("y", top + 38).text(lab);
    });
    svg.append("text").attr("class", "end-text").attr("x", 0).attr("y", top + 58).text("← below baseline");
    svg.append("text").attr("class", "end-text").attr("x", LW).attr("y", top + 58)
      .attr("text-anchor", "end").text("above baseline →");
    svg.append("text").attr("class", "note-text").attr("x", LW / 2).attr("y", top + 58).attr("text-anchor", "middle")
      .text("Each class includes its lower bound (e.g. exactly +5% is light orange).");

    // per-class CMA counts above each swatch: "2008 · COVID-19"
    function render(k) {
      const n = (crisis) => d3.rollup(data.cmas, (v) => v.length, (c) => mapClass(data.value(c.code, crisis, k)));
      const a = n("2008"), b = n("covid");
      counts.selectAll("text").data(MAP_COLORS).join("text").attr("class", "count")
        .attr("text-anchor", "middle").attr("x", (d, i) => i * sw + sw / 2).attr("y", top - 7)
        .html((d, i) => `<tspan class="t2008">${a.get(i) || 0}</tspan>` +
          ` · <tspan class="tcovid">${b.get(i) || 0}</tspan>`);
      node.querySelector("svg").setAttribute("aria-label", "Colour legend. Hover a colour to highlight its CMAs on " +
        "both maps. CMAs per colour, 2008 / COVID-19: " +
        MAP_COLORS.map((c, i) => `${CLASS_LABELS[i]}: ${a.get(i) || 0} / ${b.get(i) || 0}`).join("; ") + ".");
    }
    return { render };
  }

  function renderAll(st = store.get(), changed = null) {
    maps.forEach((m) => m.render(st, changed));
    if (legendApi && (!changed || changed.has("k"))) legendApi.render(st.k);
  }

  store.subscribe((st, changed) => {
    if (["k", "hoverCMA", "selectedCMA"].some((key) => changed.has(key))) renderAll(st, changed);
  });
  renderAll();
}
