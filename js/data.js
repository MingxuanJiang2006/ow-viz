// ==========================================================================
// Data loaders. Call loadCore() once; every step reads from the returned object.
//
//   const data = await loadCore();
//   data.series("535", "2008")      -> [{k, quarter, cases, raw, smooth}, ...] for k = -16..20
//   data.value("535", "covid", 6)   -> smoothed % change at k
//   data.cmas                       -> [{code, name}] (15 CMAs, no province)
//   data.geo                        -> {cma, ontario, quebec} GeoJSON (loaded by loadGeo())
// ==========================================================================
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import { K_MIN, SHORT, PROVINCE } from "./config.js";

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
