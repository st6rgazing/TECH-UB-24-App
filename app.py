import math
import os
import re
from datetime import date, timedelta

from flask import Flask, jsonify, request, send_from_directory

import model_v2

app = Flask(__name__)

DIST = os.path.join(os.path.dirname(__file__), "frontend", "dist")
MODEL = model_v2.load()   # the fitted v2 model, read once at start-up

SAMPLE_ROWS = [
    {"date": "2021-01-02", "time": "08:51", "ticket_number": 1, "article": "BAGUETTE",          "quantity": 1, "unit_price": "€0.90"},
    {"date": "2021-01-02", "time": "09:12", "ticket_number": 2, "article": "PAIN AU CHOCOLAT",  "quantity": 2, "unit_price": "€1.20"},
    {"date": "2021-01-02", "time": "10:33", "ticket_number": 3, "article": "CROISSANT",          "quantity": 3, "unit_price": "€1.10"},
]
for row in SAMPLE_ROWS:
    row["line_total_eur"] = round(row["quantity"] * float(row["unit_price"].lstrip("€")), 2)


# (hour, minute) when 90 % of daily demand is typically met, per product.
_SELLOUT = {
    "TRADITIONAL BAGUETTE": (17,  4),
    "CROISSANT":             (11, 44),
    "PAIN AU CHOCOLAT":      (11, 57),
    "BANETTE":               (13, 49),
    "BAGUETTE":              (12, 58),
}


@app.route("/api/sample")
def sample():
    return jsonify(SAMPLE_ROWS)


def _number(body, key, default):
    value = body.get(key)
    if value is None:
        return default
    try:
        number = float(value)
    except (TypeError, ValueError):
        number = math.nan
    if isinstance(value, bool) or not math.isfinite(number) or abs(number) > 1e6:
        raise ValueError(f"{key} must be a number")
    return number


def _flag(body, key):
    value = body.get(key)
    if value is None:
        return None            # let the model take it from the date
    if value in (0, 1):        # also True and False
        return int(value)
    raise ValueError(f"{key} must be 0 or 1")


def _day(body):
    """The day to forecast: `date`, else the next `day_of_week` counting today, else today."""
    today = date.today()
    if body.get("date") is not None:
        raw = body["date"]
        try:
            if not (isinstance(raw, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw)):
                raise ValueError
            return date.fromisoformat(raw)
        except ValueError:
            raise ValueError("date must be a real date written YYYY-MM-DD")
    dow = body.get("day_of_week")
    if dow is None:
        return today
    if isinstance(dow, bool) or not isinstance(dow, int) or not 0 <= dow <= 6:
        raise ValueError("day_of_week must be a whole number from 0 (Monday) to 6 (Sunday)")
    return today + timedelta(days=(dow - today.weekday()) % 7)


@app.route("/api/predict", methods=["POST"])
def predict_route():
    """The v2 model: units to expect that day for each of the five products.

    Every field is optional: date, day_of_week, temp_c, precip_mm,
    is_jour_ferie, is_vacances. v1's hour and month are accepted and ignored.
    """
    body = request.get_json(force=True, silent=True) if request.data else {}
    if not isinstance(body, dict):
        return jsonify({"error": "send a JSON object"}), 400
    try:
        day = _day(body)
        temp_c = _number(body, "temp_c", model_v2.DEFAULT_TEMP_C)
        precip_mm = _number(body, "precip_mm", model_v2.DEFAULT_PRECIP_MM)
        is_jour_ferie = _flag(body, "is_jour_ferie")
        is_vacances = _flag(body, "is_vacances")
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    result = model_v2.predict(MODEL, day, temp_c, precip_mm, is_jour_ferie, is_vacances)
    for product in result["products"]:
        product["sell_out_hour"], product["sell_out_minute"] = _SELLOUT[product["name"]]

    # The same day at the default weather and with the date's own holiday flags.
    baseline = model_v2.predict(MODEL, day)["predicted_qty_total"]
    result["vs_baseline"] = round(result["predicted_qty_total"] / baseline, 4) if baseline else 1.0
    return jsonify(result)


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve(path):
    if path.startswith("api/"):
        return jsonify({"error": "not found"}), 404
    if not os.path.isdir(DIST):
        return ("frontend/dist not found — run 'cd frontend && npm run build' "
                "or use the Vite dev server on :5173"), 404
    full = os.path.join(DIST, path)
    if path and os.path.isfile(full):
        return send_from_directory(DIST, path)
    return send_from_directory(DIST, "index.html")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5001)))
