# GL Charge Classifier - Workflow Overview

## 1. Purpose

GL Charge Classifier is a maker-checker workflow for trade finance charge accounting.

The maker enters a charge, receives a GL head suggestion, and submits it for approval. The checker reviews pending branch entries, approves correct entries, or deletes discrepant pending entries. Authorised entries become locked and remain available in the register and monthly report.

## 2. System Components

| Component | Role |
| --- | --- |
| Lovable frontend | Visual/product editing surface for the UI |
| React + Vite app | Production frontend used by Vercel |
| Vercel | Hosts the app and the `/api/gl-classifier` proxy |
| n8n | Automation webhook for GL classification |
| Gemini | Optional AI model behind n8n |
| Supabase | Stores maker/checker entries in `gl_charges` |
| GitHub | Recommended source of truth for code |

## 3. End-To-End Flow

```mermaid
flowchart TD
  A["Maker signs in"] --> B["Maker creates GL charge entry"]
  B --> C["Frontend calls Vercel API: /api/gl-classifier"]
  C --> D["Vercel API calls n8n webhook"]
  D --> E{"n8n returns valid JSON?"}
  E -- Yes --> F["Use n8n/Gemini mapping"]
  E -- No --> G["Use Vercel rule-based fallback"]
  F --> H["Frontend recalculates GST at 18%"]
  G --> H
  H --> I["Maker reviews mapping"]
  I --> J["Maker clicks Submit for Approval"]
  J --> K["Entry saved to Supabase as pending"]
  K --> L["Checker dashboard loads pending branch entries"]
  L --> M{"Checker decision"}
  M -- Approve --> N["Entry status becomes authorised and locked"]
  M -- Delete discrepancy --> O["Pending entry deleted"]
  N --> P["Visible in Register and Monthly Report"]
  O --> Q["Removed from workflow"]
```

## 4. Maker Modality

Maker can:

- Create a new GL charge entry.
- Get a GL mapping suggestion.
- Submit the entry for approval.
- See only pending entries on the maker dashboard.
- See authorised entries in Register and Monthly Report.

Maker cannot:

- Authorise entries.
- Delete authorised entries.
- Approve entries created by themselves or others.

## 5. Checker Modality

Checker can:

- View pending maker entries for the selected branch.
- Approve pending entries.
- Delete pending discrepant entries.
- Access Register and Monthly Report.

Checker cannot:

- Delete authorised entries.
- Create maker entries from the checker dashboard.

## 6. Entry Status Lifecycle

| Status | Meaning | Dashboard Visibility | Register Visibility | Monthly Report Visibility |
| --- | --- | --- | --- | --- |
| `pending` | Maker submitted; waiting for checker | Maker and Checker | Yes | No |
| `authorised` | Checker approved; locked | No for Maker dashboard | Yes | Yes |
| deleted | Checker deleted pending discrepancy | No | No | No |

## 7. Important Data Fields

| Field | Meaning |
| --- | --- |
| `maker_email` | User who submitted the entry |
| `checker_email` | User who authorised the entry |
| `branch` | Branch queue and reporting filter |
| `status` | `pending` or `authorised` |
| `gl_head_code` | Suggested GL code |
| `gl_head_name` | Suggested GL head name |
| `gst_rate` | Normalized to `18%` when amount is positive |
| `gst_amount` | Calculated as amount x 18% |
| `month_year` | Used in monthly reporting |

## 8. Key Files

| File | Purpose |
| --- | --- |
| `src/main.tsx` | Main production app, maker-checker workflow, report CSV export |
| `api/gl-classifier.ts` | Vercel API proxy to n8n with fallback mapping |
| `src/lib/supabase.ts` | Supabase client setup |
| `supabase-schema.sql` | Supabase table, indexes, RLS demo policies |
| `vercel.json` | Vercel build, output, and SPA rewrite settings |
| `.env.example` | Environment variable template |

