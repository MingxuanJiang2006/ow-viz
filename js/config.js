// ==========================================================================
// Shared configuration. Every module reads colours, breaks, labels and
// formatting from here so the site stays consistent.
// Definitions follow mock design/notes.md — do not change them here alone.
// ==========================================================================

// D3 is imported in each module from https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm (same URL everywhere).

// ---- event time -----------------------------------------------------------
export const K_MIN = -16;
export const K_MAX = 20;
export const K_DEFAULT = 20;           // Step 2 slider default
export const COVID_GUESS_START = -1;   // Step 1: COVID line ends here before reveal
export const GUESS_MIN_K = 16;         // "Check my guess" enabled once the guess reaches this k

export const CRISES = {
  "2008": {
    key: "2008",
    label: "2008 recession",
    short: "2008",
    q0: { year: 2008, q: 4 },          // k = 0 is 2008 Q4
    baseYear: 2007,
    band: [0, 2],                       // shaded recession columns (quarters 0–2)
    color: "#762a83",
    bandColor: "#e7d4e8",
    bandOpacity: 0.75,
  },
  covid: {
    key: "covid",
    label: "COVID-19",
    short: "COVID-19",
    q0: { year: 2020, q: 1 },          // k = 0 is 2020 Q1
    baseYear: 2019,
    band: [0, 1],                       // quarters 0–1
    color: "#1b7837",
    bandColor: "#d9f0d3",
    bandOpacity: 0.9,
  },
};
export const CRISIS_KEYS = ["2008", "covid"];

/** Calendar quarter {year, q} for event time k in a crisis. */
export function calendarOf(crisis, k) {
  const { year, q } = CRISES[crisis].q0;
  const idx = year * 4 + (q - 1) + k;
  return { year: Math.floor(idx / 4), q: (((idx % 4) + 4) % 4) + 1 };
}
/** "2010 Q2" */
export function calendarLabel(crisis, k) {
  const c = calendarOf(crisis, k);
  return `${c.year} Q${c.q}`;
}
/** Inverse: event time k for a calendar quarter in a crisis. */
export function kOf(crisis, year, q) {
  const q0 = CRISES[crisis].q0;
  return year * 4 + (q - 1) - (q0.year * 4 + (q0.q - 1));
}

// ---- motion ----------------------------------------------------------------
/** Transition length, or 0 when the reader prefers reduced motion
 *  (or tests set <html data-motion="off">). */
export function motion(ms) {
  if (document.documentElement.dataset.motion === "off") return 0;
  return matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;
}

// ---- number formatting ----------------------------------------------------
export const MINUS = "−";

/**
 * Signed number with a true minus sign (U+2212).
 * signed(28.66, 1) -> "+28.7", signed(-22.2, 1) -> "−22.2", signed(0) -> "0"
 */
export function signed(v, digits = 0, { zero = "0" } = {}) {
  if (v == null || Number.isNaN(v)) return "–";
  const r = Number(v.toFixed(digits));
  if (r === 0) return digits ? (0).toFixed(digits) : zero;
  return (r > 0 ? "+" : MINUS) + Math.abs(r).toFixed(digits);
}
/** Signed percentage: "+28.7%" */
export const pct = (v, digits = 1) => `${signed(v, digits)}%`;
/** Event-time tick: "−16", "0", "+20" */
export const kLabel = (k) => (k === 0 ? "0" : signed(k, 0));
/** Unsigned with true minus (for unemployment rates etc.) */
export const num = (v, digits = 1) => (v < 0 ? MINUS : "") + Math.abs(v).toFixed(digits);

// ---- map classes ----------------------------------------------------------
export const BREAKS = [-30, -15, -5, 5, 15, 30, 50];
export const MAP_COLORS = ["#2166ac", "#67a9cf", "#d1e5f0", "#e3e3e3",
                           "#fee0b6", "#fdb863", "#e08214", "#b35806"];
export const BREAK_LABELS = BREAKS.map((b) => `${signed(b)}%`);
export const CLASS_LABELS = ["below −30%", "−30% to −15%", "−15% to −5%", "−5% to +5%",
                             "+5% to +15%", "+15% to +30%", "+30% to +50%", "+50% and above"];
/** Class index 0..7; lower-inclusive [a, b): exactly +5 -> "+5 to +15". */
export function mapClass(v) {
  let i = 0;
  while (i < BREAKS.length && v >= BREAKS[i]) i++;
  return i;
}
export const mapColor = (v) => MAP_COLORS[mapClass(v)];
console.assert([-30, -5, 5, 4.999, 50].map(mapClass).join() === "1,3,4,3,7", "mapClass bins");

export const LAND = "#fbfbfb";
export const LAND_EDGE = "#c8c8c8";
export const CMA_EDGE = "#4d4d4d";
export const QUEBEC = "#f4f4f4";
export const QUEBEC_EDGE = "#c9c9c9";

// ---- geography ------------------------------------------------------------
export const PROVINCE = "ONT";
export const NORTH = ["595", "580"];   // shown only in the Northern Ontario inset

