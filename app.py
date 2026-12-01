import os
from flask import Flask, jsonify, render_template, request
from model import predict

app = Flask(__name__)

SAMPLE_ROWS = [
    {"date": "2021-01-02", "time": "08:51", "ticket_number": 1, "article": "BAGUETTE",          "quantity": 1, "unit_price": "€0.90"},
    {"date": "2021-01-02", "time": "09:12", "ticket_number": 2, "article": "PAIN AU CHOCOLAT",  "quantity": 2, "unit_price": "€1.20"},
    {"date": "2021-01-02", "time": "10:33", "ticket_number": 3, "article": "CROISSANT",          "quantity": 3, "unit_price": "€1.10"},
]


@app.route("/")
def index():
    return render_template("index.html")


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


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)))
