# Ontario Works caseloads after two recessions: 2008 vs COVID-19

STA313 group project: an interactive web page for social policy analysts that compares Ontario Works (OW) caseloads after the 2008 recession and after COVID-19, for Ontario and its 15 census metropolitan areas (CMAs).

It is a static site with no build step: `index.html`, one stylesheet, and vanilla ES modules. D3 v7 is loaded from jsDelivr.

## Run locally

```sh
cd ow-viz
python3 -m http.server 8313
# open http://localhost:8313
```

You need the server: ES modules and `fetch` don't work from `file://`.

## Deploy to GitHub Pages

1. Push this folder as the root of a GitHub repository (the folder containing `index.html`).
2. On GitHub, go to **Settings → Pages → Build and deployment**. Choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. The site appears at `https://<user>.github.io/<repo>/`. Every path is relative, so it works under a sub-path.

## File map: who edits what

| File | What it does | Edit when |
|---|---|---|
| `index.html` | Header, step navigator, one `<section>` per step | Changing page structure |
| `css/style.css` | **Design tokens** (`:root` variables) and shared components | Any visual change; use the tokens, don't hard-code colours |
| `js/config.js` | Colours, map breaks, labels, `signed()` (true minus), k ↔ calendar quarter, UI text, **Step 3 takeaways** | Wording, takeaways, colours |
| `js/state.js` | Pub/sub store `{step, selectedCMA, k, hoverCMA}`, mirrored to the URL hash | Rarely |
| `js/data.js` | Loads `data/` once and exposes lookups | Adding a data file |
| `js/main.js` | Boots the app and routes between steps | Rarely |
| `js/about.js` | "About the data" panel: definitions, sources, limitations | Documentation changes |
| `js/step1.js` | Step 1 · You draw it | — |
| `js/maps.js` | Reusable twin-map component: `mountTwinMaps(el, {compact, legend})`. Includes the inset, labels and leader lines, hover and select, and the shared legend | Map look or behaviour |
| `js/slider.js` | Event-time slider and play button: `mountSlider(el, {compact})`. Reads and writes `store.k` | — |
| `js/trendChart.js` | Selected-CMA trend chart: `mountTrendChart(el)`. Dots at k, hover guide, click to set k | — |
| `js/step2.js` | Step 2 page: lays out the maps, slider and trend chart, plus the CMA picker | Step 2 wording |
| `js/step3.js` | Step 3 page: compact maps, slider, the Q3/Q4 selector (a keyboard-navigable tab list) and the subject box | Adding a view |
| `js/step3_q3.js` | Q3: dot plot at k plus a small chart per group; dimension and measure controls | Q3 chart |
| `js/step3_q4.js` | Q4: connected scatterplot of unemployment vs caseload, with arrowheads and labels that avoid overlaps | Q4 chart |
| `prep/prep_data.py` | Rebuilds `data/` from the source CSVs | Source data changes |
| `data/` | Generated data. Don't edit by hand; re-run the prep script | — |

Rules that keep it looking like one team made it:
- Format every signed number with `signed()` or `pct()` from `config.js`. They output a true minus sign (−).
- Use `CRISES[c].color` for lines: purple `#762a83` for 2008, green `#1b7837` for COVID-19. The maps use only `MAP_COLORS`.
- Components talk to each other only through `store` (`state.js`). Subscribe to it and react to the `changed` set.

```js
import { store } from "./state.js";
store.subscribe((s, changed) => { if (changed.has("k")) redraw(s.k); });
store.set({ selectedCMA: "535" });
```

## Data

### Regenerate

```sh
python3 prep/prep_data.py                        # reads ../STA313 Data by default
python3 prep/prep_data.py "/path/to/STA313 Data" # or give the folder
```

The script needs only pandas and numpy. It checks that `series.csv` reproduces the mock-design `series.csv` exactly.

### Definitions (from `mock design/notes.md`; don't change)

- Event time **k** = quarters since the recession began. k = 0 is 2008 Q4 for the 2008 recession and 2020 Q1 for COVID-19. The window is k = −16…+20.
- **Baseline** = mean of the four quarters of 2007 (2008 recession) or 2019 (COVID-19), for each CMA and for the province.
- **Value** = (cases / baseline − 1) × 100.
- **Thick line** = centred 2×4 moving average (weights ⅛ ¼ ¼ ¼ ⅛). **Faint line** = raw quarterly values.
- **Map classes**: breaks −30, −15, −5, 5, 15, 30, 50. Each class includes its lower bound, i.e. [a, b).

### `data/series.csv`

| column | meaning |
|---|---|
| `cma_code` | `ONT` for the province, or a 3-digit CMA code (e.g. `535` Toronto) |
| `cma` | Name as given in the OW file |
| `crisis` | `2008` or `covid` |
| `k` | −16…+20 |
| `quarter` | Calendar quarter, e.g. `2010 Q2` |
| `cases` | Raw OW cases |
| `pct_raw`, `pct_smooth` | % change from baseline: raw and 2×4 MA |
| `map_class` | 0–7 |

`data/baselines.csv` has the four baseline quarters and their mean. `data/geo/*.json` holds the boundaries in EPSG:3347 metres, rounded to 100 m. `cma15.json` features carry `cma_code` and a label anchor `lx`, `ly` (the shapely representative point, as in `make_figures.py`). The maps are drawn with `d3.geoIdentity().reflectY(true)` on these projected coordinates, so they match the mock frames exactly.

### Step 3 data contracts and placeholders

