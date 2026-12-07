# MISE — Bakery Revenue Predictor

Predicts how many units of each of the five top products a bakery will sell in a day, from the date, the weather and recent sales, and turns that into a bake plan.

## Model

`POST /api/predict` serves the v2 model: one XGBoost per product, from the model repo ([st6rgazing/TECH-UB-24-ModelV1](https://github.com/st6rgazing/TECH-UB-24-ModelV1), `model_v2.py`).

- `model_v2_fitted.json` holds the fitted numbers: the trees, unit prices, the last 35 days with sales, and the holiday dates.
- `model_v2.py` reads that file and walks the trees. It uses only the standard library, so the app needs no xgboost or pandas.
- The sales data ends on 2022-09-30 and the app has no database, so the two sales-history features are fixed at the last five weeks of data.

To refresh the fitted file after the model repo changes, run the export on your laptop against a clone of the model repo. It checks the app's trees against XGBoost on every row before it writes.

```bash
pip install pandas scikit-learn xgboost holidays
python tools/export_model_v2.py ../TECH-UB-24-ModelV1
```

## Run locally

You need two terminals.

**Terminal 1 — Flask API (port 5000)**

```bash
pip install -r requirements.txt
python app.py
```

**Terminal 2 — Vite dev server (port 5173)**

```bash
cd frontend
npm install
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173). The Vite dev server proxies `/api` requests to Flask on port 5000.

> **macOS AirPlay conflict** — if port 5000 is taken by AirPlay Receiver, run Flask on a different port and tell Vite about it:
> ```bash
> # Terminal 1
> PORT=5001 python app.py
> # Terminal 2
> FLASK_PORT=5001 npm run dev
> ```
> To fix it permanently, disable AirPlay Receiver in System Settings → General → AirDrop & Handoff.

## Deploy (Docker / Railway)

```bash
docker build -t mise-app .
docker run -p 5000:5000 mise-app
```

Railway: point it at this repo; it will detect the `Dockerfile` and run the two-stage build automatically.
