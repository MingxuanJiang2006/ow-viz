"""
Regenerate everything in ow-viz/data/ from the source files in "STA313 Data".

    python3 prep/prep_data.py                       # default source folder (see SRC below)
    python3 prep/prep_data.py "/path/to/STA313 Data"

Needs pandas and numpy only. Outputs:
  data/series.csv        province + 15 CMAs, both recessions, k = -16..+20
  data/baselines.csv     the four baseline quarters and their mean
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

    round_geo(MOCK / "cma15.geojson", OUT / "geo" / "cma15.json", ("cma_code",), anchors=True)
    round_geo(MOCK / "ontario.geojson", OUT / "geo" / "ontario.json")
    round_geo(MOCK / "quebec.geojson", OUT / "geo" / "quebec.json")


if __name__ == "__main__":
    main()
