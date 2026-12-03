# Resume Intelligence Express Backend

Node.js + Express application backend handling authentication, user-isolated data access, private resume storage, Python ML service orchestration, and grounded LLM recommendations.

## Setup

```bash
cp .env.example .env
npm install
npm run dev
```

## API Endpoints

- `GET /health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `POST /api/resumes`, `GET /api/resumes`, `GET /api/resumes/:id`, `PUT /api/resumes/:id`, `DELETE /api/resumes/:id`
- `POST /api/jobs`, `GET /api/jobs`, `GET /api/jobs/:id`, `DELETE /api/jobs/:id`
- `POST /api/analyses`, `GET /api/analyses`, `GET /api/analyses/:id`, `DELETE /api/analyses/:id`

## Tests

```bash
npm test
```
