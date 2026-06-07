# GL Charge Classifier - Deployment Handoff

## Current Status

- Local Git branch: `main`
- Latest commit: `13c5025 Correct generic n8n GL mappings`
- Vercel production URL: `https://glcharge-classifier.vercel.app`
- Vercel project: `glcharge-classifier`
- Supabase schema file: `supabase-schema.sql`
- n8n workflow file: `/Users/syanu/Downloads/GL_Charge_Classifier_N8N_STABLE_import_ready.json`

## What Codex Already Did

- Implemented maker/checker workflow.
- Added checker approval and pending deletion.
- Locked authorised entries.
- Added Register and Monthly Report.
- Added CSV download.
- Normalized GST at 18%.
- Fixed generic `GL-6099` mapping issue at Vercel API level.
- Updated n8n import JSON to read webhook body correctly.
- Deployed latest app to Vercel.

## Manual Step 1: Push To GitHub

Codex cannot complete this without a GitHub repo URL or GitHub login permission.

Create an empty GitHub repository, then run these commands from:

```bash
cd /Users/syanu/Downloads/glcharge-classifier-main
```

Replace `<YOUR_GITHUB_REPO_URL>` with your repo URL.

```bash
git remote add origin <YOUR_GITHUB_REPO_URL>
git push -u origin main
```

Example:

```bash
git remote add origin https://github.com/anuragkumarenator/glcharge-classifier.git
git push -u origin main
```

If Git asks for authentication, sign in using GitHub browser/device flow or a personal access token.

## Manual Step 2: Sync Lovable

Lovable will not automatically receive Codex changes unless it is connected to the GitHub repo.

Recommended route:

1. Open Lovable.
2. Open the GL Charge Classifier project.
3. Use GitHub integration or import from GitHub.
4. Select the repo pushed in Step 1.
5. Pull/sync latest `main` branch.

Important: use GitHub as the source of truth. After this, changes should flow:

```text
GitHub -> Lovable
GitHub -> Vercel
```

## Manual Step 3: Connect GitHub To Vercel

The app is already deployed to Vercel manually from Codex. For automatic future deploys:

1. Open Vercel.
2. Go to project `glcharge-classifier`.
3. Settings -> Git.
4. Connect the GitHub repo.
5. Production branch: `main`.

Expected build settings:

```text
Install Command: npm install
Build Command: npm run build:vercel
Output Directory: dist
```

## Manual Step 4: Apply Supabase Schema

Codex cannot safely apply Supabase schema without Supabase login/token/database access.

Open Supabase:

1. Project -> SQL Editor.
2. Open file:

```text
/Users/syanu/Downloads/glcharge-classifier-main/supabase-schema.sql
```

3. Paste the SQL.
4. Run it.
5. Confirm table `public.gl_charges` exists and has these columns:

```text
id
created_at
maker_email
checker_email
authorised_at
charge_type
amount
description
branch
lc_reference
applicant_name
gl_head_code
gl_head_name
cost_centre
gst_applicable
gst_rate
gst_amount
confidence
reasoning
status
month_year
```

## Manual Step 5: Import Updated n8n Workflow

Open n8n:

1. Deactivate the old `GL Charge Classifier` workflow if it uses the same webhook path.
2. Import:

```text
/Users/syanu/Downloads/GL_Charge_Classifier_N8N_STABLE_import_ready.json
```

3. Save the workflow.
4. Activate it.
5. Confirm the production webhook is exactly:

```text
https://kumaranurag.app.n8n.cloud/webhook/Gl-classifier
```

## Manual Step 6: Vercel Environment Variables

In Vercel -> Project Settings -> Environment Variables, confirm:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
N8N_GL_WEBHOOK_URL
```

The current frontend also contains a Supabase URL/anon fallback for demo reliability, but environment variables are still cleaner.

## Final Test Script

1. Login as Maker.
2. Select branch `Mumbai Main`.
3. Create transaction type `LC Amendment Fee`.
4. Click `Get GL Mapping`.
5. Confirm GL code is `GL-6020`, not `GL-6099`.
6. Click `Submit for Approval`.
7. Login as Checker with same branch.
8. Confirm pending entry appears.
9. Approve it.
10. Login as Maker.
11. Confirm it no longer appears on Maker dashboard.
12. Confirm it appears in Register and Monthly Report.
13. Download Monthly Report CSV.

