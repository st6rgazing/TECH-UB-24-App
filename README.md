# MISE — Bakery Revenue Predictor

Predicts hourly revenue for a bakery given time-of-day, day-of-week, month, and weather inputs.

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

## Deploy (Docker / Railway)

```bash
docker build -t mise-app .
docker run -p 5000:5000 mise-app
```

Railway: point it at this repo; it will detect the `Dockerfile` and run the two-stage build automatically.
