"""
Export the fitted v2 model to plain numbers for the app.

    python tools/export_model_v2.py ../TECH-UB-24-ModelV1

Run this on a laptop, against a clone of the model repo
(st6rgazing/TECH-UB-24-ModelV1). The app never runs it. It needs the model
repo's packages, which the app does not:

    pip install pandas scikit-learn xgboost holidays

What it does:
  1. Fits the five per-product models by calling the model repo's own
     model_v2.py functions, unchanged.
  2. Writes the trees, the unit prices, the last 35 days with sales and the
     holiday dates to model_v2_fitted.json at the top of this repo.
  3. Before writing, checks that the app's model_v2.py, reading those numbers,
     gives the same prediction as XGBoost for every row of the data. If it
     does not, nothing is written.
"""

import importlib.util
import json
import pathlib
import subprocess
import sys
from datetime import date, timedelta

sys.dont_write_bytecode = True  # leave no __pycache__ behind in the model repo

APP_ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_PATH = APP_ROOT / "model_v2_fitted.json"

HISTORY_ROWS = 35       # 28 for rolling_4w plus the 7 before the newest row
HOLIDAY_YEARS = range(2021, 2031)
MAX_DIFF = 1e-3         # units. Summing in 64-bit instead of 32-bit costs about 1e-4.


def load_module(name: str, path: pathlib.Path):
    """Import a file by path. Both repos have a model_v2.py, so names can't be used."""
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def repo_commit(repo: pathlib.Path) -> str:
    """The model repo's commit. Stops if the files the model reads are not as committed."""
    def git(*args):
        return subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, check=True).stdout.strip()
    changed = git("status", "--porcelain", "--", "model_v2.py", "bakery_sales.csv", "weather_paris.csv")
    if changed:
        sys.exit(f"The model repo has uncommitted changes in files v2 reads:\n{changed}")
    return git("rev-parse", "HEAD")


