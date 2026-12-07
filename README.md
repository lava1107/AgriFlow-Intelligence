# AgriFlow Intelligence

**AI-Powered Adaptive Agricultural Supply Chain Management Platform** — built for the **ADAPTIX Open Innovation Hackathon** (Agricultural Supply Chain Domain).

AgriFlow Intelligence shifts agricultural supply-chain operations from reactive firefighting to predictive, coordinated, and explainable decision-making—connecting **Farmers, Collection Hubs, Cold Storage Facilities, Transporters, Buyers, and Supply-Chain Administrators**.

---

## Core Modules

1. **Executive Dashboard (`/`)** — Live KPIs and 5 interactive Recharts visualizations computed directly from backend database records, plus high-priority alerts, AI recommendations, and activity feed.
2. **Farmer Management (`/farmers`, `/farmers/:id`)** — Full CRUD, search, district/crop filters, and rich individual farmer profiles (registered crops, harvest history, inventory, buyer matches, deliveries).
3. **Harvest Intelligence Engine (`/harvest-intelligence`)** — Crop harvest forecasting, expected vs. demand gap analysis, surplus/shortage alerts, and illustrative Scikit-learn Ridge baseline forecasts.
4. **Quality & Spoilage Intelligence (`/quality-spoilage`)** — Transparent condition-based spoilage risk scoring (0–100) + optional Scikit-learn RandomForest auxiliary layer, factor breakdown, and handling priority.
5. **Intelligent Market Matching Engine (`/market-matching`)** — Ranks compatible buyers using `Estimated Net Return = (Offered Price × Qty) − Estimated Transport Cost − Handling Costs`, proximity, quality, and spoilage urgency with human-in-the-loop controls (`Accept`, `Reject`, `Send for Confirmation`).
6. **Adaptive Logistics Engine (`/logistics`)** — NetworkX shortest-path routing over a simulated South India trade hub graph, vehicle recommendation, assignment, and live **Vehicle Breakdown Disruption Recovery**.
7. **Smart Storage Management (`/storage`)** — Capacity monitoring, unsuitable storage detection, and AI suitability scoring for cold/controlled-atmosphere facilities.
8. **AI Decision & Coordination Center (`/decision-center`)** — Central deterministic orchestrator unifying all modules into explainable recommendations with human approval, plus buyer-cancellation simulation.
9. **Guided Judge Demo Mode (`/judge-demo`)** — 7-stage interactive hackathon presentation console walking through the complete 1,000 kg Madurai tomato scenario (farmer lot, spoilage risk, buyer matching, logistics/storage, AI decision & approval, buyer cancellation adaptation, vehicle unavailability reassignment, and original vs. adaptive plan summary).

---

## Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router v6, Recharts, Lucide React, Axios
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy ORM
- **Database:** PostgreSQL (with automatic documented SQLite development fallback)
- **AI / ML / Optimization:** Scikit-learn, Pandas, NumPy, NetworkX, deterministic explainable rules

---

## Project Structure

```text
agriflow-intelligence/
├── frontend/               # React + Vite + Tailwind CSS application
├── backend/                # FastAPI modular backend (models, schemas, routers, intelligence, services)
├── ml/                     # Illustrative datasets, Scikit-learn training & evaluation scripts
├── docs/                   # Architecture and judge demonstration guide
├── README.md
└── .gitignore
```

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and configure:

- `DATABASE_URL`: PostgreSQL URI (e.g., `postgresql+psycopg2://postgres:your_password@localhost:5432/agriflow_db`) or SQLite fallback (`sqlite:///./agriflow_dev.db`).
- `SECRET_KEY`: Random secret string for JWT signing.
- `CORS_ORIGINS`: Comma-separated allowed frontend origins (default `http://localhost:5173,http://127.0.0.1:5173`).

---

## Setup & Run Instructions

### 1. Database Setup
- **SQLite Development Fallback (Zero-config):** Included by default in `backend/.env`. Tables and realistic Indian agricultural sample data are automatically seeded idempotently on backend startup.
- **PostgreSQL (Optional Production):** Create a database `agriflow_db`, update `DATABASE_URL` in `backend/.env`, and start the FastAPI backend—SQLAlchemy creates all 17 normalized tables and seeds initial records automatically.

### 2. Backend Setup
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
- Backend API: `http://127.0.0.1:8000`
- Swagger API Docs: `http://127.0.0.1:8000/docs`

### 3. ML Training (Optional — Generate Illustrative Models Locally)
*(Note: `.joblib` model binaries are gitignored; if not already present locally in `ml/models/`, run the scripts below to generate them.)*
```bash
python ml/training/train_spoilage_model.py
python ml/training/train_harvest_model.py
python ml/evaluation/evaluate_models.py
```

### 4. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
- Frontend URL: `http://localhost:5173`

---

## Demo Login Details

The platform opens directly in Hackathon Judge View, and also includes working JWT authentication at `/login`:
- **Admin:** `admin` / `admin123`
- **Farmer (Ravi):** `ravi.farmer` / `farmer123`
- **Buyer:** `buyer.demo` / `buyer123`

---

## Running the 1,000 kg Tomato Demo Scenario

See [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md) for the step-by-step judge walkthrough. You can launch the guided 7-stage presentation directly via the **Start Judge Demo** button in the top navigation bar or on the Executive Dashboard.

---

## Limitations & Future Improvements

- **Simulated Telemetry & Routing:** Road distances (`geo_network.py`), transport rates, and weather/yield baselines are simulated prototype estimates rather than live GPS/mandi feeds.
- **Spoilage Risk vs. Lab Shelf Life:** Risk scores are condition-based heuristics + illustrative Scikit-learn classification on synthetic data, not validated post-harvest laboratory shelf-life assays.
- **Future Enhancements:** Integrate live e-NAM / Agmarknet mandi price APIs, IoT cold-room temperature sensors via MQTT, Google OR-Tools VRP multi-stop routing, and optional LLM natural-language summaries.
