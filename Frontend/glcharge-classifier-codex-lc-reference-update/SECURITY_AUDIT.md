# GL Charge Classifier - Security Audit Notes

## Summary

This audit checked the application source and the available n8n workflow JSON files for exposed credentials.

## Findings

| Item | Status | Notes |
| --- | --- | --- |
| Gemini API key | Not found in source or generated n8n JSON | The stable n8n workflow does not contain a raw Gemini key. Keep Gemini credentials inside n8n Credentials only. |
| Supabase anon key | Present in `src/lib/supabase.ts` as a fallback | This is intentionally restored for the demo. It is browser-visible by design, but production security must depend on strict RLS. |
| Supabase URL | Present in `src/lib/supabase.ts` as a fallback | The project URL is not a secret. Prefer `VITE_SUPABASE_URL` in Vercel, but exposing the URL is acceptable. |
| Supabase service role key | Not found | Never place service role keys in frontend, GitHub, Lovable, or Vercel public variables. |
| n8n webhook URL | Present in code/config | This is not a secret by itself, but it is publicly callable. Add webhook authentication for production. |
| Vercel OIDC token | Found in local `.env.local` | It is ignored by Git and was not committed, but delete/regenerate local tokens when possible. |

## Immediate Fixes Already Done

- Supabase anon key fallback is intentionally present for demo reliability.
- Kept `.env*` ignored in `.gitignore`.
- Kept n8n workflow JSON free from raw Gemini API keys.

## Required Manual Fixes

### 1. Confirm Vercel Environment Variables

In Vercel:

Project -> Settings -> Environment Variables

Set these values for Production, Preview, and Development as needed. The app also contains a demo fallback for Supabase URL and anon key.

```text
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-current-supabase-anon-key
N8N_GL_WEBHOOK_URL=https://kumaranurag.app.n8n.cloud/webhook/Gl-classifier
```

Redeploy after changing environment variables.

### 2. Rotate Supabase Keys If Needed

The Supabase anon key is designed to be browser-visible, but because it was previously committed in source, you should consider rotating Supabase JWT secrets if this project will be used with real bank data.

In Supabase:

Project Settings -> API -> JWT Settings

Rotate the JWT secret only after planning downtime, because it invalidates existing anon/service keys and tokens. Then update Vercel with the new anon key.

### 3. Tighten Supabase RLS

The current `supabase-schema.sql` policies are demo-friendly and permissive. For production, replace them with real policies tied to authenticated users, branch, and role.

Recommended production direction:

- Use Supabase Auth for real login.
- Store user role and branch in a `staff_profiles` table.
- Allow makers to insert only their own entries.
- Allow checkers to approve/delete only pending entries from their branch.
- Deny delete for authorised entries at the database level.

### 4. Secure n8n Webhook

Current webhook URL is public. For production, protect it.

Recommended approach:

- Add `N8N_WEBHOOK_SECRET` in Vercel.
- Send header from `api/gl-classifier.ts`:

```text
x-glcharge-secret: <secret>
```

- In n8n, add an IF node after Webhook to verify that header.
- Return `401` if the header is missing or wrong.

### 5. Delete Local Token Residue

The local file `.env.local` contains a Vercel OIDC token. It is ignored by Git, but it should not be kept casually.

Manual cleanup:

```bash
rm /Users/syanu/Downloads/glcharge-classifier-main/.env.local
```

If Vercel recreates it during local CLI operations, keep it untracked and never share it.

## Safe Secrets Pattern

| Secret | Location |
| --- | --- |
| Gemini API key | n8n Credentials |
| Supabase anon key | Vercel env variable, browser-visible but protected by RLS |
| Supabase service role key | Server-only only, not needed in this app currently |
| n8n webhook secret | Vercel env + n8n IF/header validation |
| Vercel tokens | Vercel CLI/app only, never committed |
