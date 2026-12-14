<!-- CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026 -->
# Consolidated V2 runtime database compatibility fix

Checkpoint: `feature/passenger-verification`, `1403802`. The preceding overview
fix remains intact. No hosted database, original production service, credentials,
grants, migration manifests, infrastructure or paid services are changed.

## Root causes and evidence

1. **Registered users and public fare settings:** `getUsers()` and
   `getFareSettings()` still called `pool.query()`. The actual
   `verifiedRuntimePool` has `execute()`, `getConnection()` and `end()`, without
   `query()`. Before the fix the new HTTP tests reproduced 500 and
   `TypeError: pool.query is not a function` for both endpoints. Each controller
   now uses `pool.execute()` with the same SELECT and response format.
2. **Reviewer queue and passenger application history:** the shared list query
   bound page size/offset as JavaScript numbers in `LIMIT ? OFFSET ?`. TiDB 8.5
   reports BLOB parameter metadata; mysql2 3.26.1 consequently does not adopt an
   integer hint and encodes these numbers as DOUBLE. TiDB's LIMIT planner accepts
   only int64/uint64 prepared parameters and returns error 1210
   (`ER_WRONG_ARGUMENTS`, Incorrect arguments to LIMIT) for the DOUBLE values.
   The old eligibility error handler hid the diagnostic behind the reported 503.
   Before the fix, the new HTTP test reproduced that same 503 using the real
   wrapper, the installed driver's packet encoder with TiDB's BLOB metadata, and
   a SQL fixture implementing the TiDB LIMIT type check. The fixed query uses
   only the already validated, bounded integer page size/offset as SQL literals.
   Identity, ownership, status and category values remain bound parameters.
3. **Missing verification diagnostics:** route errors, gate failures and retention
   failures previously lost their operational diagnostic. New structured server
   logs include a server request UUID, fixed operation label, allowlisted error
   class/code/SQLSTATE and bounded numeric errno. Raw SQL, messages, stacks,
   request bodies/URLs, identity fields, tokens and document data are excluded.
   Central API 5xx logging uses the same sanitizer. Client errors stay generic.

