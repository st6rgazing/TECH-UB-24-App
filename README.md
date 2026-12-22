# MISE — know what to bake today

MISE is a bake planner for independent bakeries. For each product it says how many to bake, when to start each batch and which oven to use, and it re-plans as the day's sales and stock come in.

Live demo: [tech-ub-24-app-production-63d56a23.up.railway.app](https://tech-ub-24-app-production-63d56a23.up.railway.app/)

## What's in the app

The landing page explains MISE. **Try now** opens the app, which has four tabs.

- **Plan.** One row per product, sorted by start time or quantity, shown as a list or a grid. Each product shows:
  - how many to bake;
  - stock on hand, which you can edit;
  - when to start the next batch;
  - batch size and bake time (click **Batch ×12** to change them for that product).

  **Start** puts a batch in an oven. **↑/↓** raises or lowers a forecast in 10% steps. The **?** shows what drove the forecast (weekday, month, weather, holidays). The print button gives a paper bake list.
- **Kitchen.** Each oven with the time left on its batch, and every batch still to bake, assigned to the oven that can take it soonest. Batches that can't start on time are marked late.
- **Sales.** Log sales during the day. Logged sales come off the stock and update the plan.
- **Settings.** Batch size and bake time for every product, plus display options: batch counts, sold today, in oven, and the forecast breakdown.

The flask button in the bottom-left corner opens the demo controls. They let you pick any day and set the weather and holidays. **Back to live** returns to today.

### Where the data is kept

Stock on hand, logged sales, ovens, batches and batch settings are saved in Postgres. There are no logins: each browser makes up a random ID and sees only its own data. Clearing the browser's data loses the ID, and with it the way back to that data.

The browser also keeps a copy (`localStorage`), so the app still works if the database is down or not set up. Changes made in the meantime are sent on the next change or visit. Display options and the list/grid choice are kept only in the browser.

The tables are in `db/schema.sql`. The app creates them when it first connects.

## Model

The forecast is the v2 model from the model repo, [st6rgazing/TECH-UB-24-ModelV1](https://github.com/st6rgazing/TECH-UB-24-ModelV1) (`model_v2.py`, branch `model-v2-random-split`). There is one XGBoost model per product, for the bakery's five best sellers: Traditional Baguette, Croissant, Pain au Chocolat, Banette and Baguette. Each model predicts the units sold in a day.

- **Inputs (24):** weekday and month (one-hot), public holiday, Paris Zone C school holiday, mean temperature, total rain, and the week-on-week change in sales.
- **Training data:** a French bakery's till sales, January 2021 to September 2022 (Kaggle "Bakery Sales"), with Paris weather from Open-Meteo.
- **Test data:** a random 30% of calendar weeks, held out whole so no day leaks into training.

Results on the 175 held-out days:

| | R² | Forecast error (WAPE) | Waste + stockout cost per month |
|---|---|---|---|
| Baseline: average day | 0.00 | 48% | €4,451 |
| v1: linear regression on hourly revenue | 0.27 | 40% | €3,588 |
| **v2: XGBoost per product** | **0.64** | **25%** | **€2,312** |

v1 predicts the bakery's total revenue per hour. To compare it with v2, its forecast is summed to a day and split across the five products by their share of revenue.

Cost assumptions: an unsold unit costs 50% of its price, and a missed sale costs 100% of its price. `docs/model-summary-eval.py` recomputes the table. It reads the model repo from a local path set at the top of the file.

### How the app serves it

- **`model_v2_fitted.json`** holds the fitted numbers: the trees, unit prices, the holiday dates and the model repo commit they came from.
- **`model_v2.py`** reads that file and walks the trees. It uses only the standard library, so the app needs no xgboost or pandas.
- **Sales history:** the data ends on 2022-09-30, so the week-on-week change is fixed at the last weeks of data.
- **`sales_curves.json`** holds each product's share of the day's sales in every 15-minute slot, for weekdays, Saturdays and Sundays. `frontend/src/stock.js` uses it with the forecast and stock on hand to work out run-out times, start times and batches.

To refresh both files after the model repo changes, run the exports on your laptop against a clone of the model repo. The model export checks the app's trees against XGBoost on every row before it writes.

```bash
pip install pandas scikit-learn xgboost holidays
python tools/export_model_v2.py ../TECH-UB-24-ModelV1
python tools/export_sales_curves.py ../TECH-UB-24-ModelV1
```

## API

| Route | What it returns |
|---|---|
| `POST /api/predict` | Units per product for a day. Every field is optional: `date`, `day_of_week`, `temp_c`, `precip_mm`, `is_jour_ferie`, `is_vacances`. |
| `POST /api/explain` | The same body as `/api/predict`. For each product, the forecast for an average day and how much each input added or took away. |
| `GET /api/state` | The browser's saved data, `null` if it has none. The browser's ID goes in the `X-Workspace` header. |
| `PUT /api/state` | Replaces the browser's saved data. |
| `GET /api/curves` | The intraday sales curves. |
| `GET /api/sample` | Three sample till rows. |

## Files

```
app.py                 Flask API, and serves the built frontend
store.py               loads and saves each browser's data in Postgres
db/schema.sql          the database tables
model_v2.py            reads model_v2_fitted.json and predicts
model_v2_fitted.json   the fitted v2 model
sales_curves.json      intraday sales curves
tools/                 exports from the model repo (run on a laptop)
frontend/src/          React app: App.jsx (Plan, Sales, Settings), Kitchen.jsx,
                       Landing.jsx, DemoControls.jsx, stock.js (planning maths),
                       saved.js (saves to the database)
docs/                  model summary deck, evaluation script, PRDs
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

To save to a database, start Flask with `DATABASE_URL` set, for example `DATABASE_URL=postgresql://localhost/mise python app.py`. Without it, data stays in the browser.

Then open [http://localhost:5173](http://localhost:5173). The Vite dev server sends `/api` requests to Flask on port 5000.

> **macOS AirPlay conflict:** if AirPlay Receiver has taken port 5000, run Flask on a different port and tell Vite about it.
> ```bash
> # Terminal 1
> PORT=5001 python app.py
> # Terminal 2
> FLASK_PORT=5001 npm run dev
> ```
> To fix it for good, turn off AirPlay Receiver in System Settings → General → AirDrop & Handoff.

## Deploy (Docker / Railway)

```bash
docker build -t mise-app .
docker run -p 5000:5000 mise-app
```

Railway: point it at this repo. It finds the `Dockerfile` and runs the two-stage build (build the frontend, then serve it from Flask).

For the database, add a Postgres service to the Railway project, and give the app service the variable `DATABASE_URL=${{Postgres.DATABASE_URL}}`.
