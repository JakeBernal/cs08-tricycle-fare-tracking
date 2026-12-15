# Passenger registration and activation correction

Historical migration-0004 handoff. **0001–0004 are already applied. Do not repeat
the migration/grant sequence below for Batch 4.** The synthetic account restriction
and unchanged-discount statements below describe the earlier checkpoint and are
superseded by [Batch 4 registration, discounts and deployment](batch4-automatic-discounts.md).

CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026

Regular registrations activate immediately. New Student, PWD and Senior
registrations can sign in but have limited access to their own profile and
verification workspace until a designated reviewer approves current eligibility.
Rejected applicants create a linked resubmission; previous documents/decisions
remain in history. A pending/rejected renewal preserves any otherwise valid
approval. Expiry or revocation limits a verification-required account again.
Account roles and eligibility categories remain separate.

## Additive migration and narrow grant

Migration 0004 adds only `passenger_account_activation`. Registration inserts its
immutable `verification_required` marker in the same transaction as the user,
category profile and audit log. Existing accounts have no marker and retain
their existing access; existing Regular passengers who later apply for discounts
also retain access. No backfill, historical inference, password change or automatic
discount approval occurs. The extra marker is necessary to distinguish these
accounts from new special-category registrations without rewriting old records.

The first three source and TiDB representation checksums remain unchanged. The
existing runner, exact target/ownership/TLS checks and DDL recovery are reused.
No compatibility reset/fixture harness run is required for this correction.

Operator sequence, after reviewing/approving the changes:

1. Keep the original production service untouched. Stop/suspend ONLY the separate
   staging service during the migration/grant/deploy transition. Existing deployed
   code will reject the new grant until it is updated; this is fail-closed.
2. In PowerShell at `C:\tricyclefare-frontend`, load your existing private staging
   migration configuration. Do not load production `.env` or share configuration.

```powershell
$env:NODE_ENV = 'test'
node .\scripts\migrateEligibilityStaging.js --plan
if ($LASTEXITCODE -ne 0) { throw 'Plan failed; stop.' }
node .\scripts\migrateEligibilityStaging.js --apply --confirm=trike_v2_staging --confirm-instance=trike-v2-staging
if ($LASTEXITCODE -ne 0) { throw 'Migration failed; stop and inspect privately.' }
node .\scripts\migrateEligibilityStaging.js --plan
if ($LASTEXITCODE -ne 0) { throw 'Post-migration verification failed.' }
```

Expected: existing tables verify, only the activation table is created and version
4 is applied in `schema_migrations_tidb_v1`. On interrupted DDL, rerun the same
plan/apply sequence; never edit checksums, drop/recreate the DB or reset fixtures.

3. In your privately authenticated TiDB console, grant **only INSERT** on this new
   table to the already existing runtime account. Replace PREFIX with the existing
   instance prefix. Existing schema SELECT covers activation reads. No account,
   password, reviewer, DELETE, UPDATE, DROP or global privilege change is needed.

```sql
GRANT INSERT ON `trike_v2_staging`.`passenger_account_activation`
TO 'PREFIX.v2_app'@'%';
SHOW GRANTS FOR 'PREFIX.v2_app'@'%';
```

The new code requires this grant and rejects UPDATE/DELETE on the activation
table. Existing migrator and fixture grants stay unchanged.

## Configure controlled new synthetic registrations

4. In the separate Render staging service, retain all verified TLS, database,
   ownership marker, JWT, production-mode staging and BLOB/image-hash settings.
   Add this operator-controlled environment variable:

```text
TRIKE_STAGING_REGISTRATION_EMAILS=staging201@synthetic.test,staging202@synthetic.test,staging203@synthetic.test,staging204@synthetic.test
```

Use unused addresses, privately confirmed by you, one per tester. At most 50 exact
addresses are supported; each must match `staging<number>@synthetic.test`. Empty
or unset closes NEW staging registrations. Existing account login/verification
continues. This list is never returned by the public config endpoint. Names must
start with `Synthetic ` and contain no real personal information. The synthetic
registration acknowledgement is mandatory. Existing global/IP registration rate
limits and password hashing/concurrency protections remain active. Duplicate
addresses return 409 and cannot overwrite an account or password.

