# TRIKE V2 administrator portal upgrade

CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026

## Implementation and fixed gaps

Continues `feature/passenger-verification` at `38bb750`. Existing registration
policy, activation middleware, reviewer authorization, storage and fare calculation
remain the security boundaries. Nothing has been committed, pushed or deployed.

- The seven-section administration portal uses actual protected APIs. Overview
  separates account/category counts, unique currently verified passengers and
  historical application counts. The category chart uses database counts. Saved
  estimate totals are explicitly not revenue or payments.
- Registered Users has server-side search, role/category/status filters, pagination
  and account details/history. Last login comes only from successful `USER_LOGIN`
  records; it never means currently online. Existing users are not backfilled.
- Verification shows applicant name/email, category, recorded document type,
  submission instant, status and history. It supports filters, search, pagination,
  manual review checklist, authenticated image preview/zoom/fullscreen, decisions,
  feedback, linked resubmission and revocation through the existing mechanisms.
- Previously special-category registration only created an account/category; the
  applicant had to create/upload/submit a separate application afterward. Now one
  transaction stores the account, immutable activation requirement, declaration
  audit, application, validated image/BLOB, audit events and queue submission.
  Storage/audit failures roll back registration. Regular registration needs no image.
  All categories must accept the Declaration and Agreement.
- The selected category requires one appropriate document type. Student enrollment
  validity is required. Hosted staging still verifies the exact operator-approved
  input hash and normalizes JPEG/PNG images under existing size/quota/retention limits.
- Rejection and revocation require 10-500 characters on the server as well as the UI.

### Timestamp defect

The activity response previously forwarded `created_at` directly from the driver.
The frontend intentionally accepts only timestamps with an explicit offset, so a
SQL-style value such as `2026-12-13 23:30:00` produced `Time unavailable`. Changing
the browser to guess a timezone would hide the contract defect.

Affected TIMESTAMP reads now select `UNIX_TIMESTAMP(created_at)` and serialize the
recorded epoch as UTC ISO 8601. Existing eligibility DATETIME values retain their
explicit UTC contract. The UI displays these instants in `Asia/Manila`; date-filter
boundaries are PHT calendar days. Missing timestamps remain missing. No timestamps
are invented or rewritten. The regression demonstrates the original failure and
the endpoint returning `2026-12-13T23:30:00.000Z` (December 14, 7:30 AM PHT).

This contract failure was reproduced locally. The exact live TiDB row/driver output
was not retrieved; hosted confirmation remains an operator acceptance step.

### API contracts

New administrator-only GET endpoints:

| Endpoint | Data |
| --- | --- |
| `/api/admin/summary` | Account/category counts, application counts, estimates, recent events |
| `/api/admin/accounts` | Paginated, filtered account directory |
| `/api/admin/accounts/:id` | Account and latest 100 application summaries |
| `/api/admin/activities` | Paginated existing account and eligibility events |

Existing registration, eligibility queue/detail/upload and account/fare/route read
contracts gained consent/evidence, document-type metadata or canonical timestamps.
Ordinary registration accepts valid names/emails under the existing normal policy.
Clients must now send `declaration_accepted: true`; special signup also sends one
`evidence` object (document_type, filename, mime_type, base64 data, synthetic true,
and student enrollment_ends_at). Only registration JSON has an 800 KiB ceiling;
other JSON endpoints retain 100 KiB. Existing image limits still apply after decoding.

All database work uses `execute()` or existing verified transaction connections.
No `pool.query()` support was added. Existing grants, TLS/target verification,
TiDB-safe literal pagination, revision checks, private preview authorization/audit
and no-store responses are preserved. Ordinary lists/logs do not contain document
payloads, storage keys or hashes. Eligibility event rows are merged into activity
without creating duplicate database events or fabricated logout records.

## Exact changed files

Created:

```text
docs/admin-portal-upgrade.md
public/css/admin.css
public/js/admin-portal.js
src/services/adminPortal.js
src/services/registrationEvidence.js
src/utils/timestamps.js
tests/adminPortal.test.js
tests/browser/admin-portal-server.js
tests/helpers/portalHarness.js
```