def tree_to_lists(tree: dict) -> dict:
    """One XGBoost tree as four parallel lists, indexed by node.

    f: feature index (-1 on a leaf)   t: split threshold, or the leaf's value
    l, r: left and right child (-1 on a leaf). A row goes left when x[f] < t.
    """
    left, right = tree["left_children"], tree["right_children"]
    return {
        "f": [-1 if l == -1 else f for f, l in zip(tree["split_indices"], left)],
        "t": tree["split_conditions"],
        "l": left,
        "r": right,
    }


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit("usage: python tools/export_model_v2.py <path to the TECH-UB-24-ModelV1 clone>")
    repo = pathlib.Path(sys.argv[1]).resolve()
    commit = repo_commit(repo)

    fit = load_module("model_v2_fit", repo / "model_v2.py")
    served = load_module("model_v2_served", APP_ROOT / "model_v2.py")
    import holidays
    import numpy as np
    import pandas as pd
    import xgboost

    # ── Fit, exactly as the model repo's main() does ─────────────────────────
    daily, avg_price = fit.load_daily(fit.DATA_PATH)
    daily_wx = fit.load_daily_weather(fit.WEATHER_PATH)
    if daily_wx is None:
        sys.exit(f"Weather file not found: {fit.WEATHER_PATH}")
    frame = fit.add_lag_features(fit.add_calendar_features(fit.merge_weather(daily, daily_wx)))

    fr_holidays = fit.hol_lib.France()
    first, last = date(HOLIDAY_YEARS[0], 1, 1), date(HOLIDAY_YEARS[-1], 12, 31)
    public_holidays = [
        d.isoformat()
        for d in (first + timedelta(days=n) for n in range((last - first).days + 1))
        if d in fr_holidays
    ]

    products, fitted = [], {}
    for name in fit.TOP_PRODUCTS:
        rows = frame[frame["article"] == name]
        train, _ = fit.chronological_split(rows)
        model = fit.fit_model(train)
        booster = model.get_booster()
        learner = json.loads(bytes(booster.save_raw(raw_format="json")))["learner"]

        assert learner["feature_names"] == fit.FEATURES, "feature order changed"
        assert learner["objective"]["name"] == "reg:squarederror", "objective changed"
        gbtree = learner["gradient_booster"]["model"]
        assert int(gbtree["gbtree_model_param"]["num_parallel_tree"]) == 1
        assert not rows[fit.FEATURES].isna().any().any(), "a feature has missing values"

        # Early stopping keeps training past the best round. XGBRegressor.predict
        # uses only the trees up to the best round, so only those are exported.
        n_trees = model.best_iteration + 1
        history = daily[daily["article"] == name].sort_values("date").tail(HISTORY_ROWS)
        qty = history["qty"].tolist()
        assert all(float(q).is_integer() for q in qty), "sales quantities are not whole numbers"

        products.append({
            "name": name,
            "avg_unit_price_eur": float(avg_price[name]),
            "base_score": float(learner["learner_model_param"]["base_score"].strip("[]")),
            "trees": [tree_to_lists(t) for t in gbtree["trees"][:n_trees]],
            "history": {
                "dates": [d.date().isoformat() for d in history["date"]],
                "qty": [int(q) for q in qty],
            },
        })
        fitted[name] = (model, rows, n_trees)

    ends = {p["history"]["dates"][-1] for p in products}
    assert len(ends) == 1, f"products end on different days: {ends}"

    doc = {
        "model": "v2",
        "source": {
            "repo": "st6rgazing/TECH-UB-24-ModelV1",
            "commit": commit,
            "weather": fit.WEATHER_PATH.name,
            "xgboost": xgboost.__version__,
            "pandas": pd.__version__,
            "holidays": holidays.__version__,
        },
        "features": fit.FEATURES,
        "sales_history_through": ends.pop(),
        "public_holidays": public_holidays,
        "school_holidays": [list(pair) for pair in fit.SCHOOL_HOLIDAYS_ZONE_C],
        "products": products,
    }
    text = json.dumps(doc, separators=(",", ":"))

    # ── Check the app's reader against XGBoost, on the bytes about to be written ──
    app_model = served.prepare(json.loads(text))
    print(f"Model repo commit {commit[:7]}  |  xgboost {xgboost.__version__}  |  weather {fit.WEATHER_PATH.name}\n")
    print(f"{'Product':<22} {'trees':>5} {'rows':>5} {'wrong leaves':>13} {'max diff (units)':>17}")
    ok = True
    calendar = [f for f in fit.FEATURES if f not in ("temp_c", "precip_mm", "lag_7", "rolling_4w", "wow_change")]
    for app_product in app_model["products"]:
        name = app_product["name"]
        model, rows, n_trees = fitted[name]
        X = rows[fit.FEATURES]
        want = model.predict(X)
        want_leaves = model.get_booster().predict(xgboost.DMatrix(X), pred_leaf=True, iteration_range=(0, n_trees))
        want_leaves = np.asarray(want_leaves).reshape(len(X), -1)

        wrong_leaves, max_diff = 0, 0.0
        for r, (row_date, values) in enumerate(zip(rows["date"], X.to_numpy(dtype=float).tolist())):
            x32 = [served.f32(v) for v in values]
            wrong_leaves += sum(
                served.leaf_index(tree, x32) != int(want_leaves[r, k])
                for k, tree in enumerate(app_product["trees"])
            )
            max_diff = max(max_diff, abs(served.predict_raw(app_product, values) - float(want[r])))

            # The app's calendar features must equal the ones the model was fitted on.
            day = row_date.date()
            flags = served.holiday_flags(app_model, day)
            built = dict(zip(fit.FEATURES, served.build_features(app_model, app_product, day, 0.0, 0.0, *flags)))
            for f in calendar:
                assert built[f] == values[fit.FEATURES.index(f)], f"{f} differs on {day}"

        # The app's three sales-history features must equal pandas' on the same rows.
        sales = daily[daily["article"] == name].sort_values("date").reset_index(drop=True)
        rolling = sales["qty"].rolling(28).mean()
        weekly = sales["qty"].rolling(7).sum()
        wow = weekly / weekly.shift(7) - 1
        for dow in range(7):
            i = sales.index[sales["date"].dt.day_of_week == dow][-1]
            lag_7, rolling_4w, wow_change = app_product["lags"][dow]
            assert lag_7 == sales["qty"].iloc[i] and abs(rolling_4w - rolling.iloc[i]) < 1e-9, f"lags differ for weekday {dow}"
            assert abs(wow_change - wow.iloc[i]) < 1e-9, f"wow_change differs for weekday {dow}"

        print(f"{name:<22} {n_trees:>5} {len(X):>5} {wrong_leaves:>13} {max_diff:>17.6f}")
        ok = ok and wrong_leaves == 0 and max_diff < MAX_DIFF

    if not ok:
        sys.exit("\nThe app's trees do not match XGBoost. Nothing written.")
    OUT_PATH.write_text(text + "\n")
    print(f"\nEvery row matches. Wrote {OUT_PATH.name} ({OUT_PATH.stat().st_size / 1024:.0f} KB), "
          f"sales history through {doc['sales_history_through']}.")


if __name__ == "__main__":
    main()
