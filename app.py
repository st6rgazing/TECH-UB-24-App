import os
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


@app.route("/api/sample")
def sample():
    return jsonify(SAMPLE_ROWS)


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
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)))
