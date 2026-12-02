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
| `js/step3.js`, `js/step3_q3.js`, `js/step3_q4.js` | Step 3 views *(Phase 3)* | — |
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

*(Added in Phase 3.)*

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
| URL hash | `#step=2&k=6&cma=535` reproduces a view, so links can be shared |

## Testing checklist (run every phase)

- No console errors.
- No overlapping labels.
- No hyphen used as a minus sign.
- Spot values (smoothed): province COVID minimum −20.8% at k = +5. Toronto k = +6: 2008 +28.7%, COVID −22.2%. Toronto k = +20: +30.5% / +31.2%. Oshawa k = +6: +37.3% / −27.6%.
