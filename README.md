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
Runs both the TypeScript Express backend (`tsx watch`) and the Next.js frontend concurrently from one terminal. The runner picks the first free port starting from `5000` (backend) and `3000` (frontend) — so a second instance, or a tool already holding those ports, does not break startup. The URLs it actually used are printed at the top of the output, e.g.:

```text
[dev] Backend  : http://localhost:5001
[dev] Frontend : http://localhost:3000
[dev] Swagger  : http://localhost:5001/api-docs
```

### Build Both Services

```bash
npm run build
```

## RBAC (CDC v6)

Permissions live in one place: [`frontend/src/lib/rbac.ts`](frontend/src/lib/rbac.ts) (matrix + per-role action flags). The sidebar, the panels and the API guards all read from it.

| Module | A1 Étudiant | A2 Enseignant | A3 ATS | N1 Département | N2 Faculté | N3 Rectorat |
|---|---|---|---|---|---|---|
| Emploi du temps | ✓ | ✓ | lecture | ✓ (saisit/publie) | ✓ (déverrouille) | lecture |
| Présences / absences | ses propres absences + justificatifs | ✓ appel QR / manuel | ✗ | ✓ + validation justificatifs | lecture | lecture |
| Ressources pédagogiques | téléchargement | ✓ publication | lecture | lecture | lecture | lecture |
| Exclusions / audit | ✗ | ✗ | ✗ | propose | confirme | lecture |

- **A1** — pas de saisie de présence : l'absence vient de l'enseignant, l'étudiant ne fait que déposer un justificatif.
- **A2** — seul rôle autorisé à publier des ressources et à ajouter des versions (`POST /api/resources`, `POST /api/resources/:id/versions`).
- **A3** — accès en lecture à l'EDT et aux ressources ; aucun accès aux présences, justificatifs, exclusions ni audit.
- **N1 / N2 / N3** — gouvernance : N1 propose les exclusions, N2 les confirme, N3 consulte ; tous lisent les ressources en lecture seule.

> Les modules « fiche de vœux », « CV/publications » et « encadrement mémoires/thèses » de la matrice ne sont pas encore implémentés dans l'application ; le rôle N4 n'existe pas dans le modèle de données (6 rôles).

## P-08 · Synchronisation PROGRES des absences finales

Une absence devient **finale** quand le justificatif est refusé (ou quand une exclusion est confirmée). Elle est alors poussée une seule fois vers PROGRES :

- `Idempotency-Key` = identité du cas (`absence-<presence_id>`, `exclusion-<decision_id>`), **pas** de la tentative → un réessai est acquitté comme doublon, jamais recréé.
- Si PROGRES est hors ligne (503 / timeout), le cas est **mis en file** et rejoué plus tard avec la même clé.
  Rejeu automatique au retour de PROGRES (`POST /api/mocks/chaos`), ou manuel via `POST /api/progres/sync/retry`.
- L'environnement simulé conserve une trace par cas : `GET /api/mocks/progres/absences` (compteur + messages), vidable par `DELETE /api/mocks/progres/absences`.
- État de la file dans l'UI : onglet « Exclusions & Audit » (N1/N2/N3) → carte « Synchronisation PROGRES » avec compteur et bouton « Réessayer ».

Vérification rapide :

```bash
# même clé deux fois → le second appel est un doublon
curl -s -X POST localhost:5001/api/mocks/progres/absences \
  -H 'Content-Type: application/json' -H 'Idempotency-Key: demo-case-1' \
  -d '{"case_id":"demo-case-1"}'

# un seul message stocké
curl -s localhost:5001/api/mocks/progres/absences -H "Authorization: Bearer <token N1>"
```