Only approved fixture hashes in `TRIKE_SYNTHETIC_IMAGE_SHA256` can be uploaded.
Keep the existing hash list and supply those exact synthetic JPEG/PNG files to
testers; no real identity-document collection is enabled.

5. After you approve, commit and push these changes yourself to the feature branch,
   deploy that reviewed commit through the existing staging service's Manual Deploy.
   Keep the Free plan, existing build/start settings (`npm ci --omit=dev`,
   `node src/server.js`) and existing production-mode staging environment. Do not
   seed, run migrations during startup, recreate a service, upgrade infrastructure
   or alter the production service. Confirm the TiDB spending limit stays $0.

## Acceptance on the staging hostname

6. At `/register.html`, register four NEW allowlisted synthetic identities:
   Regular, Student, PWD and Senior. Use Synthetic names and fresh test-only
   passwords chosen privately by the testers. Registration redirects to login;
   it never returns an authentication token or permits administrator registration.
7. Regular: log in, confirm active account access immediately without evidence.
   Special category: log in, confirm the limited-access notice, own profile,
   application creation/upload/status/history and resubmission remain usable.
   Authenticated GET/POST `/api/fares` and GET `/api/routes` must return 403 with
   `ACCOUNT_VERIFICATION_REQUIRED` until approval. Frontend session edits and
   request-body activation/role fields cannot change this server-side result.
8. Submit a known synthetic fixture (Student also supplies supported enrollment
   dates). Use the existing designated reviewer, with credentials managed by you:
   reject with a reason, then have the applicant create a linked resubmission,
   upload and submit. Approve with current explicit validity dates. Refresh the
   applicant's Verification section or dashboard: access becomes active without
   changing the password or reissuing the token. Undesignated admins and other
   passengers must not retrieve evidence or decide the application.
9. Check rejection history, private/no-store binary retrieval, pending renewal
   preservation and existing fare/map/history functions. Expiry/revocation of the
   active approval returns a new special account to limited access; synthetic
   payload retention alone never revokes a still-valid approval.

Public guest fare preview remains public; it cannot save authenticated records.
Fare arithmetic, minimum-fare order and existing calculator category controls
are unchanged. Account activation is separate from the later automatic-discount
batch. Existing production registration remains Regular-only while verification
is disabled there; no real-document production rollout is enabled by this change.

## Approval visibility and pointer recovery

Approval is read in two steps. `passenger_eligibility.active_application_id` is
still the primary pointer, and a decision only reports success when the pointer
update affects exactly one row inside the same transaction. If that pointer is
missing or stale, activation, the passenger summary, the admin account directory
and fare-discount resolution fall back to the passenger's single approved
application (`eligibility_applications.approved_user_id`, a generated column with
a unique index). The fallback cannot widen access: revoked, superseded, rejected,
withdrawn, expired and future-dated approvals are all still refused by the shared
validity rules, and a missing `passenger_eligibility` row still grants nothing.

To check a staging account that still reports limited access after approval, log
in as the applicant and open Passenger Verification: the Account access row now
names the reason (no current approval, validity ended, validity starts in the
future). If the reviewer's decision form reported an error, the approval was not
committed and the queue still shows the application as pending review; recheck the
queue before deciding again.

Offline checks do not establish actual TiDB execution or browser rendering.
Share sanitized results only; do not share passwords, JWTs, fixture config files
or database connection details.

Affected offline checks used for this correction:

```powershell
$env:RUN_FARE_API_INTEGRATION = '0'
Remove-Item Env:DB_SERVER_PUBLIC_KEY_PATH -ErrorAction SilentlyContinue
node --test tests/passengerActivation.test.js tests/approvalRecovery.test.js tests/verificationReviewUi.test.js tests/eligibilityRegistration.test.js tests/eligibilityApi.test.js tests/eligibilityService.test.js tests/eligibilityFrontend.test.js tests/eligibilityMigrations.test.js tests/stagingCompatibility.test.js tests/syntheticStaging.test.js tests/databaseDocumentStorage.test.js tests/securityDeployment.test.js
git diff --check
```
