<!-- CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026 -->
# V2 registration, activation and automatic fare discounts

Starting checkpoint: `feature/passenger-verification`, `f380045`. This is a local
code update for the existing V2 staging service. Nothing has been committed,
pushed, migrated or deployed by this update. The original production service,
existing accounts, fixtures, historical records and migration manifests are preserved.

## Implemented behavior

- Normal registration accepts ordinary valid names/emails and the existing
  password limits. No Synthetic name or email allowlist is required. Public
  registration always creates a passenger, regardless of claimed role/status.
  Duplicate checks, the unique-email race response, bcrypt hashing, IP/global
  rate limits and authentication concurrency limits remain in place.
- Registration safety is independent of document safety. Optional
  `TRIKE_REGISTRATION_MODE=synthetic` retains the old bounded allowlist/test-name
  safeguard for a controlled test run; `closed` pauses only new registrations.
  Unset or `normal` is the intended ordinary-input mode. Existing
  `TRIKE_STAGING_REGISTRATION_EMAILS` has no effect in normal mode.
- Regular accounts activate immediately. New Student/PWD/Senior accounts retain
  limited access to their own profile and verification workspace until an
  approval is currently valid. Rejection supports a linked resubmission;
  revocation/expiry limits verification-required accounts again. Existing users
  without an activation marker retain access and receive no inferred approval.
- Ordinary-email passengers and the existing designated reviewer can use the
  staging verification endpoints. The former email-pattern gate is removed.
  Ownership, reviewer designation, self-review denial, revision checks, reasons,
  validity checks, private previews and audit events are preserved. The reviewer
  queue now also displays submission dates; detail shows category, status,
  validity dates, correction reasons and decision history.
- Hosted uploads still accept only the exact existing approved synthetic fixture
  hashes, with explicit acknowledgement, image validation and fixed resource
  limits. Real identification collection remains disabled. TLS, private BLOB
  storage, runtime grants, quotas, seven-day payload retention and target guards
  are unchanged. Ordinary registration is not permission to upload real IDs.
- Authenticated previews and saves derive one discount category from the current
  owned active approval in the database. Client categories, roles, amounts and
  eligibility claims cannot grant, switch or stack discounts. Unapproved legacy
  or Regular accounts get the regular fare. Admin accounts get no passenger
  discount. Disabled-verification environments grant no verified discount.
- Saves recheck eligibility after provider calls inside the transaction, taking
  the same account lock used by reviewer changes before reading approval with a
  locking read. A changed role or lost activation aborts the save. Failed writes
  roll back route/fare/audit changes. Client category changes no longer bypass
  duplicate-save protection.
- Guest category selection remains a hypothetical DEMO preview, returned with
  `discount_source=guest_estimate`. Signed-in active calculation returns
  `verified_passenger` or `regular`. Invalid supplied authentication is rejected,
  without silently treating it as a guest request. Pending passengers can use the
  UI's regular public preview; protected save/history remain blocked.
- The fare formula is unchanged: configured percentage, existing rounding,
  discount then minimum fare. History stores the actual applied type, discount
  amount, subtotal, minimum-applied flag, settings version and total in existing
  columns. History is not recalculated from current approval or current settings.
- Calculator labels use the server's applied category, the guest selector is
  hidden for signed-in accounts, approval refresh updates the session, and save
  rejection links back to verification. TRIKE styles/layout are preserved.

## Changed files

- Backend: `src/config/stagingRegistration.js`, `src/config/eligibility.js`,
  `src/controllers/authController.js`, `src/controllers/routeController.js`,
  `src/controllers/fareController.js`, `src/middleware/auth.js`,
  `src/middleware/errorHandler.js`, `src/middleware/saveProtection.js`,
  `src/routes/routeRoutes.js`, `src/routes/eligibilityRoutes.js`,
  `src/services/fareEligibility.js` (new), `src/services/eligibilityPolicy.js`.
- UI: `public/calculator.html`, `public/dashboard.html`, `public/js/register.js`,
  `public/js/calculator.js`, `public/js/dashboard.js`, `public/js/eligibility.js`,
  `public/js/admin-eligibility.js`, `public/js/history.js`.
