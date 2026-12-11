# إطار · Ittar (UBMA — PUI Module R2 Pédagogie)

Full-stack academic pedagogy platform with a **TypeScript Express.js + Supabase** backend and a **Next.js 16** frontend (App Router, React 19, Tailwind CSS v4, Light Mode, IBM Plex typography, AR/FR/EN).

---

## Project Structure

```text
Ittar/
├── backend/                     # TypeScript Express.js API server
│   ├── config/
│   │   ├── index.ts             # Centralized config (supports optional .env overrides)
│   │   └── supabase.ts          # Supabase client initialization
│   ├── supabase/                # schema.sql, storage.sql, migration_v2..v8, TEAM_HANDOFF.md
│   ├── scripts/seed.ts          # Idempotent Supabase demo seeder
│   ├── src/
│   │   ├── app.ts               # Express app & /api/* route mounting + Swagger (/api-docs)
│   │   ├── server.ts            # HTTP server & background schedulers
│   │   ├── data/                # In-memory/Supabase-backed store & demo dataset
│   │   ├── middleware/          # JWT auth, RBAC guards
│   │   ├── routes/              # Modular API routers (auth, edt, seances, qr, presences, ...)
│   │   ├── services/            # Conflict engine, QR HMAC, PDF exports, email, cache, R13 room status
│   │   └── types/               # Shared domain types
│   ├── tests/                   # Node test runner suites (tsx --test)
│   └── Dockerfile
├── frontend/                    # Next.js 16 (App Router, TypeScript, Tailwind CSS v4)
│   ├── public/brand/            # Official SVG logo assets (ittar-mark.svg, ittar-logo-ar.svg, ...)
│   ├── src/
│   │   ├── app/                 # App Router pages (/portal, /verify/[code], ...)
│   │   ├── components/portal/   # Role panels (M0–M6, W3, 3D Campus Map, QR Scanner, Delegation)
│   │   ├── config/index.ts      # Centralized frontend API base URL config
│   │   ├── i18n/                # AR / FR / EN dictionaries & LanguageProvider
│   │   └── lib/                 # API client, auth helpers, RBAC matrix (rbac.ts)
│   └── Dockerfile
├── scripts/dev.mjs              # Zero-dependency concurrent dev runner (auto port selection)
├── start.bat                    # Windows quick-start launcher
├── docker-compose.yml           # Single-command Docker orchestration
├── BRAND_GUIDELINES.md          # Official visual identity & logo guide
└── package.json                 # Monorepo root scripts
```

---

## Configuration

Configuration lives in `config/` files and can also be overridden via environment variables (or an optional `backend/.env` loaded automatically when `ITTAR_TEST_MODE !== '1'`):

- **Backend & Supabase:** [`backend/config/index.ts`](backend/config/index.ts) — `PORT`, `CORS_ORIGIN`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, etc.
- **Frontend:** [`frontend/src/config/index.ts`](frontend/src/config/index.ts) — `NEXT_PUBLIC_API_BASE_URL` (defaults to `http://localhost:5000/api` and adapts automatically in `scripts/dev.mjs` or LAN hosts).

---

## Running & Testing

### Option A: Local Development (Single Command)

```bash
npm run dev
```

Runs both the TypeScript Express backend (`tsx watch`) and the Next.js frontend concurrently from one terminal. The runner picks the first free port starting from `5000` (backend) and `3000` (frontend) and prints the active URLs:

```text
[dev] Backend  : http://localhost:5000
[dev] Frontend : http://localhost:3000
[dev] Swagger  : http://localhost:5000/api-docs
```

On Windows, you can also launch via [`start.bat`](start.bat).

### Option B: Docker Compose

```bash
docker compose up --build
# or
npm run docker:up
```

- **Frontend:** `http://localhost:3000`
- **Backend API:** `http://localhost:5000` (health check: `GET /api/health`)
- **Stop:** `docker compose down` (or `npm run docker:down`)

### Build, Typecheck & Tests

```bash
# Build both backend and frontend
npm run build

# Typecheck individually
npm --prefix backend run typecheck
npx --prefix frontend tsc --noEmit

# Run backend test suites
npm --prefix backend test

# Seed Supabase demo data
npm --prefix backend run seed
```

---

## Implemented Modules & API Surface

