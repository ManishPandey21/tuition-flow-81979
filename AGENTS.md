# Architecture rules
- Keep public landing styling scoped under `.locus-landing` and reuse semantic tokens so the authenticated application remains unchanged.
- Keep public logos, institute name, and promotional video sourced from `useBrandingSettings` so administrator-managed branding stays authoritative.
- Registration inserts must enforce pending/unverified state for non-admin callers in RLS, because client payloads are not trusted.
- Public institute and question-image links remain public, but storage metadata enumeration requires the relevant asset-management role to prevent unnecessary listing access.
- Authenticated profile-photo inserts bind storage ownership to the caller or an authorized admin, preserving personal and admin upload flows without trusting a supplied owner.