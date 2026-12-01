import os
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# ── Fitted v1 linear regression coefficients (from model_v1/model.py) ────────
# Trained on French bakery POS data (Jan 2021 – Sep 2022, ~234k item rows)
# Target: hourly revenue (€)

INTERCEPT = 9.633981795035893

COEFS = {
    "day_of_week":  2.5731702408336745,
    "month":        0.07823985384644061,
    "is_weekend":   30.82249751706561,
    "temp_c":       3.324092865907218,
    "precip_mm":   -8.840920232302008,
    "is_raining":   4.8009049234080345,
    "h_7":        -22.413619083730772,
    "h_8":         42.555635563332295,
    "h_9":         43.417118039580245,
    "h_10":        65.0195307467962,
    "h_11":        90.95444316883876,
    "h_12":        94.85637253688239,
    "h_13":       -23.941610602088225,
    "h_14":       -38.96525697279107,
    "h_15":       -74.87702496813597,
    "h_16":       -30.73508028827986,
    "h_17":       -21.711084534513418,
    "h_18":       -26.670747739205893,
    "h_19":       -61.585249419806594,
    "h_20":       -35.90342644687869,
    "h_7_wknd":  -21.124663972464777,
    "h_8_wknd":   40.30761863677523,
    "h_9_wknd":   94.83590976921269,
    "h_10_wknd":  84.16350894260599,
    "h_11_wknd":  63.23866515461304,
    "h_12_wknd": -10.513612117702191,
    "h_13_wknd": -46.38559048899939,
    "h_14_wknd": -29.71268402076875,
    "h_15_wknd": -24.622993874411875,
    "h_16_wknd": -28.283640231782886,
    "h_17_wknd": -29.7402985572706,
    "h_18_wknd": -22.61588566565155,
    "h_19_wknd": -38.723836057089,
    "h_20_wknd":   0.0,
}

# Decision thresholds: mean ± 0.5 std of training hourly revenue
HIGH_THRESH = 151.19   # → FULL batch
LOW_THRESH  =  52.13   # → HALF batch  (below → MINIMAL batch)

# ── Sample rows from bakery sales table ───────────────────────────────────────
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
def predict():
    data = request.get_json()
    hour        = int(data["hour"])
    day_of_week = int(data["day_of_week"])
    month       = int(data["month"])
    temp_c      = float(data["temp_c"])
    precip_mm   = float(data["precip_mm"])

    is_weekend = 1 if day_of_week >= 5 else 0
    is_raining = 1 if precip_mm > 0.1 else 0

    # Build feature vector (all zero, then fill in)
    features = {k: 0 for k in COEFS}
    features.update({
        "day_of_week": day_of_week,
        "month":       month,
        "is_weekend":  is_weekend,
        "temp_c":      temp_c,
        "precip_mm":   precip_mm,
        "is_raining":  is_raining,
    })
    h_col = f"h_{hour}"
    if h_col in features:
        features[h_col] = 1
    wknd_col = f"h_{hour}_wknd"
    if wknd_col in features:
        features[wknd_col] = is_weekend

    pred = INTERCEPT + sum(COEFS[k] * features[k] for k in COEFS)
    pred = max(0.0, round(pred, 2))

    if pred >= HIGH_THRESH:
        recommendation = "FULL batch"
    elif pred >= LOW_THRESH:
        recommendation = "HALF batch"
    else:
        recommendation = "MINIMAL batch"

    return jsonify({"predicted_revenue_eur": pred, "recommendation": recommendation})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)))