/** Short display names (one line); MAP_LABEL gives the multi-line map version. */
export const SHORT = {
  ONT: "Ontario",
  "505": "Ottawa", "521": "Kingston", "529": "Peterborough", "532": "Oshawa",
  "535": "Toronto", "537": "Hamilton", "539": "St. Catharines–Niagara",
  "541": "Kitchener–Cambridge–Waterloo", "543": "Brantford", "550": "Guelph",
  "555": "London", "559": "Windsor", "568": "Barrie",
  "580": "Greater Sudbury", "595": "Thunder Bay",
};
export const MAP_LABEL = {
  ...SHORT,
  "505": "Ottawa",
  "539": ["St. Catharines–", "Niagara"],
  "541": ["Kitchener–", "Cambridge–Waterloo"],
  "580": ["Greater", "Sudbury"],
};
/** Shorter labels for the compact maps in Step 3 (full names stay in tooltips). */
export const MAP_LABEL_COMPACT = {
  ...MAP_LABEL,
  "539": ["St. Catharines–", "Niagara"],
  "541": "K–C–W",
};

/** Label offsets for the southern map (km east, km north, text-anchor) — from make_figures.py */
export const LABEL_OFFSETS = {
  "505": [-70, 22, "end"], "521": [0, -42, "middle"], "529": [0, 45, "middle"],
  "532": [55, 10, "start"], "535": [35, -40, "start"], "537": [21, -46, "middle"],
  "539": [40, -72, "start"], "541": [-62, 0, "end"], "543": [-45, 4, "end"],
  "550": [-55, 69, "end"], "555": [0, -45, "middle"], "559": [0, 42, "middle"],
  "568": [12, 48, "start"],
};
/** Compact maps (Steps 2–3) use larger text, so Peterborough's label shifts right, clear of Barrie */
export const LABEL_OFFSETS_COMPACT = { ...LABEL_OFFSETS, "529": [14, 45, "start"] };
/** Southern Ontario extent in EPSG:3347 metres [minx, maxx, miny, maxy] */
export const MAP_EXTENT = [6905e3, 7545e3, 655e3, 1250e3];

// ---- text -----------------------------------------------------------------
export const TEXT = {
  title: "Ontario Works caseloads after two recessions: 2008 vs COVID-19",
  baseline: "0% = each recession's own pre-recession level: the 2007 average caseload for the " +
            "2008 recession, the 2019 average for COVID-19.",
  lineCaption: "Thick line: centred 2×4 moving average.   Faint line: raw quarterly values.   " +
               "Shaded columns: recession periods (2008: quarters 0–2; COVID-19: quarters 0–1).",
  xAxis: "Quarters since recession began  (0 = 2008 Q4 for 2008; 2020 Q1 for COVID-19)",
  xAxisShort: "Quarters since recession began  (0 = 2008 Q4 / 2020 Q1)",
  yAxis: "% change in OW caseload from baseline",
  step1: {
    question: "Step 1 · You draw it — how did Ontario-wide caseloads change after COVID-19 hit?",
    revealed: "Step 1 · You draw it — here is what actually happened",
    prompt: ["Draw what you think happened to", "OW caseloads after COVID-19"],
    hint: "(click and drag from the end of the green line)",
  },
};

// ---- Step 3 ------------------------------------------------------------------
/** Data files for Step 3. To swap in new data, replace these files (same columns; see README). */
export const DATA_FILES = {
  q3: "data/q3_demographics.csv",
  q4: "data/q4_unemployment.csv",
  placeholder: {
    q3: "data/placeholder/q3_demographics.csv",
    q4: "data/placeholder/q4_unemployment.csv",
  },
};
export const Q4_K_MIN = -4;     // connected scatterplot shows k = −4…+20

/** Order and short definitions of the Q3 dimensions (labels must match the CSV). */
export const Q3_DIMENSIONS = {
  "Age": "Age of the case head",
  "Sex": "Sex of the case head",
  "Family type": "Single person, sole-parent family, or couple (with or without children)",
  "Months on assistance": "How long the case has been on Ontario Works",
};

/**
 * One-sentence takeaways for the Step 3 views (Ontario-wide). Teammates: edit the text here;
 * the chart code reads it and never needs touching. Use true minus signs (−).
 */
export const TAKEAWAYS = {
  q3: "Ontario-wide takeaway: after 2008, new cases flooded in, so long-term cases (19+ months on assistance) fell slightly " +
      "as a share, from 32% to 31% of Ontario's caseload by quarter +6 (−1.4 pp, percentage points); after COVID-19, new " +
      "cases stopped arriving, so their share jumped from 55% to 68% (+12.8 pp).",
  q4: "Ontario-wide takeaway: after 2008, caseloads rose with unemployment and stayed high as it eased; under COVID-19 " +
      "unemployment jumped to 11.6% while caseloads fell 21%, a decoupling that matches the period of federal " +
      "income supports (CERB).",
};
