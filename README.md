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
