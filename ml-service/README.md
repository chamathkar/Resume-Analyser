# Resume Intelligence ML Service

Python + FastAPI service for resume/job parsing, feature engineering, and XGBoost + SentenceTransformer match-score inference.

## Setup

```bash
uv venv .venv --python 3.11
uv pip install --python .venv/Scripts/python.exe -r requirements.txt
```

## Run the FastAPI Service

```bash
.venv/Scripts/uvicorn.exe app.main:app --host 0.0.0.0 --port 8000
```

Endpoints:
- `GET /health` — Service and model load status
- `POST /parse-resume` — Validate and extract text, sections, and skills from PDF/DOCX uploads
- `POST /extract-job` — Extract job title, required vs. preferred skills, experience, education, and responsibilities
- `POST /predict-match` — Run `resume-match-v1` inference and return score, skill comparison, related skills, and evidence snippets

When `SERVICE_API_KEY` is set, include header `X-Service-API-Key: <key>` on protected endpoints.

## Training & Evaluation

1. Download and inspect datasets:
   ```bash
   .venv/Scripts/python.exe training/inspect_datasets.py
   ```
2. Run feature ablations, job-template generalization checks, and freeze the versioned model:
   ```bash
   .venv/Scripts/python.exe training/train_and_evaluate.py
   ```
3. Run unit & integration tests:
   ```bash
   .venv/Scripts/pytest.exe -v
   ```
