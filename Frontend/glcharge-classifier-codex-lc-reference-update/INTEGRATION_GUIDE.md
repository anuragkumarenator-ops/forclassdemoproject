# GL Charge Classifier Integration Guide

## Current Production Stack

- Frontend: React + Vite, Lovable-compatible project folder retained in `.lovable/`.
- Automation: Vercel API route `/api/gl-classifier` calls the n8n webhook.
- Database: Supabase table `gl_charges`.
- Deployment: Vercel project `glcharge-classifier`.
- Source control: ready for GitHub; initialize and push from this folder.

## Supabase Setup

1. Open Supabase SQL Editor.
2. Run `supabase-schema.sql`.
3. In Vercel Project Settings, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

The app keeps a local copy and syncs to Supabase in the background. If Supabase fails, the UI remains usable.

## n8n Setup

1. Import the fixed workflow file:
   `/Users/syanu/Downloads/GL_Charge_Classifier_N8N_STABLE_import_ready.json`
2. Activate the workflow.
3. Confirm webhook path is exactly:
   `Gl-classifier`
4. In Vercel Project Settings, add:
   - `N8N_GL_WEBHOOK_URL=https://kumaranurag.app.n8n.cloud/webhook/Gl-classifier`

The Vercel API route returns a local fallback mapping if n8n returns empty JSON or fails.

## Lovable Frontend

The `.lovable/project.json` file is retained, so the project can still be opened/imported by Lovable. Because free-tier credits are limited, Vercel/GitHub should be the source of truth, and Lovable can be used only for visual edits.

## GitHub Setup

Run these from `/Users/syanu/Downloads/glcharge-classifier-main`:

```bash
git init
git add .
git commit -m "Stabilize GL Charge Classifier integrations"
git branch -M main
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

Then connect the GitHub repo to Vercel so every push redeploys automatically.

## Vercel Setup

Already configured:

- `vercel.json`
- `buildCommand`: `npm run build:vercel`
- `outputDirectory`: `dist`
- SPA rewrite to `index.html`
- `Cache-Control: no-store`

Deploy manually:

```bash
npx vercel --prod
```

## Roles And Workflow

- Maker creates entries and submits for approval.
- Checker sees pending branch entries in a dedicated dashboard.
- Checker can approve or delete pending discrepant entries.
- Authorised entries are locked from deletion.
- Register and Monthly Report are available to both roles.
- Maker dashboard shows pending entries only; authorised entries move to Register and Monthly Report.

## Presentation And Security Files

- `WORKFLOW_OVERVIEW.md`: end-to-end workflow, modalities, and status lifecycle.
- `PRESENTATION_NOTES.md`: slide-friendly notes and demo script.
- `SECURITY_AUDIT.md`: exposed-key audit and hardening guidance.