Modified:

```text
public/admin.html
public/dashboard.html
public/js/admin-eligibility.js
public/js/admin.js
public/js/api.js
public/js/eligibility-ui.js
public/js/eligibility.js
public/js/register.js
public/register.html
src/app.js
src/config/eligibility.js
src/controllers/adminController.js
src/controllers/authController.js
src/controllers/fareController.js
src/controllers/routeController.js
src/controllers/userController.js
src/routes/adminRoutes.js
src/routes/eligibilityRoutes.js
src/services/eligibilityPolicy.js
src/services/eligibilityQueries.js
src/services/eligibilityService.js
src/services/passengerRegistration.js
tests/eligibilityApi.test.js
tests/eligibilityRegistration.test.js
tests/helpers/eligibilityDatabase.js
tests/helpers/verifiedRuntimeFixture.js
tests/runtimeCompatibility.test.js
tests/securityDeployment.test.js
```

The pre-existing unrelated untracked root file remains untouched and excluded.

## Verification results

- `npm.cmd test` with `RUN_FARE_API_INTEGRATION=0`: **325 reported, 323 passed,
  2 intentionally skipped, 0 failed**. No tests wrote to the existing/hosted DB.
- New portal regressions: six tests covering all-category registration, immediate
  queue integration, declaration/type/hash validation, rollback, reviewer/owner
  authorization, timestamps/PHT, rejection/resubmission/approval/revocation,
  activation and server-derived saved discounts, counts, filters, pagination,
  private data exclusion and UI/API rendering contracts.
- Applicable HTTP tests run the actual Express app and `verifiedRuntimePool` with
  an in-memory driver, existing migration manifests and representative runtime
  grants/TLS/target checks. The wrapper has no `query()` method. Tests do not claim
  to execute the new SELECTs against hosted TiDB.
- `node --check`: passed for all 32 changed/new JavaScript files.
- `git diff --check`: passed (Git reports normal LF/CRLF conversion notices).
- Browser attempt: in-app browser host unavailable; native Chrome access denied.
  Desktop/mobile visual inspection and browser interactions were not completed.
  Local preview startup succeeded and its owned process was stopped afterward.

## Browser acceptance

Use the existing V2 staging hostname after an approved deployment. The following
signup, decision, save and settings steps write records and are for operator testing.
Use ordinary test names/emails and only unchanged operator-approved synthetic images.
Do not upload real identification or alter existing historical records.

1. At `/register.html`, check Regular: no document fields; declaration required;
   registration redirects to login and the account has immediate full access.
   Invalid email/password, duplicate email and unchecked declaration must fail.
2. Register Student with one School ID **or** School Registration Form and an
   enrollment end date; PWD with one PWD ID; Senior with one of the three offered
   document types. Ordinary names/emails must work. Missing/wrong-type, altered,
   oversized or non-synthetic evidence must fail without leaving partial accounts.
   Keep the existing five-signups/IP/hour limit in mind.
3. Log in as each applicant at `/login.html`: only verification/status/resubmission
   access is available. Direct protected fare APIs must deny pending accounts.
4. Log in as the existing designated reviewer (ID 103), open `/admin.html`, and
   select Passenger Verification. Each special signup must already be submitted,
   with the correct name/email/category/type and actual PHT submission instant.
   Try search, category/status filters, refresh and paging.
5. Review an application and inspect its private image. Test zoom, fit, fullscreen
   and close. Network response must be authenticated, image-only, private/no-store.
   Another passenger and an undesignated admin must be denied document access.
6. Reject with a meaningful reason; the owner must see it, create a linked
   resubmission, choose the document type, upload and submit. The reviewer must see
   the new application, prior application and decision history.
7. Check the manual review checklist and approve within document/enrollment
   validity. Confirm account access activates, and authenticated calculation/save
   applies only the current approved category discount even if a request sends
   another category or total. Guest estimates remain public and clearly estimates.
   Check saved fare history retains the actual applied amounts/category.
8. Revoke the active approval with a reason. Confirm eligibility/activation changes
   immediately on protected requests and past fare/application records remain.
