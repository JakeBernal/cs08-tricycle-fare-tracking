# Student enrollment date validation

CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026

## Findings and fix

Continues `feature/passenger-verification` at `bdaadf8`. The existing unrelated
untracked root file is untouched. No commits, pushes, migrations or deployments
were performed.

The exact message came from `prepareRegistrationEvidence()` in
`src/services/registrationEvidence.js`. Its single condition rejected either an
unparseable enrollment instant or an instant at/before the server's current time.
Both failures returned the misleading instruction about the synthetic document.
There was **no hardcoded synthetic school/enrollment date**, no comparison against
an image's stated date, and no automatic document-content verification.

The operator reports that the blurry screenshot may show `11/07/2022`. Either
interpretation (July 11 or November 7, 2022) is expired. If that was the submitted
date, expiry explains the failure; it should remain rejected. The failed request
payload is unavailable, so the specific live cause cannot be conclusively proven.

A separate API contract defect was reproduced: sending a valid current calendar
date as `YYYY-MM-DD` returned HTTP 400 with the exact reported message because
`instant()` expects a UTC timestamp, not a calendar date. The old frontend converted
the date picker value with `validityEnd()` to UTC ISO; valid current/future values
from that conversion already passed. A timezone-conversion defect in that old
frontend path was not reproduced.

The registration form now validates and sends the selected `YYYY-MM-DD` unchanged.
The backend accepts that calendar date, rejects impossible dates, and converts it
to the existing **exclusive end instant at midnight after that day in Philippine
Time**. For example, valid through December 15 means
`2026-12-15T16:00:00.000Z`. It remains valid until that instant. Existing released
clients sending supported UTC timestamps remain compatible. The database continues
storing the same UTC DATETIME boundary; approval still cannot exceed enrollment
validity. No global eligibility/fare validity parser was weakened.

Validation now distinguishes:

- Missing: `Choose the Student enrollment end date.`
- Invalid: `Enter a valid enrollment end date in YYYY-MM-DD format.`
- Expired: `Enrollment end date has passed. Choose today or a future date in Philippine Time.`

There is no fixed semester, synthetic-document date or arbitrary future cutoff.
The designated reviewer continues to assess consistency and enrollment validity
manually. Exact synthetic image hashes, image validation, storage quotas/retention,
private authorization, transactional queue submission, declaration, activation and
automatic discounts are unchanged.

## Exact changed files

- `public/js/register.js` — date-only registration payload and clear format error.
- `src/services/registrationEvidence.js` — explicit PHT calendar-date conversion,
  legacy UTC compatibility and specific validation errors.
- `tests/registrationEnrollment.test.js` — four regression tests.
- `docs/student-enrollment-validation-fix.md` — this handoff.

## Tests

Before the fix, the targeted HTTP test failed with status 400 and the exact reported
message for a valid current `YYYY-MM-DD` input. It passes after the fix.

- Targeted regressions: **4 passed, 0 failed**. Covers missing/impossible/expired
  dates (including both interpretations of the reported 2022 date), current/future
  dates, leap years, exact PHT midnight expiry, legacy UTC clients, frontend payload,
  unchanged image allowlist, UTC database value, immediate reviewer queue, and
  Student/PWD/Senior/Regular activation behavior.
- HTTP tests use the actual Express app and verified staging runtime wrapper with
  its existing offline in-memory driver. They do not connect to hosted TiDB or
  create real accounts. The five-signups rate limit remains enabled.
- Full suite: `npm.cmd test` with `RUN_FARE_API_INTEGRATION=0` — **329 reported,
  327 passed, 2 intentionally skipped, 0 failed**.
- `node --check` on the three changed/new JS files and `git diff --check` passed.
- No live/browser test was performed for this patch. The failed live payload is
  unavailable; exact hosted confirmation remains an operator acceptance step.

## Operator deployment and acceptance

No migration, environment, credential, permission, dependency or infrastructure
change is needed. Keep the existing free V2 staging service and database unchanged.
Only after operator approval, run:

```powershell
git status --short
git branch --show-current
git add -- public/js/register.js src/services/registrationEvidence.js tests/registrationEnrollment.test.js docs/student-enrollment-validation-fix.md
git diff --cached --check
git commit -m "fix: clarify Student enrollment dates and accept PHT calendar days"
git push origin HEAD:feature/passenger-verification
git rev-parse HEAD
```

If staging auto-deploy is enabled, the push can trigger deployment and needs the
same approval. Deploy the approved commit on the **existing V2 staging Render
service only**. Retain build `npm ci --omit=dev`, start `node src/server.js`, and
health check `/api/health`. Run no migrations, seeds or production operations.

In `/register.html`, use an unchanged operator-approved synthetic school image.
Choose today or a future enrollment day and accept the declaration: signup should
succeed, remain pending activation and immediately reach the review queue. The
request should contain the selected day as `evidence.enrollment_ends_at`; review
details should show its correct exclusive PHT boundary. A past date should give
the explicit expiry message with no partial account. Invalid/missing dates should
give their specific errors. Check PWD/Senior with approved images and Regular
without an image; their workflows should be unchanged. Do not upload real IDs.