- Tests: `tests/automaticDiscounts.test.js` (new),
  `tests/automaticDiscountFrontend.test.js` (new),
  `tests/eligibilityRegistration.test.js`, `tests/eligibilityApi.test.js`,
  `tests/syntheticStaging.test.js`.
- Configuration/docs: `.env.example`, `README.md`, this document,
  `docs/passenger-activation-staging.md`, `docs/passenger-verification.md`.

## Verification and limits

Focused tests exercise ordinary and synthetic-mode registration, invalid names,
emails/passwords/categories, duplicate races, activation, rejection/resubmission,
private BLOB previews, unauthorized reviewers/owners, unapproved fixture hashes,
automatic discounts, invalid JWTs, forged roles/categories/amounts, expiry,
revocation after provider work, post-lock validity, minimum fare/rounding,
transaction rollback, historical ownership/snapshots and duplicate bypasses.
The actual calculator module also executes with DOM/fetch doubles for guest,
pending and approved workflows, including approval without a fresh login.

Final checks on December 14, 2026:

- `npm.cmd test` with `RUN_FARE_API_INTEGRATION=0`: **307 tests reported,
  305 passed, 2 intentionally skipped, 0 failed**. (`npm.ps1` was blocked by the
  Windows execution policy; `npm.cmd` ran the unchanged package test command.)
- `node --check`: passed for all 23 changed/new JavaScript files.
- `git diff --check`: passed.

All added tests use in-memory databases and provider doubles; no existing DB is
written. Do not enable `RUN_FARE_API_INTEGRATION`. No live TiDB compatibility
audit/reset/concurrency/fixture script is needed or was run for this update.

Browser rendering, responsive viewports, live providers, hosted grants and actual
staging database execution require operator acceptance below. Offline SQL doubles
do not prove TiDB lock scheduling. Existing history has no separate percentage or
approval-ID snapshot column; it displays saved amounts/category and does not
infer a percentage or label old fares as verified. No real-ID rollout, email
verification/delivery service, paid protection service or infrastructure change
is introduced. Existing single-process rate-limit constraints remain applicable.

## Migration and environment changes

**None required** with staging migrations 0001–0004 already applied and the
existing migration-0004 runtime grants in place. Do not migrate, seed, reset,
backfill or repeat the older handoff's grants. No new dependencies are added.

Leave `TRIKE_REGISTRATION_MODE` unset, or set it to `normal` on the **staging**
service if an operator had explicitly selected another mode. Keep every existing
staging database/TLS/ownership/JWT/storage/hash/retention setting. Do not toggle
synthetic document flags to open registration. Keep Render Free and the current
TiDB zero-spend configuration; no production service changes.

## Minimal operator deployment, only after approval

Review `git diff` and the new files first. The unrelated untracked file discovered
at the starting checkpoint must stay out of the commit. These commands are
provided for the operator and have not been executed:

```powershell
git branch --show-current
# Must be feature/passenger-verification. Stage only the reviewed task files:
git add -- .env.example README.md docs/batch4-automatic-discounts.md docs/passenger-activation-staging.md docs/passenger-verification.md public/calculator.html public/dashboard.html public/js/register.js public/js/calculator.js public/js/dashboard.js public/js/eligibility.js public/js/admin-eligibility.js public/js/history.js src/config/stagingRegistration.js src/config/eligibility.js src/controllers/authController.js src/controllers/routeController.js src/controllers/fareController.js src/middleware/auth.js src/middleware/errorHandler.js src/middleware/saveProtection.js src/routes/routeRoutes.js src/routes/eligibilityRoutes.js src/services/fareEligibility.js src/services/eligibilityPolicy.js tests/automaticDiscounts.test.js tests/automaticDiscountFrontend.test.js tests/eligibilityRegistration.test.js tests/eligibilityApi.test.js tests/syntheticStaging.test.js
git diff --cached --check
git commit -m "feat: separate registration safeguards and apply verified passenger discounts"
git push origin HEAD:feature/passenger-verification
git rev-parse HEAD
```

On the **existing V2 staging Render service only**, use Manual Deploy to deploy
that approved commit. Keep its existing build command `npm ci --omit=dev` and
start command `node src/server.js`. If automatic deploy is enabled, the approved
push may already initiate staging deployment; verify its commit before manually
requesting another deploy. No Render API key or new deployment CLI is required.
Do not deploy that branch/commit through the original production service.

