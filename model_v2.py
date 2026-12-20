"""
Fitted v2 model: one XGBoost per product, predicting the units sold in a day
for the five top baking products.

The fitted numbers live in model_v2_fitted.json, which tools/export_model_v2.py
writes from the team's model repo. This file only reads those numbers and walks
the trees, so the app needs no xgboost, pandas or scikit-learn.
"""

import json
import math
import os
import struct
from datetime import date, timedelta

MODEL_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "model_v2_fitted.json")

DEFAULT_TEMP_C = 12.0
DEFAULT_PRECIP_MM = 0.0


def f32(x: float) -> float:
    """Round to the nearest 32-bit float.

    XGBoost stores its split thresholds and reads its inputs as 32-bit floats.
    Both sides have to be rounded the same way here, or a value that sits
    exactly on a threshold goes down the wrong branch.
    """
    return struct.unpack("<f", struct.pack("<f", x))[0]


def lag_features(history: dict, dow: int) -> tuple[float, float, float]:
    """lag_7, rolling_4w and wow_change for a forecast on weekday `dow` (0 = Monday).

    lag_7 is the units sold on the most recent day in the sales window with
    that weekday. rolling_4w is the mean of the 28 days with sales ending on
    that day. wow_change is the change from the 7 days before to the 7 days
    ending on that day, as a fraction. Rows are days with sales, as the model
    counts them.
    """
    dates, qty = history["dates"], history["qty"]
    i = max(j for j, d in enumerate(dates) if date.fromisoformat(d).weekday() == dow)
    window = qty[i - 27 : i + 1]
    wow_change = sum(qty[i - 6 : i + 1]) / sum(qty[i - 13 : i - 6]) - 1
    return float(qty[i]), sum(window) / len(window), wow_change


def prepare(doc: dict) -> dict:
    """Turn the JSON document into the form predict() uses."""
    products = []
    for p in doc["products"]:
        trees = [
            {"f": t["f"], "t": [f32(v) for v in t["t"]], "l": t["l"], "r": t["r"]}
            for t in p["trees"]
        ]
        products.append({
            "name": p["name"],
            "unit_price_eur": round(p["avg_unit_price_eur"], 2),
            "base_score": f32(p["base_score"]),
            "trees": trees,
            "lags": [lag_features(p["history"], dow) for dow in range(7)],
        })
    return {
        "features": doc["features"],
        "sales_history_through": doc["sales_history_through"],
        "public_holidays": set(doc["public_holidays"]),
        "school_holidays": [tuple(pair) for pair in doc["school_holidays"]],
        "products": products,
    }


def load(path: str = MODEL_PATH) -> dict:
    with open(path) as fh:
        return prepare(json.load(fh))


def holiday_flags(model: dict, day: date) -> tuple[int, int]:
    """(is_jour_ferie, is_vacances) for a date, from the lists in the fitted file."""
    iso = day.isoformat()
    return (
        int(iso in model["public_holidays"]),
        int(any(start <= iso <= end for start, end in model["school_holidays"])),
    )


DOW_COLS   = ("is_mon", "is_tue", "is_wed", "is_thu", "is_fri", "is_sat", "is_sun")
MONTH_COLS = ("is_jan", "is_feb", "is_mar", "is_apr", "is_may", "is_jun",
              "is_jul", "is_aug", "is_sep", "is_oct", "is_nov", "is_dec")


def build_features(model: dict, product: dict, day: date, temp_c: float, precip_mm: float,
                   is_jour_ferie: int, is_vacances: int) -> list[float]:
    """The model's inputs for one product and one day, in the model's order."""
    dow = day.weekday()
    lag_7, rolling_4w, wow_change = product["lags"][dow]
    values = {
        "day_of_week":   dow,
        "month":         day.month,
        "week_of_year":  day.isocalendar()[1],
        "is_weekend":    int(dow >= 5),
        "is_jour_ferie": is_jour_ferie,
        "is_vacances":   is_vacances,
        "is_first_half": int(day.day <= 15),
        "temp_c":        temp_c,
        "precip_mm":     precip_mm,
        "lag_7":         lag_7,
        "rolling_4w":    rolling_4w,
        "wow_change":    wow_change,
    }
    for i, name in enumerate(DOW_COLS):
        values[name] = int(dow == i)
    for i, name in enumerate(MONTH_COLS, start=1):
        values[name] = int(day.month == i)
    return [float(values[name]) for name in model["features"]]


def leaf_index(tree: dict, x: list[float]) -> int:
    """Walk one tree and return the node it ends on. `x` must already be f32."""
    f, t, left, right = tree["f"], tree["t"], tree["l"], tree["r"]
    i = 0
    while left[i] != -1:
        i = left[i] if x[f[i]] < t[i] else right[i]
    return i


def predict_raw(product: dict, features: list[float]) -> float:
    """Predicted units, unrounded: the base score plus one leaf from every tree."""
    x = [f32(v) for v in features]
    return product["base_score"] + sum(t["t"][leaf_index(t, x)] for t in product["trees"])