The queue diagnosis is supported by the upstream implementations:
[TiDB 8.5 Prepare metadata](https://github.com/pingcap/tidb/blob/release-8.5/pkg/server/driver_tidb.go),
[TiDB 8.5 LIMIT validation](https://github.com/pingcap/tidb/blob/release-8.5/pkg/planner/core/logical_plan_builder.go),
and [mysql2 3.26.1 parameter encoding](https://github.com/sidorares/node-mysql2/blob/v3.26.1/lib/packets/encode_parameter.js).
No live Render error log or TiDB statement was retrieved/executed during this fix;
the exact hosted request still needs post-deploy confirmation. This is a targeted
runtime/driver regression reproduction, not a repeat migration compatibility audit.

## Runtime review and endpoint coverage

The focused source review covered every controller, service, route and middleware,
plus runtime activity logging, pool configuration, startup/health and shutdown.
There are no remaining `pool.query()`/`database.query()` calls in those runtime
entry points. A regression test enforces that boundary.

Checked-out connections are the native mysql2 promise connections returned after
target/TLS/grant verification. They support **both query and execute**, plus
beginTransaction/commit/rollback/release/destroy. The three native
`connection.query()` calls in settings updates and the one in health checking are
valid and are exercised unchanged. Transactions keep all statements on one
checked-out connection. Error rollback/release and rollback-failure destruction
are tested. No unverified raw-pool fallback or new wrapper API was introduced.

| Function / endpoint | Outcome of review and offline wrapper tests |
| --- | --- |
| Overview/activity logs: GET `/api/admin/dashboard` | Existing execute calls preserved; stats, recent fares and activity list pass. |
| Registered users: GET `/api/users` | Fixed unsupported pool call; admin 200, passenger 403, guest 401; no password hash in output. |
| Own profile: GET `/api/users/:id` | Existing execute/activation behavior passes. |
| Fare settings: GET `/api/settings/fares` | Fixed unsupported pool call; numeric response and settings ETag preserved. Public consumers include calculator settings status, fare rates and admin settings. |
| Fare settings: PUT `/api/settings/fares` | Native transaction calls are compatible; version/audit preservation, If-Match conflict, authorization, rollback and discard paths pass. |
| Saved fares: GET/POST/DELETE `/api/fares`, GET `/api/fares/:id` | Existing execute/transactions preserved; automatic server eligibility, ownership, monetary history and route preservation pass. |
| Routes: POST `/api/routes/calculate`, GET `/api/routes` | Existing execute calls preserved; authenticated and public previews/history pass. |
| Registration/login: POST `/api/auth/register`, POST `/api/auth/login` | Ordinary inputs and all four categories work through the verified wrapper; no admin registration; bcrypt/login and immediate/limited activation pass. |
| Passenger applications: GET `/api/eligibility/applications` | Fixed shared pagination query; filtering, valid pages, empty pages and invalid inputs pass. |
| Reviewer queue: GET `/api/admin/eligibility/applications` | Fixed shared pagination query; designated/undesignated reviewer access passes. |
| Application summary/detail/create/upload/submit | Existing execute and native transactions pass; no unsupported operation found. |
| Private preview: GET `/api/eligibility/documents/:id/content` | Private/no-store binary response passes; non-owner/non-reviewer denied; no private metadata in detail JSON. |
| Review: POST `/api/admin/eligibility/applications/:id/decision`, POST `.../:id/revoke` | Rejection, linked resubmission, approval and revocation pass through the actual wrapper; history and discount changes preserved. |
| Startup/health and runtime guards | Native health query passes; every checkout runs the unchanged verifier; wrong ownership marker fails closed. |

## Files changed

- `src/controllers/userController.js`
- `src/controllers/settingsController.js`
- `src/services/eligibilityQueries.js`
- `src/routes/eligibilityRoutes.js`
- `src/middleware/errorHandler.js`
- `src/utils/runtimeError.js` (new)
- `tests/helpers/eligibilityDatabase.js` (pagination fixture updated)
- `tests/helpers/verifiedRuntimeFixture.js` (new actual-wrapper test harness)
- `tests/runtimeCompatibility.test.js` (new)
- `docs/runtime-compatibility-fix.md` (this report)

## Validation and limits

- Before product edits: three targeted endpoint regressions failed as expected
  (users 500, settings 500, queue 503).
- After fixes: `node --test tests/runtimeCompatibility.test.js` — 9 passed,
  0 failed. Uses actual routers, authentication, controllers and staging wrapper;
  TLS, grants, database identities and SQL results are offline fixtures. The
  pagination test invokes the actual installed mysql2 packet encoder.
- Focused regression: runtime compatibility, admin dashboard, eligibility API,
  eligibility service and security deployment tests — 64 passed, 0 failed.
- Full suite: `npm.cmd test` with `RUN_FARE_API_INTEGRATION=0` — **319 tests
  reported, 317 passed, 2 intentionally skipped, 0 failed**.
- `node --check` passed for all 9 changed/new JavaScript files;
  `git diff --check` passed. `RUN_FARE_API_INTEGRATION` stayed disabled.

All writes in new tests are in memory. No existing account, fare, fixture, setting
or document is written, reset or deleted. No migration/fixture/recovery audit
script was run. Real hosted execution, lock scheduling, browser rendering and
provider availability remain operator acceptance tasks. The installed-driver
packet test intentionally follows the locked mysql2 version; future driver
upgrades must review this test seam.

**No migration, grant, dependency, environment or infrastructure change is needed.**
Keep migrations 0001–0004 and the current verified runtime permissions. Retain
ordinary registration, synthetic-only hosted evidence, quotas, retention, TLS,
production isolation and the existing fare formulas. Render Free and the existing
zero-spend TiDB configuration remain unchanged.

## Minimal commit and redeploy, only after operator approval

The unrelated untracked file must remain excluded. Commands below are provided
for the operator and have not been executed:

```powershell
git add -- src/controllers/userController.js src/controllers/settingsController.js src/services/eligibilityQueries.js src/routes/eligibilityRoutes.js src/middleware/errorHandler.js src/utils/runtimeError.js tests/helpers/eligibilityDatabase.js tests/helpers/verifiedRuntimeFixture.js tests/runtimeCompatibility.test.js docs/runtime-compatibility-fix.md
git diff --cached --check
git commit -m "fix: consolidate verified staging runtime database compatibility"
git push origin HEAD:feature/passenger-verification
git rev-parse HEAD
```

Deploy that approved commit on the **existing V2 staging Render service only**
(or verify the approved push's automatic staging deployment). Keep build
`npm ci --omit=dev` and start `node src/server.js`. Do not run migrations, seeds,
grant changes, resets or production deployments.

Post-deploy browser acceptance, using the staging hostname:

1. Log in as the existing designated reviewer (ID 103). In `/admin.html`, check
   Overview, Registered users, Saved fares, Route history, Fare settings and
   Activity logs. Their read requests must return 200. Confirm public
   `/api/settings/fares` works while logged out too.
2. Open Passenger Verification; inspect GET
   `/api/admin/eligibility/applications?page=1&category=&status=`. Expect 200,
   populated or empty data, and working filters/pagination. Check passenger
   application history too. A malformed page/filter must return 400.
3. If a request still fails, correlate its X-Request-ID with a `runtime_error`
   log. Share only the fixed operation, allowlisted code/errno/SQLSTATE and
   request UUID. Do not share credentials, JWTs, SQL messages or document content.
4. After separate approval for staging test writes, exercise a synthetic
   application: upload unchanged approved fixture, submit, preview, reject with
   reason, resubmit, approve with current validity and revoke. Check owner and
   undesignated-admin denials, no-store preview and retained decision history.
5. After approval for test writes, verify an If-Match settings update creates a
   new version, old fare history remains unchanged, and a stale version returns
   409. Do not adjust settings just to check the read fix.
6. Confirm Regular activation, limited special-account access, automatic
   authenticated discounts, public DEMO estimation and saved history. Use only
   operator-approved test identities/fixtures and preserve historical records.
