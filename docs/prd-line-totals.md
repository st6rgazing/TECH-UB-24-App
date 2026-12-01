# PRD: line totals in the bakery sales table

Owner: Nico Lupin
Status: ready to build
Files expected to change: `app.py` (the sample rows only), `frontend/src/App.jsx` (the sample table only), `frontend/src/App.css` (one rule for the totals row)

## Problem

The sample sales table shows quantity and unit price for each sale, but not what the sale was worth. To see the money, the baker has to multiply quantity by price for every row and add the rows up.

## User

A baker glancing at recent sales to sanity-check the data the predictor is based on.

## What changes

1. A new "Line total" column: quantity times unit price for each row.
2. A totals row at the bottom: total items sold and total money.

Nothing else on the page changes.

## Acceptance criteria

Each one can be checked on the screen at http://localhost:5173, except number 8.

**Column**

1. The table has a sixth column headed "Line total", to the right of "Unit Price". Its header looks like the other five headers.
2. The three sample rows show `€0.90`, `€2.40` and `€3.30` in that column.
3. Money in the new column always has the € sign and two decimals.

**Totals row**

4. Below the three sample rows there is one more row. Its first cell reads `Total`.
5. In that row the Qty cell reads `6` and the Line total cell reads `€6.60`. The Time, Article and Unit Price cells are empty.
6. The totals row is bold, so it reads as a summary and not as a fourth sale.

**Nothing else moves**

7. While the table is loading, the single "Loading…" row spans all six columns.
8. `GET /api/sample` (open http://localhost:5001/api/sample) returns the same three rows as before, each with one extra field, `line_total_eur`. No existing field is renamed or removed.
9. The Predict form still works: hour 10, Tuesday, month 12, temperature 5, precipitation 0 gives `HALF batch` and a predicted revenue of 94.79.

## Out of scope

- The table's colours, header style, striping and hover (a teammate's change).
- The number of sample rows, sorting and filtering.
- The page title, the form, the Predict button and the result box.
- `model.py` and the model's output.

## Data needed

No new data. The line total is computed from the quantity and unit price already in the sample rows.

## Endpoint contract

No new endpoint. One existing endpoint gains one field.

- `GET /api/sample`
- Request: none.
- Response: a list of rows. Each row keeps `date`, `time`, `ticket_number`, `article`, `quantity` and `unit_price` exactly as now, and adds `line_total_eur`, a number equal to quantity times unit price, rounded to two decimals.

```json
[
  {"date": "2021-01-02", "time": "08:51", "ticket_number": 1, "article": "BAGUETTE", "quantity": 1, "unit_price": "€0.90", "line_total_eur": 0.9},
  {"date": "2021-01-02", "time": "09:12", "ticket_number": 2, "article": "PAIN AU CHOCOLAT", "quantity": 2, "unit_price": "€1.20", "line_total_eur": 2.4},
  {"date": "2021-01-02", "time": "10:33", "ticket_number": 3, "article": "CROISSANT", "quantity": 3, "unit_price": "€1.10", "line_total_eur": 3.3}
]
```

The page formats `line_total_eur` as money and adds up the totals row itself from `quantity` and `line_total_eur`.

## Screen

Only the sample table changes:

```
Date        Time   Article            Qty  Unit Price  Line total
2021-01-02  08:51  BAGUETTE           1    €0.90       €0.90
2021-01-02  09:12  PAIN AU CHOCOLAT   2    €1.20       €2.40
2021-01-02  10:33  CROISSANT          3    €1.10       €3.30
Total                                 6                €6.60      (bold)
```

## Risk

Teammates are editing `App.jsx` and `App.css` at the same time. Changes stay inside the sample table block and one new CSS rule, so a conflict on `git pull` is unlikely; if one happens, keep both sides.
