## Plan: Send Welcome Email with Password to Student on Approval

### Findings
The approval flow already wires up a welcome email:
- `ApprovalActions.tsx` → invokes `approve-student-registration`
- `approve-student-registration` creates the student + parent auth accounts, generates secure random passwords, then invokes `notify-student-approval` with both sets of credentials.
- `notify-student-approval` sends a student email (with username + password) and a parent email.

So the feature exists, but the email is not being delivered. Root cause is in `notify-student-approval/index.ts`:

1. It still uses the **old Maileroo v1 SMTP endpoint** (`https://smtp.maileroo.com/send`) with `X-API-Key` header and `FormData`. The rest of the project (e.g. `send-email-verification`) has moved to **Maileroo v2** (`https://smtp.maileroo.com/api/v2/emails`, `Authorization: Bearer`, JSON body, structured `from`/`to`).
2. It reads `MAILEROO_FROM_EMAIL` and falls back to `notifications@maileroo.com`, which is not the verified domain. The project standard (per existing config) is `MAILEROO_SENDER_EMAIL` = `admin@locuslearningcentre.com`. Mismatched/unverified sender causes silent delivery failure.
3. Email body is plain/unbranded compared to other transactional emails.

### Changes

**Edit `supabase/functions/notify-student-approval/index.ts`:**
- Replace the `sendMail` helper to use the Maileroo v2 API: `POST https://smtp.maileroo.com/api/v2/emails` with `Authorization: Bearer ${MAILEROO_API_KEY}`, `Content-Type: application/json`, and a JSON payload `{ from: { address, display_name }, to: [{ address, display_name }], subject, html }`.
- Use `MAILEROO_SENDER_EMAIL` (fallback `admin@locuslearningcentre.com`) with display name `Locus Learning Centre`, matching `send-email-verification`.
- Wrap student and parent emails in a branded HTML template (header, credentials box, login URL button, security note to change password on first login, footer). Include a link to the login page.
- Add detailed `console.log` around each send + JSON error capture so future failures appear in edge function logs.
- Keep the request contract (same JSON fields) so `approve-student-registration` does not need changes.

**No changes needed to:**
- `approve-student-registration` (already invokes notify with `studentEmail`, `studentName`, `studentUsername`, `studentPassword`, parent fields).
- `ApprovalActions.tsx` / `EditableApprovalDialog.tsx` (UI flow already triggers approval correctly).
- Database / RLS.

### Verification
After deploy: approve a test pending registration, then check `notify-student-approval` edge function logs for the v2 success response, and confirm both inboxes receive the welcome email with credentials.

### Files
| File | Action |
|---|---|
| `supabase/functions/notify-student-approval/index.ts` | Modify — switch to Maileroo v2, use verified sender, branded HTML |
