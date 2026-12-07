"""
Export each product's intraday sales curve for the app.

    python tools/export_sales_curves.py ../TECH-UB-24-ModelV1

Run this on a laptop, against a clone of the model repo
(st6rgazing/TECH-UB-24-ModelV1). The app never runs it; it needs pandas.

For each product and each kind of day (weekday, saturday, sunday) it writes
the share of that day's units sold in every 15-minute slot from opening to
closing. The shares in one curve add up to 1. The app multiplies a curve by
the model's forecast for the day to know how fast stock goes, which gives the
time a product runs out for any amount on hand.

Writes sales_curves.json at the top of this repo.
"""

import json
import pathlib
import subprocess
import sys

import pandas as pd

APP_ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_PATH = APP_ROOT / "sales_curves.json"

PRODUCTS = ["TRADITIONAL BAGUETTE", "CROISSANT", "PAIN AU CHOCOLAT", "BANETTE", "BAGUETTE"]
BIN_MIN = 15
DAY_KINDS = {"weekday": [0, 1, 2, 3, 4], "saturday": [5], "sunday": [6]}


def main(repo: pathlib.Path) -> None:
    sales = pd.read_csv(repo / "bakery_sales.csv")
    sales = sales[sales["article"].isin(PRODUCTS) & (sales["Quantity"] > 0)].copy()

    hm = sales["time"].str.split(":", expand=True).astype(int)
    sales["minute"] = hm[0] * 60 + hm[1]
    sales["dow"] = pd.to_datetime(sales["date"]).dt.dayofweek

    open_min = int(sales["minute"].min()) // BIN_MIN * BIN_MIN
    close_min = (int(sales["minute"].max()) // BIN_MIN + 1) * BIN_MIN
    n_bins = (close_min - open_min) // BIN_MIN
    sales["bin"] = (sales["minute"] - open_min) // BIN_MIN

    curves = {}
    for name in PRODUCTS:
        curves[name] = {}
        for kind, dows in DAY_KINDS.items():
            rows = sales[(sales["article"] == name) & sales["dow"].isin(dows)]
            units = rows.groupby("bin")["Quantity"].sum().reindex(range(n_bins), fill_value=0)
            shares = units / units.sum()
            curves[name][kind] = [round(float(s), 5) for s in shares]

    commit = subprocess.run(["git", "-C", str(repo), "rev-parse", "HEAD"],
                            capture_output=True, text=True).stdout.strip() or None
    out = {
        "source": {"repo": "st6rgazing/TECH-UB-24-ModelV1", "commit": commit, "file": "bakery_sales.csv"},
        "bin_min": BIN_MIN,
        "open_min": open_min,
        "close_min": close_min,
        "day_kinds": DAY_KINDS,
        "products": curves,
    }
    OUT_PATH.write_text(json.dumps(out, indent=1) + "\n")
    print(f"wrote {OUT_PATH.name}: {n_bins} slots of {BIN_MIN} min, "
          f"{open_min // 60:02d}:{open_min % 60:02d}–{close_min // 60:02d}:{close_min % 60:02d}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(pathlib.Path(sys.argv[1]).resolve())
