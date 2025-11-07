# Repository Audit: EduManage Tuition Platform

## Overview
- The application is a multi-tenant tuition management system built with React, Vite, TypeScript, TanStack Query, Supabase, and shadcn-ui components. Routing covers dedicated dashboards and workflows for students, teachers, parents, and administrators, with shared messaging and announcements pages to unify the experience.【F:src/App.tsx†L1-L97】
- The landing page onboards users by highlighting role-specific capabilities and linking them directly to the authentication flow for their persona.【F:src/pages/Landing.tsx†L6-L118】

## Key Functional Areas
### Multi-role dashboards and navigation
- Each dashboard view performs Supabase-authenticated queries for domain data (profile, fees, attendance, upcoming tests, etc.) and uses TanStack Query for caching and loading states.【F:src/pages/dashboard/StudentDashboard.tsx†L1-L142】
- A reusable dashboard layout wraps every portal, wiring navigation, role-aware menus, online/offline detection, and sign-out handling through Supabase auth events.【F:src/components/dashboard/DashboardLayout.tsx†L1-L200】

### Reporting and analytics suite
- Administrators can access a reports hub with financial, academic, administrative, custom, and scheduled report tabs, backed by Supabase queries for saved configurations and metrics.【F:src/pages/admin/Reports.tsx†L1-L170】

### Supabase integration layer
- A central Supabase client initializes using Vite environment variables and persists browser sessions via `localStorage`, allowing both the React app and the Supabase Edge functions in `supabase/functions` to target the same backend schema.【F:src/integrations/supabase/client.ts†L1-L17】

## Build & Quality Check Results
- `npm run lint` fails because the local install reports an invalid `@eslint/js` package, so eslint cannot load the shared configuration. This prevents static analysis from running in CI/CD.【13f2ed†L1-L16】【87a51b†L1-L6】
- `npm run build` currently errors with `vite: not found`, indicating the Vite CLI is missing or corrupted in the installed dependencies, so production builds cannot be generated.【367fe9†L1-L7】【809b74†L1-L6】

### Suggested corrective actions
1. Reinstall the affected developer tooling packages (`@eslint/js`, `vite`) and commit the updated lockfile after verifying the commands succeed locally. If the issue persists, pin exact versions or clear the npm cache before reinstalling to avoid corrupted tarballs.
2. Add the lint and build scripts to automated CI to catch dependency regressions earlier.

## Security & Configuration Observations
- The committed `.env` file contains live Supabase project identifiers and a publishable API key. Even though the key is an "anon" token, publishing it in Git poses abuse risk (e.g., exposing database RPCs).【F:.env†L1-L4】
- The Supabase client initializes immediately with `localStorage`; running tests or server-side rendering without a browser environment will throw `ReferenceError: localStorage is not defined` unless consumers shim the API first.【F:src/integrations/supabase/client.ts†L5-L17】

### Suggested corrective actions
1. Replace `.env` with an `env.example` template containing placeholder values, and rotate the exposed Supabase keys in the dashboard. Document the required variables in the README.
2. Lazily create the Supabase client (e.g., behind a `typeof window !== "undefined"` guard) or accept a storage adapter via configuration so non-browser contexts can instantiate without errors.

