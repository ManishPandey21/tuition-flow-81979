# Corrected-homework release
- [x] Apply main's 0047 unchanged and pass all eight uploaded confirmation checks; full local access-rule suite and preview build pass.
- [x] Check student assignments and parent homework with the requester's account; both pages load. Sandbox role-switch refresh warning observed, so session renewal remains unchecked.
- [x] Publishing requested for the corrected-homework release at locuslearningcentre.com; deployment completion not yet confirmed.
- [x] Teacher trial using teacher@example.com: saved a draft, published to one selected student, recorded paper work, saved 7/10 with a corrected image; student saw feedback and downloaded matching bytes. Temporary homework and file removed, deletion verified.
- [x] Linked parent check with Anita Nale (anita.nale@gmail.com) for student Superna Anita: teacher saved a draft, published to the selected student, recorded paper work 7/10 with a corrected image; the parent saw the marks, feedback, and downloaded the exact corrected copy bytes. Temporary homework deleted (204) with its assignment, submission and correction rows gone. One corrected test image stays in assignment-files storage because deleting homework does not remove its files.

# Dependency security updates
- [x] Update reachable vulnerable dependencies; production build and type checks passed, 26 function tests passed, routing/registration and PDF/Excel smoke checks passed; updated function dependencies deployed.
- [ ] vite-plugin-pwa retains three moderate advisories: workbox-build requires glob 11, whose minimatch 10 range excludes the fixed versions. Latest upstream releases still block these updates; no overrides or unused dependencies added.

# Selected security findings
- [x] December 27: verified and deployed targeted protections; isolated access tests, function tests, simulated registration, and deployed denial checks passed. Security tab: 22 fixed, 8 remaining.
- [ ] Restrict administrator email recipients, repeated rejection notices, and initial verification requests beyond registration ownership; awaiting approval because these change existing email workflows.
- [ ] Block inactive students' historical assignment downloads; awaiting confirmation about historical access.
- [x] Fixed and marked 38 selected findings; deployed changed senders and payment verification, with security tests passing.
- [ ] Verify Maileroo delivery updates; unsigned updates are refused in code, awaiting MAILEROO_WEBHOOK_SECRET and deployment.
- [x] Protect individual answer marks and overall test results with independent server calculations; rollback regression tests and simulated browser submission passed, existing closed grades unchanged.
- [x] Restrict assignment downloads to matching students/families and release times, preserving staff access; rollback access tests passed.
- [x] Enable leaked-password checking through the hosted authentication setting.

# Assignment release timing
- [x] Preserve selected recipients during assignment edits; verified Aanya is preselected, an unchanged real save preserves her link without recipient writes, empty selections cannot save, and failed loads block saving until retry succeeds.
- [x] Fix student assignment listing and first-submission controls; verified Aanya sees Math Oct-15, can enter text and attach files, and successfully submitted and downloaded a file on a temporary test assignment; real homework unchanged.
- [x] Save Math Oct-15 Assignment release at October 12, 2026, 00:05 IST; server-enforced timestamp and IST display verified, build passed.
- [x] Set Math Oct-15 Assignment deadline to October 15, 2026 at 23:59 IST; confirmed saved timestamp and preserved selected-student mode.
- [x] Assign Math Oct-15 Assignment to Aanya only; verified one recipient, class enrollment, matching student access rule and elapsed release time; deadline remains October 15 at 23:59 IST.

# Mathematics curriculum
- [x] Update CBSE and ICSE (ISC for Grades 11–12) Mathematics for Grades 6–12 from the supplied comparison; preserved six existing subject IDs and saved 72 domains across 14 board/grade subjects, excluding the two not-applicable CBSE units.
- [x] Replace the topics placeholder with a searchable board/grade curriculum view; verified all 72 domains load and ISC Grade 12 filtering and chapter search work.

# Fee structure editing
- [x] Generate duplicate-safe monthly pending charges on the first of each month; begins November 1, 2026 at 5:30 a.m. India time. Verified generation, duplicate prevention, inactive exclusion and settlement in rolled-back tests; fee editing and simulated settlement passed in the portal without real charges or payments.
- [x] Allow student-specific assigned amounts without changing the shared fee template; verified saved monthly defaults, validation and create/edit payloads without issuing real charges; bulk skips existing assignments.
- [x] Add fee template details and item editing from the Structures tab; verified prefilled form, validation, unchanged save, and reopening.

# Public publishing and Google Search Console
- [x] Publish the current landing page publicly with Google's ownership tag; confirmed on the public domain.
- [x] Verify the canonical domain in Google Search Console and submit its existing sitemap; Google confirmed site ownership and accepted submission.

# Attached student and parent accounts
- [ ] Resolve two existing-account matches (Pratulya and Aisha) before importing those families; 29 students and 34 parents created, existing accounts preserved. Blocked on administrator duplicate resolution.
- [x] Deliver 63 unique initial email-login passwords privately in an Excel file; student and linked-parent sign-in verified.
- [ ] Shared-number OTP and administrator activation implemented; provider is unconfigured, so live SMS verification remains blocked on Twilio setup.

# Brand identity and landing page
- [x] Redesign the public page using the approved identity and existing portal links.
- [x] Save brand positioning, voice, logo direction, copy, and pricing/demo guidance.
- [x] Verify the page and its primary links at desktop and mobile widths.

# Landing-page improvements
- [x] Clarify parent-focused copy, navigation, benefits, and registration steps without inventing centre facts.
- [x] Optimize the classroom image and verify layout and links at desktop and mobile widths.

# Phone sign-in and student contact identities
- [x] Add dedicated SMS and email credential settings with encrypted saving and connection checks; deployed and build passed. Non-admin access is blocked; administrator saving and provider checks remain unverified.
- [x] Add administrator-only SMS configuration in Admin Settings; activation remains deferred. Preview verified fields and denial for a non-admin account; an administrator session is required to verify saving.
- [ ] Add and activate OTP sign-in after the deferred SMS setup; shared-number account selection and session exchange remain unfinished.
- [ ] Finish wiring generated identifiers to account sign-in and welcome-email workflows; database generation is in place.
- [ ] Verify profile contact updates end-to-end with authorized student and parent sessions; validation and parent update permission are in place.
# Administrator registration workspace
- [x] Add administrator active/inactive enrollment controls; verified both directions and restored the original status.
- [x] Show all enrolled students, including inactive students, for each class; verified roster and search.
- [x] Show live pending approvals and student directory directly on the admin dashboard.
- [x] Add enrolled student and linked parent detail editing, preserving sign-in email IDs.
- [x] Validate administrator access and check review/edit flows with the selected admin account; verified pending review dialog and unchanged student/parent saves. Final approval was not submitted to avoid approving a real pending registration during testing.
