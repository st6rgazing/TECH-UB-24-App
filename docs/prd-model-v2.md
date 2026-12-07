# PRD: the v2 model behind `/api/predict`

Owner: Nico Lupin
Status: ready to build
Files expected to change: `app.py`, `frontend/src/App.jsx` (the forecast fetch, the demo-mode effect, and the five places the demo multiplier is used), `Dockerfile` (one `COPY` line), `README.md` (the model paragraph)
Files added: `model_v2.py`, `model_v2_fitted.json`, `tools/export_model_v2.py`
Files removed: `model.py` (the fitted v1 model)

## Problem

The app does not run the v2 model yet.

- The quantities on the Plan tab come from a table typed into `app.py`. The comment says "from model v2", but the numbers are the average units sold on each weekday in the sales data. They never change with the date, the weather or a holiday.
- Demo mode's weather sliders call the v1 hourly-revenue regression and scale every product by the same factor. At 5 °C and 4 mm of rain v1 cuts demand by 57%; v2 says about 6%.
- Demo mode's two holiday switches multiply by fixed numbers written in the page (public holiday ×0.75, school holidays ×1.15). v2 says a public holiday raises demand.
- `POST /api/predict`, the endpoint v1 was deployed behind, still returns v1's hourly revenue.

The V2 deliverable asks for the v2 model swapped in behind the same endpoint v1 used.

## User

The baker planning the day's bake on the Plan tab, and anyone trying demo mode to see what the model does with a different day, weather or holiday.

## What changes

1. `POST /api/predict` returns the v2 model's prediction: units sold that day for each of the five products.
2. The Plan tab gets its quantities from `POST /api/predict`.
3. In demo mode, the day, temperature, precipitation, public-holiday and school-holiday controls are sent to the model as inputs. Each product gets its own prediction. The fixed ×0.75 and ×1.15 and the v1 multiplier are removed.
4. v1 leaves the app: `model.py`, `GET /api/daily-forecast` (the typed-in table) and `GET /api/demo-multiplier` are removed.

## The model

v2 is the per-product XGBoost in the team's model repo (`st6rgazing/TECH-UB-24-ModelV1`, `model_v2.py`, commit `7444744`), used exactly as committed: fitted on the earliest 70% of days, Paris weather, eleven features. Nothing in that repo changes. The export was run with xgboost 3.4.1, and the acceptance numbers below are from that version.

It is packaged the way the model integration lab packaged the cluster model: the fitted numbers are written to a file and the app reads them. No xgboost, pandas or scikit-learn is added to the app.

- `tools/export_model_v2.py` is the only code that needs those packages. It is run on a laptop against a clone of the model repo, fits the five models by calling `model_v2.py`'s own functions, and writes `model_v2_fitted.json`: the trees, each product's average unit price, the last 35 days with sales per product, the model's school-holiday list, and the French public-holiday dates for 2021 to 2030. Before writing, it checks that walking the trees by hand gives the same prediction as XGBoost for every row in the data.
- `model_v2.py` in the app loads that file and walks the trees. Standard library only.

### Where the inputs come from