def predict(model: dict, day: date, temp_c: float = DEFAULT_TEMP_C, precip_mm: float = DEFAULT_PRECIP_MM,
            is_jour_ferie: int | None = None, is_vacances: int | None = None) -> dict:
    """Predicted units and revenue for each product on `day`.

    The two holiday flags come from the date unless the caller forces them.
    """
    from_date = holiday_flags(model, day)
    is_jour_ferie = from_date[0] if is_jour_ferie is None else int(is_jour_ferie)
    is_vacances = from_date[1] if is_vacances is None else int(is_vacances)

    products = []
    for p in model["products"]:
        x = build_features(model, p, day, temp_c, precip_mm, is_jour_ferie, is_vacances)
        qty = max(0, round(predict_raw(p, x)))
        products.append({
            "name": p["name"],
            "predicted_qty": qty,
            "unit_price_eur": p["unit_price_eur"],
            "predicted_revenue_eur": round(qty * p["unit_price_eur"], 2),
        })
    return {
        "model": "v2",
        "date": day.isoformat(),
        "dow": day.weekday(),
        "inputs": {
            "temp_c": temp_c,
            "precip_mm": precip_mm,
            "is_jour_ferie": is_jour_ferie,
            "is_vacances": is_vacances,
        },
        "sales_history_through": model["sales_history_through"],
        "products": products,
        "predicted_qty_total": sum(p["predicted_qty"] for p in products),
        "predicted_revenue_eur": round(sum(p["predicted_revenue_eur"] for p in products), 2),
    }


# ── What drove a prediction ───────────────────────────────────────────────────
#
# Each prediction is split into what each input added to or took from an
# average day: exact Shapley values over groups of inputs, with the average
# day being the model's prediction averaged over days spread across the
# forecast's year, at the default weather and with each day's own holiday
# flags. Trees are additive, so each tree is split on its own, over only the
# groups it reads (at most a few), which keeps this cheap.

INPUT_GROUPS = {
    "weekday": ("day_of_week", "is_weekend", *DOW_COLS),
    "season":  ("month", *MONTH_COLS, "week_of_year", "is_first_half"),
    "holiday": ("is_jour_ferie",),
    "school":  ("is_vacances",),
    "temp":    ("temp_c",),
    "rain":    ("precip_mm",),
    "sales":   ("lag_7", "rolling_4w", "wow_change"),
}
BACKGROUND_STEP_DAYS = 5   # 73 days across the year, every weekday about equally


def _feature_groups(features: list[str]) -> list[str]:
    by_name = {f: g for g, names in INPUT_GROUPS.items() for f in names}
    return [by_name.get(f, f) for f in features]


def _tree_shapley(tree: dict, x: list[float], background: list[list[float]], groups: list[str]) -> dict:
    """Interventional Shapley values of one tree's output, per input group."""
    used = sorted({groups[f] for f in tree["f"] if f != -1})
    if not used:
        return {}
    n = len(used)
    weight = [math.factorial(k) * math.factorial(n - k - 1) / math.factorial(n) for k in range(n)]
    out = dict.fromkeys(used, 0.0)
    for b in background:
        value = {}
        for mask in range(1 << n):
            on = {used[i] for i in range(n) if mask >> i & 1}
            row = [xv if groups[j] in on else bv for j, (xv, bv) in enumerate(zip(x, b))]
            value[mask] = tree["t"][leaf_index(tree, row)]
        for i, g in enumerate(used):
            for mask in range(1 << n):
                if not mask >> i & 1:
                    out[g] += weight[bin(mask).count("1")] * (value[mask | 1 << i] - value[mask])
    return {g: v / len(background) for g, v in out.items()}


def explain(model: dict, day: date, temp_c: float = DEFAULT_TEMP_C, precip_mm: float = DEFAULT_PRECIP_MM,
            is_jour_ferie: int | None = None, is_vacances: int | None = None) -> dict:
    """Per product: the average-day prediction and what each input group added to it."""
    from_date = holiday_flags(model, day)
    is_jour_ferie = from_date[0] if is_jour_ferie is None else int(is_jour_ferie)
    is_vacances = from_date[1] if is_vacances is None else int(is_vacances)
    groups = _feature_groups(model["features"])
    start = date(day.year, 1, 1)
    background_days = [start + timedelta(days=n) for n in range(0, 365, BACKGROUND_STEP_DAYS)]

    products = []
    for p in model["products"]:
        x = [f32(v) for v in build_features(model, p, day, temp_c, precip_mm, is_jour_ferie, is_vacances)]
        background = [
            [f32(v) for v in build_features(model, p, d, DEFAULT_TEMP_C, DEFAULT_PRECIP_MM, *holiday_flags(model, d))]
            for d in background_days
        ]
        effects = dict.fromkeys(dict.fromkeys(groups), 0.0)
        for tree in p["trees"]:
            for g, v in _tree_shapley(tree, x, background, groups).items():
                effects[g] += v
        average_day = p["base_score"] + sum(
            sum(t["t"][leaf_index(t, b)] for t in p["trees"]) for b in background
        ) / len(background)
        products.append({
            "name": p["name"],
            "average_day_qty": round(average_day, 2),
            "effects": {g: round(v, 2) for g, v in effects.items()},
            "predicted_qty_raw": round(predict_raw(p, x), 2),
        })
    return {
        "date": day.isoformat(),
        "average_day": f"model prediction averaged over {len(background_days)} days spread across {day.year}, "
                       f"at {DEFAULT_TEMP_C:g} °C and {DEFAULT_PRECIP_MM:g} mm",
        "inputs": {"temp_c": temp_c, "precip_mm": precip_mm, "is_jour_ferie": is_jour_ferie, "is_vacances": is_vacances},
        "sales_history_through": model["sales_history_through"],
        "products": products,
    }
