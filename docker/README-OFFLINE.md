# EqualDoc Offline Fallback Stack (Bandung Final Stage Backup)

Runs the full EqualDoc stack (`apps/web` Next.js + Node.js Temml on `:3000` and `apps/worker` FastAPI + OpenXML + PyMuPDF on `:8000`) **100% locally without internet or Supabase**.

## Start Offline Stack

```bash
cd equadoc
docker compose up --build -d
```

Open `http://localhost:3000`:
- Click **See a sample lesson** (`/courses/calc-2/read/bab-4-integral`) or sign in at `/login` with any **1-Click Demo Role** (`TA`, `Volunteer`, `Reader`, `Lecturer`).
- Click **Load Full Demo** on `/courses` or upload `.pptx` / `.pdf` files — data persists across reloads inside the `equadoc_web_data` Docker volume (`/app/.data/equadoc-db.json`), and SHA-256 worker inspections cache in `equadoc_worker_cache`.

## Pre-flight Check & Stop

```bash
curl http://localhost:3000/api/health
curl http://localhost:8000/health
docker compose down
```
