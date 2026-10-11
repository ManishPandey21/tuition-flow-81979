# Architecture rules
- Keep public landing styling scoped under `.locus-landing` and reuse semantic tokens so the authenticated application remains unchanged.
- Keep public logos, institute name, and promotional video sourced from `useBrandingSettings` so administrator-managed branding stays authoritative.
- Registration inserts must enforce pending/unverified state for non-admin callers in RLS, because client payloads are not trusted.
- Public institute and question-image links remain public, but storage metadata enumeration requires the relevant asset-management role to prevent unnecessary listing access.
- Authenticated profile-photo inserts bind storage ownership to the caller or an authorized admin, preserving personal and admin upload flows without trusting a supplied owner.
- Serve shared branding through the narrow get_branding_settings RPC; contact fields are returned only to administrators so public branding does not expose full settings.
- School-event reads use a security-definer audience, grade and class check against the signed-in family to avoid recursive relational policies.
- Issue server-generated registration IDs and one-object signed upload permissions for pre-auth photos, and bind the inserted photo path to its registration ID to prevent unrestricted folder uploads.
- Store private photo paths and resolve legacy paths through RLS-checked short-lived signed downloads; photo SELECT authorization follows record relationships.