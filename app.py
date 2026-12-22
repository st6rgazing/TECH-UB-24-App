import json
import math
import os
import re
import uuid
from datetime import date, timedelta

import psycopg
from flask import Flask, jsonify, request, send_from_directory

import model_v2
import store

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 4 * 1024 * 1024

DIST = os.path.join(os.path.dirname(__file__), "frontend", "dist")
MODEL = model_v2.load()   # the fitted v2 model, read once at start-up

# Intraday sales curves (tools/export_sales_curves.py). Not part of the model:
# the page uses them to turn a day's forecast and the stock on hand into
# run-out and start times.
with open(os.path.join(os.path.dirname(__file__), "sales_curves.json")) as f:
    SALES_CURVES = json.load(f)

SAMPLE_ROWS = [
    {"date": "2021-01-02", "time": "08:51", "ticket_number": 1, "article": "BAGUETTE",          "quantity": 1, "unit_price": "€0.90"},
    {"date": "2021-01-02", "time": "09:12", "ticket_number": 2, "article": "PAIN AU CHOCOLAT",  "quantity": 2, "unit_price": "€1.20"},
    {"date": "2021-01-02", "time": "10:33", "ticket_number": 3, "article": "CROISSANT",          "quantity": 3, "unit_price": "€1.10"},
]
for row in SAMPLE_ROWS:
    row["line_total_eur"] = round(row["quantity"] * float(row["unit_price"].lstrip("€")), 2)


@app.route("/api/curves")
def curves():
    return jsonify(SALES_CURVES)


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


def _inputs(body):
    """(day, temp_c, precip_mm, is_jour_ferie, is_vacances) from a request body. Raises ValueError."""
    return (
        _day(body),
        _number(body, "temp_c", model_v2.DEFAULT_TEMP_C),
        _number(body, "precip_mm", model_v2.DEFAULT_PRECIP_MM),
        _flag(body, "is_jour_ferie"),
        _flag(body, "is_vacances"),
    )


def _body():
    body = request.get_json(force=True, silent=True) if request.data else {}
    if not isinstance(body, dict):
        raise ValueError("send a JSON object")
    return body


@app.route("/api/predict", methods=["POST"])
def predict_route():
    """The v2 model: units to expect that day for each of the five products.

    Every field is optional: date, day_of_week, temp_c, precip_mm,
    is_jour_ferie, is_vacances. v1's hour and month are accepted and ignored.
    """
    try:
        body = _body()
        day, temp_c, precip_mm, is_jour_ferie, is_vacances = _inputs(body)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    result = model_v2.predict(MODEL, day, temp_c, precip_mm, is_jour_ferie, is_vacances)

    # The same day at the default weather and with the date's own holiday flags.
    baseline = model_v2.predict(MODEL, day)["predicted_qty_total"]
    result["vs_baseline"] = round(result["predicted_qty_total"] / baseline, 4) if baseline else 1.0
    return jsonify(result)


@app.route("/api/explain", methods=["POST"])
def explain_route():
    """What drove each product's prediction: the same body as /api/predict.

    For each product, the prediction for an average day of the year and how
    much each input added or took away. `given` says which inputs the request
    set; the rest came from the date, the defaults or the fitted file.
    """
    try:
        body = _body()
        day, temp_c, precip_mm, is_jour_ferie, is_vacances = _inputs(body)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    result = model_v2.explain(MODEL, day, temp_c, precip_mm, is_jour_ferie, is_vacances)
    result["given"] = {k: body.get(k) is not None for k in ("temp_c", "precip_mm", "is_jour_ferie", "is_vacances")}
    result["school_holidays_through"] = max(end for _, end in MODEL["school_holidays"])
    for p in MODEL["products"]:
        lag_7, rolling_4w, wow_change = p["lags"][day.weekday()]
        out = next(e for e in result["products"] if e["name"] == p["name"])
        out["sales_inputs"] = {"lag_7": lag_7, "rolling_4w": round(rolling_4w, 1), "wow_change": round(wow_change, 3)}
    return jsonify(result)


@app.route("/api/state", methods=["GET", "PUT"])
def state_route():
    """This browser's saved data, named by the UUID in the X-Workspace header.

    GET returns {"state": ...}, null if nothing is saved yet. PUT replaces it.
    503 means there is no database to use; the page then keeps its own copy.
    """
    try:
        workspace = uuid.UUID(request.headers.get("X-Workspace", ""))
    except ValueError:
        return jsonify({"error": "X-Workspace must be a UUID"}), 400
    if not store.enabled():
        return jsonify({"error": "no database is set up"}), 503
    try:
        if request.method == "GET":
            return jsonify({"state": store.load(workspace)})
        store.save(workspace, _body())
        return jsonify({"saved": True})
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    except psycopg.Error:
        app.logger.exception("database error")
        return jsonify({"error": "the database is not available"}), 503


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
