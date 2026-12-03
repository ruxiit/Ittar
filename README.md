# إطار · Ittar (UBMA — PUI Module R2 Pédagogie)

Full-stack platform with a **TypeScript Express.js + Supabase** backend and a **Next.js** frontend (Light Mode, IBM Plex typography, AR/FR/EN).

## Project Structure

```text
Ittar/
├── backend/                # TypeScript Express.js API server
│   ├── config/
│   │   ├── index.ts        # Centralized config (replaces .env)
│   │   └── supabase.ts     # Supabase client initialization
│   ├── supabase/           # schema.sql, storage.sql, TEAM_HANDOFF.md
│   ├── scripts/seed.ts     # Idempotent Supabase demo seeder
│   ├── src/                # Domain types, middleware, data store, routes
│   └── Dockerfile
├── frontend/               # Next.js (App Router, TypeScript, Tailwind CSS)
│   ├── public/brand/       # Official SVG logo assets (ittar-mark.svg, etc.)
│   ├── src/config/index.ts # Centralized frontend config
│   └── Dockerfile
├── scripts/dev.mjs         # Zero-dependency concurrent dev runner
├── docker-compose.yml      # Single-command Docker orchestration
├── BRAND_GUIDELINES.md     # Official visual identity & logo guide
└── package.json            # Monorepo root scripts
```

## Configuration (No `.env`)

This project stores configuration directly inside `config/` files instead of `.env` files:

- **Backend & Supabase:** Edit [`backend/config/index.ts`](backend/config/index.ts) and set your `supabase.url`, `supabase.anonKey`, and `supabase.serviceRoleKey`.
- **Frontend:** Edit [`frontend/src/config/index.ts`](frontend/src/config/index.ts) to adjust `apiBaseUrl`.

## One-Command Execution

### Option A: Docker Compose (Recommended for Production / Demo)

```bash
docker compose up --build
```
Or via npm:
```bash
npm run docker:up
```
- **Frontend:** `http://localhost:3000`
- **Backend API:** `http://localhost:5000` (health check: `GET /api/health`)
- Stop containers with: `docker compose down` (or `npm run docker:down`)

### Option B: Local Development (Single Command)

```bash
npm run dev
```
Runs both the TypeScript Express backend (`tsx watch`) and the Next.js frontend concurrently from one terminal.

### Build Both Services

```bash
npm run build
```
