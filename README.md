# Resume Intelligence & Job Matching Platform

Full-stack web application combining a React + Tailwind CSS frontend, a Node.js + Express orchestration backend (MongoDB Atlas + LLM recommendations), and a Python + FastAPI ML service (PDF/DOCX parsing + SentenceTransformer + XGBoost match scoring).

## Repository Structure

- `frontend/` — React + Vite + Tailwind CSS UI
- `backend/` — Node.js + Express REST API, auth, MongoDB Atlas models, LLM recommendations
- `ml-service/` — Python + FastAPI parsing, feature engineering, training/ablation scripts, and frozen `resume-match-v1` artifact
- `docs/` — Model card and architecture documentation

## Running Locally (3 Terminals)

1. **ML Service (`ml-service/`):**
   ```bash
   cd ml-service
   .venv/Scripts/uvicorn.exe app.main:app --host 0.0.0.0 --port 8000
   ```
2. **Express Backend (`backend/`):**
   ```bash
   cd backend
   cp .env.example .env
   npm run dev
   ```
3. **React Frontend (`frontend/`):**
   ```bash
   cd frontend
   npm run dev
   ```

See [docs/model-card.md](docs/model-card.md) for validation, `GroupKFold` unseen-job evaluation, and known limitations.
