# GL Charge Classifier - Presentation Notes

## Slide 1: Problem Statement

Trade finance charge booking needs accurate GL classification, maker-checker control, GST calculation, and audit-ready reporting.

Manual classification creates operational risk:

- Wrong GL head selection.
- Weak maker-checker segregation.
- Missing approval trail.
- Manual GST/reporting effort.

## Slide 2: Proposed Solution

GL Charge Classifier provides:

- Maker entry workflow.
- AI/rule-assisted GL mapping.
- Checker approval/deletion workflow.
- Supabase-backed shared branch register.
- Monthly report with CSV download.
- Vercel-hosted production app.

## Slide 3: Architecture

```mermaid
flowchart LR
  A["Lovable UI / React App"] --> B["Vercel Hosting"]
  B --> C["Vercel API Route"]
  C --> D["n8n Webhook"]
  D --> E["Gemini or n8n Rules"]
  B --> F["Supabase gl_charges"]
  F --> G["Checker Dashboard"]
  F --> H["Register"]
  F --> I["Monthly CSV Report"]
```

## Slide 4: Maker Journey

1. Maker logs in with role and branch.
2. Maker creates a new charge entry.
3. App gets suggested GL mapping.
4. GST is automatically calculated at 18%.
5. Maker submits for approval.
6. Entry appears as pending.

## Slide 5: Checker Journey

1. Checker logs in with role and branch.
2. Dashboard shows pending maker entries for the branch.
3. Checker approves correct entries.
4. Checker deletes discrepant pending entries.
5. Authorised entries are locked.

## Slide 6: Controls

| Control | Implementation |
| --- | --- |
| Maker-checker segregation | Maker cannot authorise entries |
| Branch queue | Checker sees selected branch pending entries |
| Lock after authorisation | Authorised entries cannot be deleted in UI and should be protected by RLS |
| Audit trail | Maker email, checker email, timestamps |
| GST standardisation | App normalizes GST at 18% |
| Reporting | Monthly report and CSV export |

## Slide 7: Fallback Design

If n8n or Gemini fails, the Vercel API returns a rule-based mapping instead of breaking the user flow.

This keeps operations moving but flags the result as fallback so users review before approval.

## Slide 8: Current Limitations

- Role selection is currently flexible at login for demo use.
- Supabase RLS policies are demo-friendly and should be tightened for production.
- n8n webhook should be protected with a shared secret.
- Real bank SSO or Supabase Auth should replace local/demo login.

## Slide 9: Recommended Next Enhancements

- Real authentication with Supabase Auth or bank SSO.
- Role/branch admin panel.
- Maker cannot self-select checker role after account creation.
- Attachment upload for LC/amendment documents.
- OCR extraction from uploaded charge memos.
- Checker comments and rejection reason.
- Full audit log table.
- Dashboard aging buckets for pending approvals.
- GL mapping confidence threshold and escalation.
- Excel-ready monthly reports by branch, maker, GL head, and GST.
- Email/WhatsApp notification to checker when maker submits.

## Slide 10: Demo Script

1. Login as Maker.
2. Create one LC amendment fee entry.
3. Show GL mapping and GST amount.
4. Submit for approval.
5. Login as Checker for the same branch.
6. Approve the pending item.
7. Return to Maker dashboard and show it is no longer visible.
8. Open Register and Monthly Report.
9. Download CSV.