9. Check Overview numbers against actual account/application records. Verify all
   seven sections; Registered Users search/filters/paging/View Details, Saved Fares,
   Route History/details, public fare settings, settings review/confirmation (only
   if an operator intends an update), and Activity Logs search/action/date/paging.
   Registration/login and review events must show actual PHT times, not online status.
10. At 1440, 768, 390 and 360 px widths, check navigation, headings, form labels,
    focus, dialogs, tables/cards and touch controls. No page-wide horizontal scroll;
    wide desktop tables may scroll within their labeled containers. Check loading,
    empty, denied and network-failure states; no private data in console/responses.

For an entirely offline local browser preview, with port 3003 free:

```powershell
node tests/browser/admin-portal-server.js
```

Open `http://localhost:3003/login.html`. The **in-memory preview only** reviewer is
`reviewer@valid.test`, password `offline-preview-passphrase`. This harness never
loads hosted credentials or writes an actual database; it has disposable accounts
and synthetic images and starts fresh each run. Stop with Ctrl+C. It mocks routing
providers and is not evidence of live map-provider or TiDB execution. Never deploy it.

## Limitations and operational changes

- **No migration, environment, credential, grant, service or dependency changes are
  required.** Keep migrations 0001-0004, current staging variables/hash allowlist,
  private BLOB store, runtime quotas, retention controls, TLS, Render Free and
  zero-spend TiDB. Original production and main are unchanged.
- Historical uploads without document-type audit metadata show `Not recorded`;
  historical accounts without successful-login records show no recorded login.
  No inferred history or backfill was created. Legacy raw upload clients may omit
  the optional type header; current UI/registration always supplies a valid type.
- Reviewer decisions are manual assessments, not document authentication. Real
  identity-document collection remains disabled pending the separate safeguards review.
- Account details show the latest 100 applications. Existing saved fare/route
  sections retain their clearly labeled newest-100 limits. New directories/logs
  and the verification queue use server-side pagination.
- Hosted TiDB execution, live timestamps, deployed browser interactions and visual
  layouts remain unverified until operator acceptance. No live compatibility audit
  or infrastructure operation was repeated.

## Commit and redeploy, only after operator approval

Commands below are instructions, not actions performed. Confirm only intended
changes are staged. If staging auto-deploy is enabled, the push itself can trigger
deployment and requires the same operator approval.

```powershell
git status --short
git branch --show-current
git add -- public/admin.html public/dashboard.html public/register.html public/css/admin.css public/js/admin.js public/js/admin-portal.js public/js/admin-eligibility.js public/js/api.js public/js/eligibility-ui.js public/js/eligibility.js public/js/register.js
git add -- src/app.js src/config/eligibility.js src/controllers/adminController.js src/controllers/authController.js src/controllers/fareController.js src/controllers/routeController.js src/controllers/userController.js src/routes/adminRoutes.js src/routes/eligibilityRoutes.js src/services/adminPortal.js src/services/registrationEvidence.js src/services/passengerRegistration.js src/services/eligibilityPolicy.js src/services/eligibilityQueries.js src/services/eligibilityService.js src/utils/timestamps.js
git add -- tests/adminPortal.test.js tests/browser/admin-portal-server.js tests/helpers/portalHarness.js tests/helpers/verifiedRuntimeFixture.js tests/helpers/eligibilityDatabase.js tests/eligibilityApi.test.js tests/eligibilityRegistration.test.js tests/runtimeCompatibility.test.js tests/securityDeployment.test.js docs/admin-portal-upgrade.md
git diff --cached --check
git diff --cached --stat
git commit -m "feat: complete TRIKE administrator portal and registration review integration"
git push origin HEAD:feature/passenger-verification
git rev-parse HEAD
```

On the **existing V2 staging Render service only**, manually deploy that approved
commit (or confirm its approved automatic deployment). Retain these commands:

```text
Build: npm ci --omit=dev
Start: node src/server.js
Health check: /api/health
```

Do not run migrations, seeds, resets, privilege updates or any production deploy.
Perform the browser acceptance above before considering the hosted upgrade verified.