| Area | Capabilities | Backend Routes | Frontend Components |
|---|---|---|---|
| **Auth & Users** | JWT authentication, preset role switcher (demo), profile | `/api/auth` | `RoleSidebar.tsx` |
| **M0 · Wishes** | Teacher pedagogical wishes & preferences | `/api/wishes` | `M0WishesPanel.tsx` |
| **M1 · Timetable & Rooms** | Emploi du temps, conflict engine, room allocation, 3D Campus Map, rattrapages, academic structure & exam schedules | `/api/edt`, `/api/seances`, `/api/rattrapages`, `/api/academic`, `/api/schedules` | `M1TimetablePanel.tsx`, `RoomsAllocationPanel.tsx`, `UbmaCampusRoomMap3D.tsx` |
| **M2 · QR Attendance** | Teacher-initiated attendance sessions (teacher explicitly starts & finalizes session), rotating HMAC QR codes, student QR camera/link scan, manual roster, justifications & absence thresholds | `/api/seances/:id/qr/*`, `/api/presences`, `/api/justificatifs` | `M2AttendancePanel.tsx`, `QrCameraScanner.tsx` |
| **M3 · Resources** | Course materials, versioning, Supabase Storage signed URLs, previews (PDF/video) | `/api/resources` | `M3ResourcesPanel.tsx` |
| **M6 · Dashboards & Governance** | Role KPIs, LMD progression/debts, governance & official PDF/CSV editions | `/api/dashboards`, `/api/governance`, `/api/editions` | `M6DashboardsGovernancePanel.tsx`, `StudentLmdDebtsSection.tsx` |
| **W3 · Exclusions & Audit** | Exclusion proposals (N1) & confirmations (N2), QR/PDF verification, N2/N3 Admin Audit Log | `/api/exclusions`, `/api/verify`, `/api/audit`, `/api/notifications` | `W3ExclusionsAuditPanel.tsx`, `AdminLogPanel.tsx` |
| **R2 · Delegation** | Dynamic permission delegation from N2 Doyen to R2 Adjoint | `/api/delegations` | `DelegationPanel.tsx` |
| **Bonus · CV & Supervision** | Academic CV/publications & thesis/project supervision | `/api/cv`, `/api/supervision` | `BonusModulesPanel.tsx` |
| **PROGRES & Mocks** | Idempotent absence sync queue, read-only PROGRES view & chaos testing | `/api/progres`, `/api/mocks` | `ProgresReadOnlyPanel.tsx` |

---

## RBAC Matrix (7 Roles)

Permissions are centralized in [`frontend/src/lib/rbac.ts`](frontend/src/lib/rbac.ts) and enforced on both UI tabs and backend routes:

| Module | `A1_ETUDIANT` | `A2_ENSEIGNANT` | `A3_ATS` | `R2_ADJOINT` | `N1_CHEF_DEPT` | `N2_DOYEN` | `N3_RECTORAT` |
|---|---|---|---|---|---|---|---|
| **Timetable (`timetable`)** | full | full | read | dynamic* | full | read | none |
| **Rooms (`rooms`)** | none | none | none | dynamic* | full | full | none |
| **Structure (`structure`)** | none | none | none | dynamic* | full | none | none |
| **Wishes (`wishes`)** | none | full | none | dynamic* | full | read | none |
| **Dashboards (`dashboards`)** | read | none | none | dynamic* | full | full | full |
| **Attendance (`attendance`)** | read (own + justif) | full (QR / manual) | none | dynamic* | full (+ validate justif) | read | none |
| **Resources (`resources`)** | full (download) | full (publish) | none | dynamic* | read | read | none |
| **Exclusions (`exclusions`)** | none | none | none | dynamic* | full (propose) | full (confirm) | none |
| **Admin Log (`adminLog`)** | none | none | none | none | none | full | full |
| **Delegation (`delegation`)** | none | none | none | none | none | full | none |

> \* **`R2_ADJOINT`** starts with zero permissions and unlocks modules/actions dynamically based on active delegations granted by **`N2_DOYEN`** via `/api/delegations`.

---

## P-08 · Idempotent PROGRES Absence Sync

An absence becomes **final** when a justification is refused (or when an exclusion is confirmed), and is pushed once to PROGRES:

- `Idempotency-Key` is tied to the case identity (`absence-<presence_id>`, `exclusion-<decision_id>`), not the retry attempt — retries are acknowledged as duplicates and never duplicated.
- If PROGRES is offline (`503` / timeout), the case is queued and replayed later with the same key (automatically on PROGRES recovery via `POST /api/mocks/chaos`, or manually via `POST /api/progres/sync/retry`).
- The mock registry exposes `GET /api/mocks/progres/absences` and `DELETE /api/mocks/progres/absences`.

Quick check:

```bash
# Same key twice -> second call is acknowledged as duplicate
curl -s -X POST localhost:5000/api/mocks/progres/absences \
  -H 'Content-Type: application/json' -H 'Idempotency-Key: demo-case-1' \
  -d '{"case_id":"demo-case-1"}'

# Only one message stored
curl -s localhost:5000/api/mocks/progres/absences -H "Authorization: Bearer <token N1>"
```
