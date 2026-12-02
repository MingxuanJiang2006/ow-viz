"""
Regenerate everything in ow-viz/data/ from the source files in "STA313 Data".

    python3 prep/prep_data.py                       # default source folder (see SRC below)
    python3 prep/prep_data.py "/path/to/STA313 Data"

Needs pandas and numpy only. Outputs:
  data/series.csv        province + 15 CMAs, both recessions, k = -16..+20
  data/baselines.csv     the four baseline quarters and their mean
  data/q3_demographics.csv   OW caseload composition by age / sex / family type / months on assistance
  data/q4_unemployment.csv   LFS unemployment rate, seasonally adjusted, quarterly mean
  data/placeholder/*.csv     clearly fake files with the same columns (status = PLACEHOLDER),
                             used as templates and to test the watermark (?data=placeholder)
  data/geo/*.json        boundary files (EPSG:3347 metres, rounded to 100 m);
                         cma15.json carries label anchors lx, ly (representative point)

Definitions (notes.md, do not change):
  k = 0 is 2008 Q4 (2008) and 2020 Q1 (COVID-19); window k = -16..+20
  baseline = mean of the four raw quarters of 2007 / 2019, per CMA and province
  pct = (cases / baseline - 1) * 100
  smoothing = centred 2x4 moving average, weights 1/8, 1/4, 1/4, 1/4, 1/8
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "data"
SRC = Path(sys.argv[1]).expanduser() if len(sys.argv) > 1 else HERE.parents[1] / "STA313 Data"
MOCK = SRC / "mock design" / "data"

CRISES = {"2008": dict(q0=(2008, 12), base_year=2007), "covid": dict(q0=(2020, 3), base_year=2019)}
K_MIN, K_MAX = -16, 20
W_MA = np.array([1, 2, 2, 2, 1]) / 8
BREAKS = [-30, -15, -5, 5, 15, 30, 50]


def qidx(year, month):
    return year * 4 + month // 3 - 1


def qlabel(q):
    return f"{q // 4} Q{q % 4 + 1}"


def load_ow():
    ont = pd.read_csv(SRC / "ont-sa-characteristic-ow-ont.csv")
    cma = pd.read_csv(SRC / "ont-sa-characteristic-ow-cma.csv", dtype={"cma_code": str})
    ont["cma_code"], ont["cma"] = "ONT", "Ontario"
    df = pd.concat([ont, cma], ignore_index=True)
    df["q"] = qidx(df.year, df.month)
    return df


def build_series(df):
    rows, bases = [], []
    for code, g in df.groupby("cma_code", sort=False):
        s = g.set_index("q").cases.sort_index()
        assert (np.diff(s.index) == 1).all(), f"gap in {code}"
        for crisis, c in CRISES.items():
            base = g.loc[g.year == c["base_year"]].sort_values("q").cases
            assert len(base) == 4
            b = base.mean()
            bases.append(dict(cma_code=code, cma=g.cma.iloc[0], crisis=crisis, base_year=c["base_year"],
                              baseline=b, **{f"q{i + 1}": v for i, v in enumerate(base.values)}))
            pct = (s / b - 1) * 100
            sm = pct.rolling(5, center=True).apply(lambda x: float((x * W_MA).sum()), raw=True)
            q0 = qidx(*c["q0"])
            for k in range(K_MIN, K_MAX + 1):
                rows.append(dict(cma_code=code, cma=g.cma.iloc[0], crisis=crisis, k=k, quarter=qlabel(q0 + k),
                                 cases=s[q0 + k], pct_raw=pct[q0 + k], pct_smooth=sm[q0 + k]))
    ser = pd.DataFrame(rows)
    assert ser.pct_smooth.notna().all()
    ser["map_class"] = np.digitize(ser.pct_smooth, BREAKS, right=False)
    return ser, pd.DataFrame(bases)


# ---------------------------------------------------------------- Q3: who is on OW
# Column meanings inferred from the OW file (each set sums exactly to `cases`; checked below).
# Verify against the MCCSS data dictionary before publishing.
DIMENSIONS = {
    "Age": [("age24", "Under 25"), ("age2554", "25–54"), ("age55", "55 and over")],
    "Sex": [("female", "Female"), ("male", "Male")],
    "Family type": [("fts", "Single"), ("ftsp", "Sole parent"), ("ftc", "Couple")],
    "Months on assistance": [("moa04", "0–4 months"), ("moa512", "5–12 months"),
                             ("moa1318", "13–18 months"), ("moa19", "19+ months")],
}


def ma(x):
    return x.rolling(5, center=True).apply(lambda v: float((v * W_MA).sum()), raw=True)


def build_q3(df):
    for dim, groups in DIMENSIONS.items():
        tot = df[[c for c, _ in groups]].sum(axis=1)
        assert np.allclose(tot, df.cases, rtol=2e-4), f"{dim} groups do not sum to cases"  # ≤0.02% unknown
    rows = []
    for code, g in df.groupby("cma_code", sort=False):
        g = g.set_index("q").sort_index()
        for crisis, c in CRISES.items():
            q0 = qidx(*c["q0"])
            base = g.year == c["base_year"]
            for dim, groups in DIMENSIONS.items():
                denom = g[[c for c, _ in groups]].sum(axis=1)  # shares within a dimension sum to 100
                for col, label in groups:
                    share = g[col] / denom * 100
                    base_share = share[base].mean()
                    dpp = share - base_share
                    pct = (g[col] / g.loc[base, col].mean() - 1) * 100
                    dpp_s, pct_s = ma(dpp), ma(pct)
                    for k in range(K_MIN, K_MAX + 1):
                        q = q0 + k
                        rows.append(dict(crisis=crisis, cma_code=code, k=k, quarter=qlabel(q), dimension=dim,
                                         group=label, cases=g.at[q, col], share_pct=share[q],
                                         base_share_pct=base_share, share_change_pp=dpp[q],
                                         share_change_pp_smooth=dpp_s[q], pct_change=pct[q],
                                         pct_change_smooth=pct_s[q], status="observed"))
    out = pd.DataFrame(rows)
    assert out.share_change_pp_smooth.notna().all()
    return out


# ---------------------------------------------------------------- Q4: unemployment (LFS)
# 14-10-0294 (to 2020-12) covers the 2008 window; 14-10-0459 (from 2011-01) the COVID-19 window.
LFS_TABLE = {"2008": "14100294.csv", "covid": "14100459.csv"}
LFS_GEO = {
    "ONT": "Ontario", "505": "Ottawa-Gatineau, Ontario part, Ontario/Quebec", "521": "Kingston, Ontario",
    "529": "Peterborough, Ontario", "532": "Oshawa, Ontario", "535": "Toronto, Ontario",
    "537": "Hamilton, Ontario", "539": "St. Catharines-Niagara, Ontario",
    "541": "Kitchener-Cambridge-Waterloo, Ontario", "543": "Brantford, Ontario", "550": "Guelph, Ontario",
    "555": "London, Ontario", "559": "Windsor, Ontario", "568": "Barrie, Ontario",
    "580": "Greater Sudbury, Ontario", "595": "Thunder Bay, Ontario",
}


def build_q4():
    rows = []
    for crisis, fname in LFS_TABLE.items():
        d = pd.read_csv(SRC / fname, usecols=["REF_DATE", "GEO", "Labour force characteristics",
                                             "Statistics", "Data type", "VALUE"], low_memory=False)
        d = d[(d["Labour force characteristics"] == "Unemployment rate") & (d.Statistics == "Estimate")
              & (d["Data type"] == "Seasonally adjusted") & d.GEO.isin(LFS_GEO.values())].copy()
        d["year"] = d.REF_DATE.str[:4].astype(int)
        d["month"] = d.REF_DATE.str[5:7].astype(int)
        d["q"] = d.year * 4 + (d.month - 1) // 3
        # quarterly mean of the three monthly estimates; a quarter with a missing month stays missing
        agg = d.groupby(["GEO", "q"]).VALUE.agg(["mean", "count"]).reset_index()
        agg.loc[agg["count"] < 3, "mean"] = np.nan
        q0 = qidx(*CRISES[crisis]["q0"])
        for code, geo in LFS_GEO.items():
            a = agg[agg.GEO == geo].set_index("q")["mean"]
            for k in range(K_MIN, K_MAX + 1):
                rows.append(dict(crisis=crisis, cma_code=code, k=k, quarter=qlabel(q0 + k),
                                 unemp_rate=a.get(q0 + k, np.nan), status="observed"))
    out = pd.DataFrame(rows)
    miss = out[out.unemp_rate.isna() & (out.k >= -4)]
    assert miss.empty, f"missing LFS quarters:\n{miss}"
    return out


def placeholders(q3, q4):
    """Clearly fake values with the real files' columns, for the watermark test and as templates."""
    rng = np.random.default_rng(313)
    p3 = q3.copy()
    wave = np.sin((p3.k + 16) / 6) * 3 + rng.normal(0, 0.3, len(p3))
    for col in ("share_change_pp", "share_change_pp_smooth"):
        p3[col] = wave.round(2)
    for col in ("pct_change", "pct_change_smooth"):
        p3[col] = (wave * 8).round(1)
    p3[["cases", "share_pct", "base_share_pct"]] = np.nan
    p3["status"] = "PLACEHOLDER"
    p4 = q4.copy()
    p4["unemp_rate"] = (7 + 2 * np.sin((p4.k + 4) / 5) + rng.normal(0, 0.2, len(p4))).round(1)
    p4["status"] = "PLACEHOLDER"
    return p3, p4