| Feature | Source in the app |
|---|---|
| `day_of_week`, `month`, `week_of_year`, `is_weekend`, `is_first_half` | The requested date. |
| `is_jour_ferie` | The request if it sends one; otherwise whether the date is a French public holiday. |
| `is_vacances` | The request if it sends one; otherwise the model's own school-holiday list, which covers 2021 and 2022 only, so any later date is 0. |
| `temp_c`, `precip_mm` | The request; otherwise 12 °C and 0 mm (the demo sliders' starting values). |
| `lag_7` | The product's units sold on the most recent day in the sales data with the same weekday. |
| `rolling_4w` | The mean of the 28 days with sales ending on that day (rows in the data, as the model counts them, not calendar days). |

The app has no database, and the sales data ends on 2022-09-30. So the two sales-history features are frozen at the last five weeks of data, and every forecast is "given the sales the model last saw". The response says so in `sales_history_through`.

## Acceptance criteria

Numbers below are the v2 model's, computed with XGBoost directly, for Tuesday 8 December 2026. Check them between 6 and 8 December, when "Tuesday" in demo mode means that date. Set every product's on-hand to 0 first.

**Plan tab, demo mode** (click "Production Plan" to open it, choose Day = Tuesday)

1. At 12 °C, 0 mm, both switches off, the five quantities are: Traditional Baguette 115, Croissant 23, Pain Au Chocolat 23, Banette 23, Baguette 27. No "Demand … vs baseline" line shows. The line only ever shows when its rounded percentage is not zero.
2. Public holiday on: 201, 58, 54, 38, 32. The line reads "Demand +82% vs baseline".
3. Public holiday off, School holidays on: 164, 30, 33, 31, 35. "Demand +39% vs baseline".
4. Both off, temperature 25 °C: 119, 27, 24, 26, 28. "Demand +6% vs baseline".
5. Temperature 0 °C: 104, 20, 20, 21, 26. "Demand -9% vs baseline".
6. Temperature 5 °C, precipitation 4 mm: 110, 20, 21, 21, 26. "Demand -6% vs baseline".
7. Day = Saturday, back at 12 °C and 0 mm, both off: 169, 52, 41, 32, 36.

**Nothing else moves**

8. The ↑ and ↓ buttons still add or remove 10% of the model's number, and moving a slider does not reset them. Changing the day does, as it does now.
9. Unit prices, sell-out times, batch counts, sort, on-hand, the print button, the Sales tab (sample table with line totals, quick-add) and Settings behave as before.
10. With demo mode closed, the Plan tab shows the v2 quantities for today at 12 °C and 0 mm.

**Endpoint** (Flask on port 5001)

11. `curl -s -X POST localhost:5001/api/predict -H 'Content-Type: application/json' -d '{"date":"2026-12-08"}'` returns `"model": "v2"`, the five quantities from criterion 1, and `"predicted_qty_total": 211`.
12. The body v1 took, `{"hour":10,"day_of_week":1,"month":12,"temp_c":5,"precip_mm":0}`, still gets a 200, now with the v2 answer for the next Tuesday at 5 °C. There is no `recommendation` field.
13. `{"date":"not-a-date"}` gets a 400 with an `error` message, not a crash.
14. A path under `/api/` that does not exist, such as the two removed endpoints, gets a JSON 404 and not the page.

**Packaging**

15. `python tools/export_model_v2.py ../TECH-UB-24-ModelV1` prints, for each product, the number of trees and the largest difference between the hand-walked trees and XGBoost over every row, and each difference is below 0.01 units.
16. `requirements.txt` is unchanged: `flask` and `gunicorn`.
17. `app.py` no longer imports `model`, and `docker build` copies `model_v2.py` and `model_v2_fitted.json` into the image.
18. After the push, the Railway URL passes criteria 1 and 11.

## Out of scope

- The model itself: features, the 70/30 split, Paris weather, the school-holiday list. Fitting on Mesquer weather is a separate change in the model repo.
- A live weather forecast, and live sales feeding `lag_7` and `rolling_4w`.
- Sell-out times (still the fixed table in `app.py`), batch sizes, the Sales and Settings tabs, the page's look and title.
- The v1 versus v2 comparison slide.

## Data needed

No new data in the app beyond `model_v2_fitted.json` (about 110 KB), which the export script writes from the model repo's `bakery_sales.csv` and `weather_paris.csv`. Those two files stay in the model repo.

## Endpoint contract

One endpoint changes, two are removed, none is added.

### `POST /api/predict`

Request: JSON, every field optional.

| Field | Meaning | Default |
|---|---|---|
| `date` | `YYYY-MM-DD`, the day to forecast | the server's today |
| `day_of_week` | 0 = Monday … 6 = Sunday. Used only when `date` is absent: the next such weekday, counting today. | none |
| `temp_c` | mean temperature that day, °C | 12 |
| `precip_mm` | total precipitation that day, mm | 0 |
| `is_jour_ferie` | 0 or 1, forces the public-holiday feature | from the date |
| `is_vacances` | 0 or 1, forces the school-holiday feature | from the date |
| `hour`, `month` | v1 fields. Accepted and ignored: v2 is daily, and the month comes from the date. | |

Response:

```json
{
  "model": "v2",
  "date": "2026-12-08",
  "dow": 1,
  "inputs": {"temp_c": 12.0, "precip_mm": 0.0, "is_jour_ferie": 0, "is_vacances": 0},
  "sales_history_through": "2022-09-30",
  "products": [
    {"name": "TRADITIONAL BAGUETTE", "predicted_qty": 115, "unit_price_eur": 1.23, "predicted_revenue_eur": 141.45, "sell_out_hour": 17, "sell_out_minute": 4},
    {"name": "CROISSANT", "predicted_qty": 23, "unit_price_eur": 1.13, "predicted_revenue_eur": 25.99, "sell_out_hour": 11, "sell_out_minute": 44}
  ],
  "predicted_qty_total": 211,
  "predicted_revenue_eur": 245.68,
  "vs_baseline": 1.0
}
```

- `products` always lists the five products in the model's order, with the same fields the page already reads (`name`, `predicted_qty`, `unit_price_eur`, `sell_out_hour`, `sell_out_minute`).
- `predicted_qty` is the model's prediction rounded to a whole unit, never below 0.
- `predicted_revenue_eur` is `predicted_qty × unit_price_eur`, per product and in total.
- `vs_baseline` is `predicted_qty_total` divided by the total for the same date at 12 °C, 0 mm and the date's own holiday flags. The page uses it for the "Demand … vs baseline" line.
- A value that cannot be read (a date that is not `YYYY-MM-DD`, a non-number) returns 400 and `{"error": "..."}`.

### Removed

- `GET /api/daily-forecast`: the typed-in weekday table. The page calls `/api/predict` instead.
- `GET /api/demo-multiplier`: the v1 ratio. Demo inputs go to `/api/predict`.

`GET /api/sample` is unchanged.

## Screen

Nothing is added or moved. On the Plan tab the quantities are the model's, and in demo mode they change product by product when a control changes:

```
Production Plan — Tuesday ▲
Model parameters — demo mode
Day [Tuesday]   Temperature ──●── 12°C   Precipitation ●──── 0mm   Public holiday [on]   School holidays [off]
Demand +82% vs baseline

1  Traditional Baguette   201 units
2  Croissant               58 units
…
```

The page sends the browser's own date for the chosen day, so the forecast is for the baker's day and not the server's.

## Risk

- Teammates may be editing `App.jsx` and `app.py`. The page change stays inside the forecast fetch, the demo effect and the three places the multiplier is used. On a conflict, keep both sides.
- A teammate with unpushed code that calls `/api/daily-forecast` or `/api/demo-multiplier` will find them gone after pulling; `/api/predict` returns the same product fields.
- Plan quantities drop from the weekday averages (for example Sunday's Traditional Baguette from 291 to about 233), because the model starts from late September 2022 sales.
- Re-running the export with a different XGBoost version can give slightly different trees. The export records the version and the model repo commit in the file.
