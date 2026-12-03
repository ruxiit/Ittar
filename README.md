# Ittar

Full-stack project with an **Express.js + Supabase** backend and a **Next.js** frontend.

## Project Structure

```text
Ittar/
├── backend/                # Express.js API server
│   ├── config/
│   │   ├── index.js        # Centralized config (replaces .env)
│   │   └── supabase.js     # Supabase client initialization
│   └── src/
│       ├── routes/
│       │   └── health.routes.js
│       ├── app.js
│       └── server.js
└── frontend/               # Next.js (App Router, TypeScript, Tailwind CSS)
    └── src/
        └── config/
            └── index.ts    # Centralized frontend config
```

## Configuration (No `.env`)

This project stores configuration directly inside `config/` files instead of `.env` files:

- **Backend & Supabase:** Edit [`backend/config/index.js`](backend/config/index.js) and set your `supabase.url`, `supabase.anonKey`, and `supabase.serviceRoleKey`.
- **Frontend:** Edit [`frontend/src/config/index.ts`](frontend/src/config/index.ts) to adjust `apiBaseUrl`.

## Running Locally

### Backend (Express.js)

```bash
cd backend
npm install
npm run dev
```

Runs on `http://localhost:5000` (health check: `GET /api/health`).

### Frontend (Next.js)

```bash
cd frontend
npm install
npm run dev
```

Runs on `http://localhost:3000`.
