# v1 vs v2 on the same held-out days and the same baseline.
# Held-out = model_v2.random_week_split (random 30% of calendar weeks, every month).
# Cost: overstock 50% x (forecast - actual) x price; understock 130% x (actual - forecast) x price.
import sys, json, importlib.util, pathlib, warnings; warnings.filterwarnings("ignore"); sys.dont_write_bytecode = True
import numpy as np, pandas as pd
from sklearn.metrics import r2_score, mean_squared_error, mean_absolute_error
REPO = pathlib.Path("/Users/mariam/Desktop/pip/model/model_v1")
def load(name, f):
    s = importlib.util.spec_from_file_location(name, REPO / f); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
v1 = load("v1", "model.py"); v2 = load("v2", "model_v2.py")
TOP, F = v2.TOP_PRODUCTS, v2.FEATURES
OVER, UNDER = 0.50, 1.30
def cost(y, f): e = f - y; return np.where(e > 0, OVER * e, UNDER * -e)

daily, price = v2.load_daily(v2.DATA_PATH)
df = v2.add_lag_features(v2.add_calendar_features(v2.merge_weather(daily, v2.load_daily_weather(v2.WEATHER_PATH))))
odm = df.date.nunique() / ((df.date.max() - df.date.min()).days / 30.44)

h = v1.merge_weather(v1.load_hourly(v1.DATA_PATH), pd.read_csv(v1.WEATHER_PATH, parse_dates=["datetime"]).assign(date=lambda w: w.datetime.dt.normalize(), hour=lambda w: w.datetime.dt.hour))
feats = v1.get_features(h)
raw = pd.read_csv(v1.DATA_PATH, parse_dates=["date"]); raw["unit_price"] = raw.unit_price.apply(v1.parse_price); raw["rev"] = raw.Quantity * raw.unit_price

def run(split, tag):
    rows, pp = [], []
    tests = {a: split(df[df.article == a]) for a in TOP}
    test_dates = set(pd.concat([te for _, te in tests.values()]).date)
    htr, hte = h[~h.date.isin(test_dates)], h[h.date.isin(test_dates)]
    m1 = v1.fit(htr, feats)
    v1_day = pd.Series(np.clip(m1.predict(hte[feats]), 0, None), index=hte.date.values).groupby(level=0).sum()
    rtr = raw[~raw.date.isin(test_dates)]
    share = {a: rtr[rtr.article == a].rev.sum() / rtr.rev.sum() for a in TOP}
    for a in TOP:
        tr, te = tests[a]; m = v2.fit_model(tr)
        ptr = np.clip(m.predict(tr[F]), 0, None); pte = np.clip(m.predict(te[F]), 0, None)
        pp.append([a.title().replace("Au ", "au "), str(m.best_iteration + 1), f"{r2_score(tr.qty, ptr):.2f}", f"{r2_score(te.qty, pte):.2f}",
                   f"{np.sqrt(mean_squared_error(te.qty, pte)):.0f}", f"{mean_absolute_error(te.qty, pte):.0f}",
                   f"{100*np.abs(te.qty-pte).sum()/te.qty.sum():.0f}%", f"{te.qty.mean():.0f}"])
        y = te.qty.values * price[a]; base = np.full(len(te), tr.qty.mean() * price[a])
        f1 = v1_day.reindex(te.date.values).values * share[a]
        for d, yy, b, p1, p2 in zip(te.date.values, y, base, f1, pte * price[a]):
            rows.append(dict(date=d, article=a, y=yy, base=b, v1=p1, v2=p2))
    R = pd.DataFrame(rows).dropna(); nd = R.date.nunique(); out = {}
    for k in ["base", "v1", "v2"]:
        out[k] = dict(r2=float(np.mean([r2_score(R[R.article == a].y, R[R.article == a][k]) for a in TOP])),
                      rmse=float(np.sqrt(mean_squared_error(R.y, R[k]))), wape=float(100 * np.abs(R.y - R[k]).sum() / R.y.sum()),
                      cost_month=float(cost(R.y, R[k]).sum() / nd * odm))
        print(tag, k, {kk: round(vv, 2) for kk, vv in out[k].items()})
    R["month"] = pd.to_datetime(R.date).dt.to_period("M")
    drift = R.groupby("month").apply(lambda s: pd.Series({k: 100 * np.abs(s.y - s[k]).sum() / s.y.sum() for k in ["v1", "v2"]}))
    return dict(out=out, pp=pp, test_days=nd, test_weeks=int(pd.to_datetime(R.date).dt.to_period("W").nunique()),
                drift={str(k): v for k, v in drift.round(1).to_dict("index").items()})

res = dict(random=run(v2.random_week_split, "random"), chrono=run(v2.chronological_split, "chrono"), per_month=odm)
print("random test days", res["random"]["test_days"], "weeks", res["random"]["test_weeks"])
print("chrono drift", res["chrono"]["drift"])
for r in res["random"]["pp"]: print(r)
json.dump(res, open("results2.json", "w"), indent=1)
