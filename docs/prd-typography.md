# PRD: typography pass for the baker's glance

Owner: Nico Lupin
Status: ready to build
Files expected to change: `frontend/src/App.css`, `frontend/src/App.jsx`

## Problem

After pressing Predict, the baker has to read the result box to find out what to do. The predicted revenue is the biggest line, and the batch recommendation, which is the thing the baker acts on, is smaller and sits under it. The section headings are close in size to body text, and the form fields and button are small for a finger on a phone.

## User

A baker checking the page on a phone or tablet in the middle of a shift, hands busy, looking for one answer: how much to bake this hour.

## What changes

1. The recommendation becomes the headline of the result box.
2. Section headings get larger and bolder, with no other styling.
3. Form fields, the dropdown and the Predict button get bigger text and more padding.
4. On a narrow screen the form goes to one column.

The page font stays Garamond (already shipped). This PRD does not change it.

## Acceptance criteria

Each one can be checked on the screen at http://localhost:5173.

**Result box (after pressing Predict)**

1. The first line of the result box is the batch size alone: `FULL batch`, `HALF batch` or `MINIMAL batch`. The words "Recommendation:" no longer appear.
2. That line is the largest text on the page, larger than the page title: 2rem, bold.
3. It keeps its colour: green for FULL, orange for HALF, red for MINIMAL.
4. The second line reads `Predicted revenue: €94.79` (with the predicted value), at 1.1rem, not bold.
5. With hour 10, Tuesday, month 12, temperature 5, precipitation 0, the box shows `HALF batch` and `Predicted revenue: €94.79`, the same values as before this change.

**Section headings**

6. "Sample: Bakery Sales Table" and "Predict an Hour" are 1.35rem, bold, and darker than now (`#333`). No underline, no small caps, no rule.

**Form**

7. Every input, the day-of-week dropdown and the Predict button show text at 1rem or larger.
8. Every input, the dropdown and the button are at least 44px tall.
9. The Predict button text is 1.1rem and bold.
10. At a window width of 375px the form shows one field per row, the button spans the full width, and the page does not scroll sideways.
11. At a window width of 800px the form still shows two fields per row, as now.

## Out of scope

- The page title and the subtitle under it (a teammate's change).
- The sample table's styling (a teammate's change).
- The dropdown's options or behaviour (a teammate's change). Only its size is touched here.
- Colours, other than keeping the three recommendation colours.
- The backend, `model.py`, and the model's output.

## Data needed

None. No new data and no database change.

## Endpoint contract

No new endpoint and no change to an existing one. The page keeps using:

- `POST /api/predict`
- Request: `{"hour": 10, "day_of_week": 1, "month": 12, "temp_c": 5, "precip_mm": 0}`
- Response: `{"predicted_revenue_eur": 94.79, "recommendation": "HALF batch"}`

The response fields are displayed in a different order and size. They are not renamed.

## Screen

Top to bottom, unchanged in order:

1. Page title and subtitle (untouched).
2. Heading "Sample: Bakery Sales Table" (larger), then the table (untouched).
3. Heading "Predict an Hour" (larger), then the form: five fields in two columns on a wide screen, one column on a phone, with the full-width Predict button last.
4. Result box, shown only after Predict:

```
HALF batch                      (2rem, bold, orange)
Predicted revenue: €94.79       (1.1rem, regular)
```

## Risk

A teammate is changing the dropdown and another the title, both in `App.css` or `App.jsx`. Expect a merge conflict on `git pull`; keep both sides.
