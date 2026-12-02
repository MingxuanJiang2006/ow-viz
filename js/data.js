// ==========================================================================
// Data loaders. Call loadCore() once; every step reads from the returned object.
//
//   const data = await loadCore();
//   data.series("535", "2008")      -> [{k, quarter, cases, raw, smooth}, ...] for k = -16..20
//   data.value("535", "covid", 6)   -> smoothed % change at k
//   data.cmas                       -> [{code, name}] (15 CMAs, no province)
//   data.geo                        -> {cma, ontario, quebec} GeoJSON (loaded by loadGeo())
//
//   const q3 = await loadQ3();  q3.rows(code, crisis, dimension) -> rows sorted by group then k
//                               q3.groups(dimension) -> group labels in file order; q3.placeholder -> bool
//   const q4 = await loadQ4();  q4.rate(code, crisis, k) -> unemployment rate; q4.placeholder -> bool
// ==========================================================================
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import { K_MIN, SHORT, PROVINCE, DATA_FILES } from "./config.js";

let core = null;

export async function loadCore() {
  if (core) return core;
  const rows = await d3.csv("data/series.csv", (r) => ({
    code: r.cma_code,
    crisis: r.crisis,
    k: +r.k,
    quarter: r.quarter,
    cases: +r.cases,
    raw: +r.pct_raw,
    smooth: +r.pct_smooth,
  }));
  const byKey = d3.group(rows, (r) => `${r.code}|${r.crisis}`);
  for (const arr of byKey.values()) arr.sort((a, b) => a.k - b.k);

  const codes = [...new Set(rows.map((r) => r.code))].filter((c) => c !== PROVINCE);
  core = {
    rows,
    series: (code, crisis) => byKey.get(`${code}|${crisis}`) || [],
    point: (code, crisis, k) => byKey.get(`${code}|${crisis}`)?.[k - K_MIN],
    value: (code, crisis, k) => byKey.get(`${code}|${crisis}`)?.[k - K_MIN]?.smooth,
    cmas: codes.map((code) => ({ code, name: SHORT[code] || code }))
               .sort((a, b) => a.name.localeCompare(b.name)),
    geo: null,
  };
  return core;
}

export async function loadGeo() {
  const c = await loadCore();
  if (c.geo) return c.geo;
  const [cma, ontario, quebec] = await Promise.all([
    d3.json("data/geo/cma15.json"),
    d3.json("data/geo/ontario.json"),
    d3.json("data/geo/quebec.json"),
  ]);
  c.geo = { cma, ontario, quebec };
  return c.geo;
}

// ---- Step 3 data (contracts in README) -------------------------------------
/** ?data=placeholder in the URL switches Step 3 to the placeholder files (to test the watermark). */
function source(kind) {
  const usePlaceholder = new URLSearchParams(location.search).get("data") === "placeholder";
  return usePlaceholder ? DATA_FILES.placeholder[kind] : DATA_FILES[kind];
}
const num = (v) => (v === "" || v == null ? NaN : +v);

let q3 = null;
export async function loadQ3() {
  if (q3) return q3;
  const rows = await d3.csv(source("q3"), (r) => ({
    crisis: r.crisis, code: r.cma_code, k: +r.k, quarter: r.quarter,
    dimension: r.dimension, group: r.group,
    cases: num(r.cases), share: num(r.share_pct), baseShare: num(r.base_share_pct),
    pp: num(r.share_change_pp_smooth), ppRaw: num(r.share_change_pp),
    pct: num(r.pct_change_smooth), pctRaw: num(r.pct_change),
    status: r.status,
  }));
  const idx = d3.group(rows, (r) => `${r.code}|${r.crisis}|${r.dimension}`);
  const groupOrder = d3.rollup(rows, (v) => [...new Set(v.map((r) => r.group))], (r) => r.dimension);
  q3 = {
    rows: (code, crisis, dim) => idx.get(`${code}|${crisis}|${dim}`) || [],
    dimensions: [...groupOrder.keys()],
    groups: (dim) => groupOrder.get(dim) || [],
    placeholder: rows.some((r) => String(r.status).toUpperCase() === "PLACEHOLDER"),
  };
  return q3;
}

let q4 = null;
export async function loadQ4() {
  if (q4) return q4;
  const rows = await d3.csv(source("q4"), (r) => ({
    crisis: r.crisis, code: r.cma_code, k: +r.k, quarter: r.quarter, rate: num(r.unemp_rate), status: r.status,
  }));
  const idx = new Map(rows.map((r) => [`${r.code}|${r.crisis}|${r.k}`, r.rate]));
  q4 = {
    rate: (code, crisis, k) => idx.get(`${code}|${crisis}|${k}`) ?? NaN,
    placeholder: rows.some((r) => String(r.status).toUpperCase() === "PLACEHOLDER"),
  };
  return q4;
}
