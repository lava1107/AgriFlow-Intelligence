# AgriFlow Intelligence Architecture

## System Layers

1. **Presentation Layer (`frontend/`):** React 18 SPA with Tailwind CSS (`#FFFDF8` warm white, `#2E7D4F` primary green, `#174D35` deep green, `#F29A38` warm orange), Poppins/Inter typography, Recharts analytics, and Axios API client.
2. **API & Validation Layer (`backend/app/routers/` & `schemas/`):** Modular FastAPI routers with Pydantic v2 validation, JWT bearer auth helpers, CORS, and consistent error responses.
3. **Intelligence & Optimization Layer (`backend/app/intelligence/`):**
   - `harvest_engine.py`: Supply-demand gap analysis + Scikit-learn Ridge baseline trend.
   - `quality_engine.py`: Transparent rule-based spoilage risk scoring + optional Scikit-learn RandomForest layer.
   - `matching_engine.py`: Multi-criteria buyer ranking maximizing feasible net return and spoilage urgency alignment.
   - `logistics_engine.py`: NetworkX Dijkstra shortest-path routing and disruption reassignment.
   - `storage_engine.py`: Capacity, crop compatibility, thermal suitability, and distance scoring.
   - `decision_engine.py`: Central deterministic coordinator synthesizing all 5 modules into explainable recommendations.
4. **Persistence Layer (`backend/app/models/` & `database/`):** 17 normalized SQLAlchemy tables supporting PostgreSQL with automatic SQLite fallback.