Step 3 reads two CSV files, named in `DATA_FILES` in `js/config.js`. `prep/prep_data.py` builds both from real data:

- **Q3**: OW demographics, from the OW caseload files.
- **Q4**: the LFS unemployment rate, from StatCan tables 14-10-0294 and 14-10-0459.

It also writes a **clearly fake** copy of each to `data/placeholder/`.

- **What placeholder rows do:** whenever any row has `status = PLACEHOLDER`, that view shows a red **PLACEHOLDER DATA** watermark and a warning line, and hides its takeaway.
- **Preview them:** open `index.html?data=placeholder#step=3` to see the placeholder files without changing anything.
- **Swap in new data:**
  1. Replace the file in `data/` with one that has the same columns, or point `DATA_FILES` at a new file.
  2. Set `status` to anything other than `PLACEHOLDER`, e.g. `observed`.

  No chart code changes are needed.

#### Q3 data: `data/q3_demographics.csv` (one row per crisis × area × quarter × group)

| column | required | meaning |
|---|---|---|
| `crisis` | yes | `2008` or `covid` |
| `cma_code` | yes | `ONT` (province) or a 3-digit CMA code |
| `k` | yes | Event time, −16…+20 |
| `quarter` | no | Calendar quarter label, e.g. `2010 Q2` |
| `dimension` | yes | `Age`, `Sex`, `Family type`, `Months on assistance` (a new value appears as an extra button) |
| `group` | yes | Group label, e.g. `Under 25`. Rows keep the file's order |
| `cases` | no | Cases in the group |
| `share_pct` | no | Group cases ÷ dimension total × 100 |
| `base_share_pct` | no | Mean `share_pct` over the baseline year (shown as "Baseline share") |
| `share_change_pp`, `share_change_pp_smooth` | yes (smooth) | `share_pct − base_share_pct`, raw and 2×4 MA. This is the "Share of caseload" measure |
| `pct_change`, `pct_change_smooth` | yes (smooth) | Group cases vs the group's own baseline mean, in %, raw and 2×4 MA. This is the "Number of cases" measure |
| `status` | yes | `observed` or `PLACEHOLDER` |

Group definitions are inferred from the OW column names, so verify them against the MCCSS data dictionary:

| Dimension | Columns → groups |
|---|---|
| Age | `age24` → Under 25, `age2554` → 25–54, `age55` → 55 and over |
| Sex | `female`, `male` |
| Family type | `fts` → Single, `ftsp` → Sole parent, `ftc` → Couple |
| Months on assistance | `moa04` → 0–4, `moa512` → 5–12, `moa1318` → 13–18, `moa19` → 19+ |

Each set sums to `cases` within 0.02%.

#### Q4 data: `data/q4_unemployment.csv` (one row per crisis × area × quarter)

| column | required | meaning |
|---|---|---|
| `crisis` | yes | `2008` or `covid` |
| `cma_code` | yes | `ONT` or a 3-digit CMA code |
| `k` | yes | Event time; the chart uses k = −4…+20 (`Q4_K_MIN` in config.js) |
| `quarter` | no | Calendar quarter label |
| `unemp_rate` | yes | Unemployment rate, %. Leave it blank if missing; never fill with 0 |
| `status` | yes | `observed` or `PLACEHOLDER` |

The OW caseload axis comes from `series.csv`, so Q4 needs only the unemployment rate. The real file uses LFS **seasonally adjusted** three-month moving averages, averaged over the three months of each quarter. A quarter with a missing month stays missing. Table 14-10-0294 (to 2020) covers the 2008 window and 14-10-0459 (from 2011) covers the COVID-19 window.

#### Takeaways

The one-sentence takeaways live in `TAKEAWAYS` in `js/config.js` and are written about Ontario as a whole. Edit them there; the chart code never needs touching.

## Interactions and what they are for

| Interaction | Analytical purpose |
|---|---|
| Step 1: draw, then check | Makes readers commit to an expectation (a 2008-like rise) before seeing COVID-19 do the opposite |
| Step 1: hover after reveal | Read the exact 2008, COVID-19 and guess values at any quarter |
| Slider and play | Compare both recessions at the same distance from their start; watch the regional pattern evolve |
| Map hover | Exact values for both recessions; the same CMA is outlined on the other map |
| Map click or CMA picker | Opens that CMA's trends; carries over to Step 3 |
| Legend hover | Highlights the CMAs in one colour class on both maps; the counts above each swatch give the class sizes (2008 · COVID-19) |
| Trend hover | Exact values and calendar quarters at any k |
| Trend click | Moves the slider (and both maps) to that quarter |
| Step 3 CMA selection | Shared with Step 2. With nothing selected, Q3 and Q4 show Ontario |
| Q3 dimension and measure | Switch between who is on the caseload (share, pp) and how much each group grew (%, same measure as the maps) |
| Q3 small charts: hover or click | Read the trajectory and jump the slider to a turning point |
| Q4 dot: hover or click | Exact unemployment and caseload values for that quarter; moves the slider |
| URL hash | `#step=2&k=6&cma=535` reproduces a view, so links can be shared |

## Testing checklist (run every phase)

- No console errors.
- No overlapping labels.
- No hyphen used as a minus sign.
- Step 3: run with `?data=placeholder` and check that the watermark appears.
- Spot values (smoothed): province COVID minimum −20.8% at k = +5. Toronto k = +6: 2008 +28.7%, COVID −22.2%. Toronto k = +20: +30.5% / +31.2%. Oshawa k = +6: +37.3% / −27.6%.