def check_against_mock(ser):
    """The web data must reproduce the mock-design series exactly."""
    f = MOCK / "series.csv"
    if not f.exists():
        print("  (mock series.csv not found; skipped cross-check)")
        return
    m = pd.read_csv(f, dtype={"cma_code": str})
    a = ser.set_index(["cma_code", "crisis", "k"]).sort_index()
    b = m.set_index(["cma_code", "crisis", "k"]).sort_index()
    assert a.index.equals(b.index)
    for col in ("pct_raw", "pct_smooth", "cases"):
        assert np.allclose(a[col], b[col], atol=1e-9), col
    assert (a.map_class == b.map_class).all()
    print("  series matches mock-design series.csv")


def label_anchor(geom):
    """Point for map labels and leader lines: shapely's representative_point (as in make_figures.py).
    Falls back to the mean of the outer-ring vertices if shapely is not installed."""
    try:
        from shapely.geometry import shape
        p = shape(geom).representative_point()
        return round(p.x), round(p.y)
    except ImportError:
        rings = [geom["coordinates"][0]] if geom["type"] == "Polygon" else [p[0] for p in geom["coordinates"]]
        pts = [pt for r in rings for pt in r]
        return round(sum(p[0] for p in pts) / len(pts)), round(sum(p[1] for p in pts) / len(pts))


