// ==========================================================================
// "About the data" panel: definitions, sources, limitations (from notes.md).
// ==========================================================================
import { MAP_COLORS, BREAK_LABELS, CRISES } from "./config.js";

export function mountAbout(dialog, openBtn) {
  const sw = MAP_COLORS.map((c) => `<span style="background:${c}"></span>`).join("");
  dialog.innerHTML = `
    <header>
      <h2 id="about-title">About the data</h2>
      <button type="button" class="close-x" aria-label="Close About the data">×</button>
    </header>
    <div class="body">
      <p><b>Ontario Works (OW)</b> is Ontario's last-resort income support. This tool is for social policy
        analysts and asks whether OW caseloads behave the same way in every recession, comparing the 2008
        recession with COVID-19 for Ontario and 15 CMAs.</p>
      <h3>Definitions</h3>
      <ul>
        <li><b>Event time</b> = quarters since the recession began, written as a signed number: “quarter +7” is seven
          quarters after the start, “quarter −4” four quarters before it. Quarter 0 is <b>2008 Q4</b> for the 2008
          recession and <b>2020 Q1</b> for COVID-19. All charts and the slider cover quarters −16 to +20
          (2004 Q4–2013 Q4 and 2016 Q1–2025 Q1).</li>
        <li><b>Value</b> = % change in the Ontario Works (OW) caseload from a <b>baseline</b>: the mean of
          the four quarters of 2007 (2008 recession) or of 2019 (COVID-19). Each CMA, and the province,
          is compared with its own baseline, so 0% means “the same as that area's pre-recession level”.</li>
        <li><b>Thick line</b> = centred 2×4 moving average of the quarterly % change (weights ⅛, ¼, ¼, ¼, ⅛ on
          quarters k−2…k+2). It removes the seasonal Q1 jump. <b>Faint line</b> = raw quarterly values.</li>
        <li><b>Recession periods</b> (shaded columns): 2008 quarters 0–2; COVID-19 quarters 0–1.</li>
        <li><b>Line colours</b>: <span style="color:${CRISES["2008"].color};font-weight:700">purple = 2008
          recession</span>, <span style="color:${CRISES.covid.color};font-weight:700">green = COVID-19</span>.</li>
        <li><b>Map colours</b> <span class="swatches" aria-hidden="true">${sw}</span>: smoothed % change, one
          fixed scale for both maps and every quarter, with breaks at ${BREAK_LABELS.join(", ")}.
          Blue = below baseline, orange = above. Each class includes its lower bound (exactly +5% is light
          orange). Grey-white land is outside the 15 CMAs.</li>
      </ul>

      <h3>Sources</h3>
      <ul>
        <li>Ontario Ministry of Children, Community and Social Services, Ontario Works caseload
          characteristics, quarterly, for Ontario and 15 census metropolitan areas (CMAs), 2003 Q1–2026 Q1
          (<code>ont-sa-characteristic-ow-ont.csv</code>, <code>ont-sa-characteristic-ow-cma.csv</code>).</li>
        <li>Statistics Canada, Labour Force Survey: tables 14-10-0294 and 14-10-0459 (unemployment rate by CMA,
          three-month moving average, seasonally adjusted), averaged over the three months of each quarter. Used in Step 3.</li>
        <li>Statistics Canada, 2021 Census cartographic boundary files (CMAs and provinces), simplified.</li>
      </ul>

      <h3>Limitations</h3>
      <ul>
        <li><b>Cases are not people.</b> A case can be a single person or a family. Counts show caseload
          volume, not the number of people helped.</li>
        <li>The province series is not the sum of the 15 CMAs: the CMAs make up about 77–80% of the
          provincial caseload; the rest is non-CMA Ontario. Provincial figures are not whole numbers
          (they appear to be averages of monthly counts), while CMA figures are.</li>
        <li>“Ottawa” is the Ontario part of the Ottawa–Gatineau CMA only, since OW is an Ontario program.</li>
        <li>Caseloads jump 12–20% from Q4 to Q1 in many CMAs every year. The smoothed line removes most of
          this; the faint raw line still shows it.</li>
        <li>Some quarter-to-quarter jumps may reflect administrative changes rather than need, notably
          St. Catharines–Niagara (+21% in 2023 Q1). The SAMS caseload system change (Nov 2014) falls outside
          both windows.</li>
        <li>The centred moving average uses the two following quarters. In Step 1 the COVID-19 line stops at
          quarter −1 so the smoothing does not hint at the answer.</li>
        <li>Each area is compared with its own baseline, so a large % change in a small CMA can involve
          few cases. Use the trend chart's raw line and the tooltip values together.</li>
        <li>The two LFS tables use different boundary vintages (2016 and 2021 CMA definitions); LFS CMA
          estimates have wide sampling error in small CMAs.</li>
        <li><b>Step 3 groups</b> (age, sex, family type, months on assistance) come from the OW file's columns
          (<code>age24</code>, <code>fts</code>, <code>moa19</code>, …). Their exact definitions (e.g. whether age and sex
          refer to the head of the case) are inferred and should be checked against the ministry's data dictionary.
          Within each dimension the groups add up to the total caseload.</li>
        <li>Step 3 shares are compared with the group's average share in the baseline year (2007 or 2019), in
          percentage points (pp); a rise from 20% to 25% of the caseload is +5 pp, not +25%.</li>
        <li>Moving together is not causation: caseloads also respond to policy (e.g. CERB, rate changes,
          eligibility rules), which differed between the two periods.</li>
      </ul>
    </div>`;

  const close = () => dialog.close();
  dialog.querySelector(".close-x").addEventListener("click", close);
  dialog.addEventListener("click", (e) => { if (e.target === dialog) close(); }); // backdrop
  openBtn.addEventListener("click", () => dialog.showModal());
  dialog.addEventListener("close", () => openBtn.focus());
}
