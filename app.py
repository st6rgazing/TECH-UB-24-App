import os
from datetime import date
from flask import Flask, jsonify, request, send_from_directory
from model import predict

app = Flask(__name__)

DIST = os.path.join(os.path.dirname(__file__), "frontend", "dist")

SAMPLE_ROWS = [
    {"date": "2021-01-02", "time": "08:51", "ticket_number": 1, "article": "BAGUETTE",          "quantity": 1, "unit_price": "€0.90"},
    {"date": "2021-01-02", "time": "09:12", "ticket_number": 2, "article": "PAIN AU CHOCOLAT",  "quantity": 2, "unit_price": "€1.20"},
    {"date": "2021-01-02", "time": "10:33", "ticket_number": 3, "article": "CROISSANT",          "quantity": 3, "unit_price": "€1.10"},
]
for row in SAMPLE_ROWS:
    row["line_total_eur"] = round(row["quantity"] * float(row["unit_price"].lstrip("€")), 2)


# Predicted daily qty per product per weekday (Mon=0 … Sun=6), from model v2.
_QTY = {
    "TRADITIONAL BAGUETTE": [186, 153, 176, 165, 161, 231, 291],
    "CROISSANT":             [ 40,  30,  34,  35,  37,  60, 104],
    "PAIN AU CHOCOLAT":      [ 34,  29,  31,  32,  37,  49,  80],
    "BANETTE":               [ 36,  31,  33,  36,  34,  43,  52],
    "BAGUETTE":              [ 34,  31,  30,  31,  33,  42,  54],
}
_PRICE = {
    "TRADITIONAL BAGUETTE": 1.23,
    "CROISSANT":             1.13,
    "PAIN AU CHOCOLAT":      1.23,
    "BANETTE":               1.08,
    "BAGUETTE":              0.93,
}
# (hour, minute) when 90 % of daily demand is typically met, per product.
_SELLOUT = {
    "TRADITIONAL BAGUETTE": (17,  4),
    "CROISSANT":             (11, 44),
    "PAIN AU CHOCOLAT":      (11, 57),
    "BANETTE":               (13, 49),
    "BAGUETTE":              (12, 58),
}


@app.route("/api/daily-forecast")
def daily_forecast():
    # dow: 0=Mon … 6=Sun. Defaults to today.
    today_dow = (date.today().weekday())   # Python weekday: 0=Mon
    dow = int(request.args.get("dow", today_dow))
    dow = max(0, min(6, dow))

    products = [
        {
            "name":           name,
            "predicted_qty":  _QTY[name][dow],
            "unit_price_eur": _PRICE[name],
            "sell_out_hour":  _SELLOUT[name][0],
            "sell_out_minute": _SELLOUT[name][1],
        }
        for name in _QTY
    ]
    return jsonify({"dow": dow, "products": products})


@app.route("/api/sample")
def sample():
    return jsonify(SAMPLE_ROWS)


@app.route("/api/demo-multiplier")
def demo_multiplier():
    """Compare weather-adjusted revenue to baseline (12°C, 0mm) across all baking hours."""
    from datetime import date as _date
    dow = int(request.args.get("dow", 3))
    temp_c = float(request.args.get("temp_c", 12))
    precip_mm = float(request.args.get("precip_mm", 0))
    month = _date.today().month

    hours = range(7, 21)
    demo_rev  = sum(predict(h, dow, month, temp_c, precip_mm)["predicted_revenue_eur"] for h in hours)
    base_rev  = sum(predict(h, dow, month, 12.0,   0.0     )["predicted_revenue_eur"] for h in hours)

    ratio = round(demo_rev / base_rev, 4) if base_rev > 0 else 1.0
    return jsonify({"multiplier": ratio, "demo_revenue_eur": round(demo_rev, 2), "base_revenue_eur": round(base_rev, 2)})


@app.route("/api/predict", methods=["POST"])
def predict_route():
    data = request.get_json()
    result = predict(
        hour=int(data["hour"]),
        day_of_week=int(data["day_of_week"]),
        month=int(data["month"]),
        temp_c=float(data["temp_c"]),
        precip_mm=float(data["precip_mm"]),
    )
    return jsonify(result)


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve(path):
    if not os.path.isdir(DIST):
        return ("frontend/dist not found — run 'cd frontend && npm run build' "
                "or use the Vite dev server on :5173"), 404
    full = os.path.join(DIST, path)
    if path and os.path.isfile(full):
        return send_from_directory(DIST, path)
    return send_from_directory(DIST, "index.html")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5001)))
