# GL Charge Classifier ⚖️💡

> AI-assisted GL (General Ledger) charge classification for trade finance transactions — demo-ready SaaS prototype.


## Product Overview

GL Charge Classifier automates mapping of bank transaction charges to GL head codes using a lightweight rule-based fallback plus webhook-driven AI enrichment pipeline. The frontend is a Vite + React app deployed on Vercel; it uses Supabase for data storage and an n8n webhook for rule-based classification with a Vercel API fallback.

## Problem Solved

Manual classification of trade finance charges is time-consuming and error-prone. This project:
- Reduces manual reviewer effort by suggesting GL codes and reasoning.
- Provides a maker/checker workflow for auditability.
- Offers a safe demo environment with local fallbacks when external services fail.

## Solution Architecture

- Browser app (React + Vite) captures transaction details and sends them to a serverless API.
- Vercel API `/api/gl-classifier` proxies to an n8n webhook that runs a rule-based classifier and returns a mapping.
- Supabase stores `gl_charges` and handles auth/demo profiles.
- Fallback logic in the Vercel API provides robust UX when n8n or AI services are unavailable.

```mermaid
flowchart LR
  A[User Browser] -->|POST /api/gl-classifier| B[Vercel API Route]
  B -->|Webhook POST| C[n8n Webhook]
  C -->|Classify| D[Rule-based Code]
  D --> E[Respond]
  B -->|Fallback| F[Local Rule Mapping]
  A --> G[Supabase] & H[LocalStorage]
  E --> A
  G ---|sync| A
```

## Features

- Interactive maker/checker UI for transaction entry and review.
- Supabase-backed storage with demo fallback to localStorage.
- Vercel API proxy to n8n webhook for classification.
- Rule-based baseline mapping with confidence scores.
- Demo-friendly defaults and documentation for secure deployment.

## Workflow Explanation

1. User fills an entry form in the frontend (amount, description, charge type, branch).
2. Frontend calls `/api/gl-classifier` which calls the n8n webhook.
3. n8n runs the rule-based classifier and returns a GL mapping and reasoning.
4. Vercel API returns the response to the frontend; if webhook fails, the API returns a local fallback mapping.
5. User accepts, edits, or confirms the suggested GL mapping. Entries are saved to Supabase.

## Tech Stack

- Frontend: React, Vite, TypeScript
- Hosting: Vercel (frontend + serverless API)
- Database: Supabase (Postgres + Auth)
- Workflow / Automation: n8n webhook (Backend/GL Charge Classifier - Stable Webhook.json)
- Storage/Local demo: window.localStorage
- CI / Deploy hints: Vercel, GitHub

## Installation

Clone the repo and install frontend dependencies:

```bash
git clone <repo-url>
cd "Final Capstone Project GL Charge Classifier"/Frontend/glcharge-classifier-codex-lc-reference-update
npm install
npm run dev
```

Open http://localhost:5173 (or the port Vite reports).

## Environment Variables

Add these to `.env.local` (Vercel uses `VITE_` prefixed env vars for client injection):

- VITE_SUPABASE_URL=https://your-project.supabase.co
- VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
- N8N_WEBHOOK_URL=https://your-n8n-instance/webhook/gl-classifier-stable (optional if using Vercel-hosted fallback)
- N8N_WEBHOOK_SECRET=<secret> (optional — set and validate via header)

Tip: Keep service-role keys only on server environments — never in frontend envs.

## Screenshots & Demo

- Screenshots folder: `Screenshots/` (open locally)
- GIF Demo (placeholder): `assets/demo.gif` — replace with your recorded demo.

- Project explainer images (visible on GitHub):

  ![Project Explainer Image 1](Project%20Explainer%20Image%201.png)

  ![Project Explainer Image 2](Project%20Explainer%20Image%202.png)

### App Screenshots

![Login Page](Screenshots/GL%20Charge%20Classifier%20Login%20page.png)

![New Entry](Screenshots/GL%20Charge%20Classifier%20New%20Entry.png)

![Dashboard](Screenshots/GL%20Charge%20Classifier%20Dashboard.png)

![Monthly Report](Screenshots/GL%20Charge%20Classifier%20Monthly%20Report.png)

![Register](Screenshots/GL%20Charge%20classifier%20Register.png)

## Architecture Diagram

```mermaid
graph TD
  subgraph Frontend
    A[Browser App]
  end
  subgraph Server
    B[Vercel API]
    C[n8n Webhook]
  end
  subgraph Data
    D[Supabase]
  end
  A --> B --> C
  C --> B --> A
  A --> D
```

## Deployment Links

- Vercel (recommended): https://vercel.com/new — link your GitHub and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Project Settings.
- Demo production (if deployed): https://glcharge-classifier.vercel.app (mentioned in DEPLOYMENT_HANDOFF)

## Future Roadmap 🚀

- Add AI-model-backed classification (replace or augment rule-based n8n logic).
- Add secure server-only endpoints for service-role keys and sensitive operations.
- Improve RLS policies and production auth flows.
- Add unit/integration tests and reproducible deployment pipelines.
- Add audit logs and exporter for accounting systems.

## Creator

- Name: (Your Name)
- Project: Final Capstone — GL Charge Classifier
- Contact: Add your email or portfolio link here

## License

This repository is licensed under the MIT License — see [LICENSE](LICENSE) for details.


---

If you'd like, I can:
- Commit these changes and create an initial commit.
- Add a real demo GIF into `Screenshots/` (I can generate if you provide recording).
- Add CI for secret scanning before commits.