## Recent Issues & Fixes
- **Student data inaccessible across admin/teacher/parent experiences:** Supabase row-level security policies rely on the `user_roles` table, but legacy accounts created before role provisioning lacked rows, causing every `students` query to return permission errors. A new `ensureUserRole` helper now runs during authentication flows to backfill each user's role and is consumed across the administrator, teacher, and parent dashboards and feature pages before any data fetches. This restores the ability to load rosters, fee records, attendance, and performance analytics for privileged roles without weakening the underlying RLS rules.【F:src/lib/auth/ensureUserRole.ts†L1-L68】【F:src/pages/dashboard/AdminDashboard.tsx†L1-L49】【F:src/pages/dashboard/TeacherDashboard.tsx†L1-L49】【F:src/pages/dashboard/ParentDashboard.tsx†L1-L58】
- **Supabase roles failing for legacy metadata casing:** Several production accounts still store role metadata as capitalized strings (e.g., `"Admin"`), which violates the lowercase `app_role` enum and caused the role backfill to silently fail. The helper now normalizes metadata casing, re-syncs the corrected role back to Supabase auth, and still inserts missing `user_roles` entries so protected student queries succeed.【F:src/lib/auth/ensureUserRole.ts†L1-L68】
- **Parent Razorpay checkout blocked by missing contact fields:** The parent fee management screen previously fetched only a child's name and grade, so the Razorpay launcher could not locate the required email/phone fields and refused to open. The child lookup now selects those contact fields, the UI warns when no student is selected, and the payment flow proceeds with valid Razorpay prefill data.【F:src/pages/parent/FeeManagement.tsx†L1-L210】
- **Parent fee reminders and receipts unavailable:** Parents were not alerted about due or overdue fees and could not capture proof of payment directly from the portal. The parent fee management view now triggers role-scoped Supabase Edge notifications for due and overdue balances, exposes CSV/PDF history exports, and generates Razorpay receipt PDFs on demand, while payment verifications dispatch confirmation emails through Resend.【F:src/pages/parent/FeeManagement.tsx†L32-L538】【F:supabase/functions/send-fee-notifications/index.ts†L1-L164】【F:supabase/functions/verify-razorpay-payment/index.ts†L1-L191】
- **Parent dashboards blocked by recursive RLS policies:** Parents attempting to load fee or student data hit `infinite recursion detected in policy for relation "students"` because the parent select policy re-queried `students`, which itself depended on parent visibility. A new migration backfills missing `user_id` links for legacy parent rows and recreates the parent policies to scope access exclusively by `user_id`, eliminating the recursion while keeping admins in control of the table.【F:supabase/migrations/20251105090000_fix_parent_student_rls.sql†L1-L36】
- **Student data inaccessible across admin/teacher/parent experiences:** Supabase row-level security policies rely on the `user_roles` table, but legacy accounts created before role provisioning lacked rows, causing every `students` query to return permission errors. A new `ensureUserRole` helper now runs during authentication flows to backfill each user's role and is consumed across the administrator, teacher, and parent dashboards and feature pages before any data fetches. This restores the ability to load rosters, fee records, attendance, and performance analytics for privileged roles without weakening the underlying RLS rules.【F:src/lib/auth/ensureUserRole.ts†L1-L48】【F:src/pages/dashboard/AdminDashboard.tsx†L1-L49】【F:src/pages/dashboard/TeacherDashboard.tsx†L1-L49】【F:src/pages/dashboard/ParentDashboard.tsx†L1-L58】
## Recent Issue Investigation
- Student rosters were failing to render for administrators, teachers, and parents because Supabase row-level security on `public.students` only granted `SELECT` access to admins and the student record owner. Parent joins returned `permission denied` errors, and the teacher policy no longer referenced the helper that scopes access to a teacher's assigned classes.【F:supabase/migrations/20251130090000_fix_student_visibility_policies.sql†L1-L19】
- Added a scoped helper for parent lookups and recreated the teacher-facing policy so admins retain override access while teachers and parents can read only the students linked to them. This unblocks the dashboard queries that hydrate each portal's student lists without broadening exposure of the table.【F:supabase/migrations/20251130090000_fix_student_visibility_policies.sql†L1-L28】

## Improvement Opportunities
- Expand automated test coverage (unit and integration) around high-value flows such as fee management, attendance processing, and report generation to protect business logic that currently executes entirely on the client.【F:src/pages/dashboard/StudentDashboard.tsx†L84-L142】【F:src/pages/admin/Reports.tsx†L33-L170】
- Break down very large components (e.g., dashboards, class management) into smaller hooks and UI fragments to simplify maintenance and improve render performance under TanStack Query updates.【F:src/pages/dashboard/StudentDashboard.tsx†L1-L160】
- Enrich the README with architectural notes, environment setup, and troubleshooting steps so new contributors understand how Supabase functions, Vite, and the React app interact beyond the Lovable boilerplate instructions.【F:README.md†L1-L60】