def round_geo(src, dst, prop_keys=(), anchors=False):
    """Round projected coordinates to 100 m and drop repeated points."""
    g = json.load(open(src))

    def ring(r):
        out = []
        for x, y in r:
            p = [round(x / 100) * 100, round(y / 100) * 100]
            if not out or p != out[-1]:
                out.append(p)
        return out if len(out) >= 4 else None

    def poly(p):
        rs = [ring(r) for r in p]
        return [r for r in rs if r] if rs[0] else None

    feats = []
    for f in g["features"]:
        geom = f["geometry"]
        if geom["type"] == "Polygon":
            polys = [poly(geom["coordinates"])]
        else:
            polys = [poly(p) for p in geom["coordinates"]]
        polys = [p for p in polys if p]
        props = {k: f["properties"][k] for k in prop_keys}
        if anchors:
            props["lx"], props["ly"] = label_anchor(geom)
        feats.append({"type": "Feature",
                      "properties": props,
                      "geometry": {"type": "MultiPolygon", "coordinates": polys}})
    json.dump({"type": "FeatureCollection", "crs": "EPSG:3347", "features": feats},
              open(dst, "w"), separators=(",", ":"))
    print(f"  {dst.name}: {dst.stat().st_size / 1e3:.0f} kB")


def main():
    OUT.mkdir(exist_ok=True)
    (OUT / "geo").mkdir(exist_ok=True)
    print(f"source: {SRC}")
    df = load_ow()
    ser, bases = build_series(df)
    check_against_mock(ser)
    ser.round(6).to_csv(OUT / "series.csv", index=False)
    bases.round(6).to_csv(OUT / "baselines.csv", index=False)
    print(f"  series.csv: {len(ser)} rows; baselines.csv: {len(bases)} rows")

    q3 = build_q3(df)
    q3.round(4).to_csv(OUT / "q3_demographics.csv", index=False)
    q4 = build_q4()
    q4.round(3).to_csv(OUT / "q4_unemployment.csv", index=False)
    print(f"  q3_demographics.csv: {len(q3)} rows; q4_unemployment.csv: {len(q4)} rows")
    (OUT / "placeholder").mkdir(exist_ok=True)
    p3, p4 = placeholders(q3, q4)
    p3.to_csv(OUT / "placeholder" / "q3_demographics.csv", index=False)
    p4.to_csv(OUT / "placeholder" / "q4_unemployment.csv", index=False)
    print("  placeholder/q3_demographics.csv, placeholder/q4_unemployment.csv written")

    round_geo(MOCK / "cma15.geojson", OUT / "geo" / "cma15.json", ("cma_code",), anchors=True)
    round_geo(MOCK / "ontario.geojson", OUT / "geo" / "ontario.json")
    round_geo(MOCK / "quebec.geojson", OUT / "geo" / "quebec.json")


if __name__ == "__main__":
    main()