## Browser acceptance after the approved staging deploy

Use the existing staging hostname; `/api/health` should return 200 and
`/api/eligibility/config` should show enabled verification, synthetic-only
documents and `registration: {enabled:true, syntheticOnly:false}`. Use
`http://localhost:3003` only with the designated local V2 configuration/server.
Use operator-approved new accounts and synthetic fixtures; the following steps
write staging test records and are for the operator to perform after approval.

1. At `/register.html`, create Regular, Student, PWD and Senior accounts with
   ordinary names and distinct valid test email addresses. No Synthetic prefix,
   staging email or synthetic-account checkbox should be required in normal
   mode. Each redirects to `/login.html`; no token is issued by registration.
   Invalid email, empty/oversized name, short/oversized UTF-8 password and
   mismatched confirmation must fail. Reusing an email must return 409. Allow
   for the existing five-registration/IP/hour limit while testing invalid inputs.
2. Log into Regular: `/dashboard.html`, `/calculator.html` and `/history.html`
   should work immediately, without documents. Log into each special account:
   the dashboard should explain limited access and show the verification
   workspace. Protected `/api/fares` and `/api/routes` requests must return 403
   until approval. Editing session activation/role must not unlock server access.
3. From `/dashboard.html#discount-verification`, create an application, choose
   category and supported Student enrollment dates when applicable. Missing
   evidence must prevent submission. Upload only an unchanged approved fixture.
   A different generated image and missing acknowledgement must fail; **never
   test with a real ID**. Upload controls should explain synthetic restrictions.
4. With the designated reviewer, open `/admin.html` → Passenger Verification.
   Check category/status/submission date, secure preview, decision history and
   validity dates. Reject with a reason (empty reason must fail). The applicant
   must see that reason and create a new linked application, upload and resubmit.
   Earlier history must remain visible.
5. Approve the resubmission using current explicit PHT validity dates supported
   by the fixture/enrollment dates. Refresh passenger verification: full access
   should activate without another login. Other passengers and undesignated
   admins must not access the queue, documents or decision endpoints. Direct
   document responses must be private/no-store; JSON must contain no BLOB payload,
   storage keys, checksums, password hashes or reviewer identity.
6. On `/calculator.html`, use two different real place names supported by the
   current providers. The approved category is automatic and the guest selector
   is hidden. Compare the breakdown to configured rates. In a privately edited
   request, send another category, `user_id`, claimed approval, `discount_rate`
   and a fake total: the response/save must use only the authenticated account's
   current approval and server values. An array of categories must fail. No
   account receives combined Student/PWD/Senior discounts.
7. Save once and open `/history.html`. Match the applied category, subtotal,
   discount amount, minimum-applied flag and total to the actual saved response.
   Change only the claimed category and retry the same save: duplicate protection
   must still respond 409. Another passenger must not retrieve that fare ID.
8. Revoke eligibility with a reason, then refresh the applicant's dashboard and
   retry protected actions with the same session: new special accounts must be
   limited again. Check expiry using an operator-chosen short approval window;
   avoid altering the clock/database. For an existing Regular account applying
   for a category, loss of approval removes the discount while preserving Regular
   account access. Historical monetary values must remain unchanged. A pending
   or rejected renewal must preserve an otherwise current previous approval.
9. Log out and preview a guest category. It must say guest estimate/eligibility
   not verified, remain public and never save without authentication. A pending
   passenger's calculator UI may preview only the regular public fare. Sending
   a malformed/expired Bearer token directly must return 401, not a guest result.
10. Check registration/login/dashboard/review/calculator/history at widths 360,
    390, 768 and 1440 px: no horizontal overflow, usable navigation, keyboard
    focus, labels, preview close button, readable notices and loading/empty/error
    states. Simulate an offline request: show actionable failure text, no fake
    success, and no automatic repeat of uncertain writes. Confirm TRIKE branding,
    map attribution and road-driving DEMO disclaimers remain visible.

Record sanitized results only. Keep credentials, JWTs and private document content
out of screenshots, chat, Git and reports. No test data reset is part of acceptance.
