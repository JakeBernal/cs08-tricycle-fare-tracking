<!-- CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026 -->
# Batch 3: passenger registration and verification

Historical Batch 3 checkpoint. [Batch 4](batch4-automatic-discounts.md) now derives
authenticated fare discounts from approval and permits ordinary registration
inputs on synthetic-document staging. Document safety restrictions remain active.

Starting checkpoint: `feature/passenger-verification`, `55e30da`, clean tree.
Batch 2's committed manifests remain immutable. No production access, deployment,
existing-database migration, fare-formula change or provider integration change is
part of this batch. The calculator's category selector remains for Batch 4.

## Activation and legacy compatibility

Verification is disabled by default. It requires all of:

- NODE_ENV=development or test.
- ELIGIBILITY_ENABLED=true and ELIGIBILITY_SYNTHETIC_ONLY=true.
- DB_HOST is literal 127.0.0.1 or ::1.
- DB_NAME matches the dedicated Batch 2 development/disposable prefix, or the
  explicitly approved exact local database `trike_v2_test`.
- Applied migration version 2 for protected verification endpoints.
- For document operations, ELIGIBILITY_STORAGE_ROOT points to an already
  provisioned private directory outside the repository with suitable ACLs.

The original application database names and production mode cannot enable this
feature. Regular registration/login and existing dashboards keep working when it
is disabled; nonregular category registration is explicitly unavailable in that
environment. No automatic fallback writes half an account or silently loses its
requested category. Existing users without a category row resolve to Regular and
unverified and can create a category application in an enabled environment.

Enabled registration validates passenger_category (regular default, student,
senior, pwd) and atomically inserts the passenger account, unverified category row
and registration audit. It creates no approval or token. Roles cannot be selected
by clients. Registration still redirects to login; the registration-success login
flow links into the dashboard's Discount Verification section.

Never enable real identity-document collection by changing these flags. Synthetic
acknowledgement is not an identity-content detector. The development operator must
use generated images containing no actual personal information. Production private
storage, privacy ownership, retention, reviewer policies and other Batch 2 blockers
remain separate approvals.

## API inventory

All protected requests use existing Bearer authentication. IDs/ownership always
come from verified authentication and current database state. Mutations of an
existing application require `If-Match: "<revision>"` and return the new revision.

| Method | Path | Access / behavior |
| --- | --- | --- |
| GET | /api/eligibility/config | Public safe availability, requirements and limits; no root paths |
| GET | /api/eligibility/me | Passenger category and effective approval, including derived expiry |
| GET | /api/eligibility/applications | Own paginated history |
| POST | /api/eligibility/applications | Create a draft, resubmission or renewal; category and optional enrollment_ends_at |
| GET | /api/eligibility/applications/:id | Own application, public-safe evidence metadata and event history |
| POST | /api/eligibility/applications/:id/documents | One raw JPEG/PNG, current owned draft only |
| DELETE | /api/eligibility/applications/:id/documents/:documentId | Remove evidence from current owned draft |
| POST | /api/eligibility/applications/:id/submit | Submit validated complete evidence |
| POST | /api/eligibility/applications/:id/withdraw | Withdraw own draft/submitted application |
| GET | /api/eligibility/documents/:id/content | Audited owner/designated-reviewer private image retrieval |
| GET | /api/admin/eligibility/applications | Designated reviewer queue, counts and filters |
| GET | /api/admin/eligibility/applications/:id | Designated reviewer detail, excluding self-review |
| POST | /api/admin/eligibility/applications/:id/decision | approved/rejected; reason mandatory for rejection |
| POST | /api/admin/eligibility/applications/:id/revoke | Revoke current approval with mandatory reason |

Pagination accepts page (default 1) and page_size (default 10, maximum 20).
Category/status filters are validated. Reviewer counts are global across filters,
exclude self-owned applications, and count decision states; an approved decision
can have expired. Detail responses separately report effective validity. No
response exposes password hashes, storage keys, checksums, reviewer IDs or emails.

Approval bodies use valid_from and valid_until as explicit UTC instants; the latter
is exclusive. The UI labels reviewer inputs in PHT and converts them to UTC. A
passenger's stated enrollment end is displayed for verification; a reviewer must
reject/correct unsupported evidence or choose a shorter verified approval period.
No universal legal validity duration is hardcoded. Renewal rejection does not
revoke a still-valid previous approval.

## Raw uploads and private reads

No multipart parser or new package is required. The browser sends the File bytes
as a raw request body with:

- Content-Type: image/png or image/jpeg.
- Authorization: Bearer token.
- If-Match: quoted application revision.
- X-Document-Name: URI-encoded simple filename, validated then discarded.
- X-Synthetic-Evidence: true after explicit development acknowledgement.
- Optional X-Document-Expires: explicit UTC exclusive expiry instant.

Authentication, feature/schema gate, upload admission and an ownership/state
preflight precede the route-scoped body parser. The service repeats ownership,
revision/state and file-count checks under locks. At most two HTTP uploads are
admitted concurrently; write requests are account-rate-limited. Existing 100 KiB
JSON limits are not increased. Original documents are never embedded as base64.

Batch 2's sharp pipeline validates signatures, full decoded pixels, dimensions and
size, then strips metadata and re-encodes. The original image is never persisted.
Reads use private, no-store caching, nosniff, same-origin resource policy,
no-referrer, a sandboxed CSP and a fixed nonpersonal filename. The browser fetches
with authorization and creates a temporary Blob preview; Blob URLs are revoked
on close, page hiding and navigation. No private directory is statically served.

Document removal marks metadata purged and increments the draft revision in a
transaction. Because the immutable Batch 2 event enum has no removal action, the
same transaction records ELIGIBILITY_DOCUMENT_REMOVED in existing activity_logs;
it is not published to file/stdout. Physical unlink follows confirmed commit.
Ambiguous commits retain bytes for Batch 2's guarded orphan reconciliation.

## Controlled reviewer designation

The admin dashboard's Passenger Verification section checks current designation.
An undesignated administrator retains existing admin features but cannot view
evidence, queue counts or decisions. There is no public provisioning endpoint and
no automatic grant to sample administrators.

`src/db/provisionEligibilityReviewer.js` uses the separate guarded migration
configuration, requires explicit database confirmation, and accepts only existing
admin accounts with @synthetic.test addresses. It creates no users. Example syntax
for an already approved dedicated target (IDs are illustrative, not commands run):

```powershell
node src/db/provisionEligibilityReviewer.js --grant=103 --by=104 --confirm=trike_v2_test
node src/db/provisionEligibilityReviewer.js --revoke=103 --by=104 --confirm=trike_v2_test
```

The exact local test-name exception additionally requires
TRIKE_MIGRATION_PURPOSE=disposable and TRIKE_V2_TEST_ACK=isolated-test-only in the
CLI configuration. Do not preload the application's .env. Provisioning and
revocation are audited; normal routes recheck designation and database role.

## Private local database provisioning

The current operator-only procedure, including read-only collision checks,
Windows ACL verification, private account setup and the isolated browser launcher,
is in [local-mysql-verification.md](local-mysql-verification.md). Follow that
procedure before provisioning. Share sanitized results only; the coding agent
does not need private configuration files or their paths.

Read-only availability checks found MySQL80 running and installed binaries
reporting 8.0.42. Docker was abandoned after the user reported unavailable
virtualization; no BIOS, Hyper-V or WSL settings were changed. No container/image
or volume was provisioned. The dedicated empty Docker configuration directory was
removed. No existing MySQL schema was queried by those availability checks.

The user approved provisioning trike_v2_test with generated localhost-only test
credentials. They must run this in a private PowerShell window:

```powershell
Set-Location C:\tricyclefare-frontend
Get-Service MySQL80
node .\scripts\provisionEligibilityTest.js --create --admin=YOUR_LOCAL_ADMIN_USER
```

The administrator password is entered only at mysql.exe's local prompt. SQL is
sent over batch stdin; no passwords are command-line arguments or SQL files. The
script uses --no-defaults and a fresh nonexistent MYSQL_TEST_LOGIN_FILE, avoiding
saved login configuration. This is necessary because MySQL 8.0 still reads login
files with --no-defaults. [MySQL option-file documentation](https://dev.mysql.com/doc/refman/8.0/en/option-file-options.html).

CREATE statements deliberately omit IF NOT EXISTS: occupied names are a hard stop.
Partial DDL failures require private inspection, not blind reruns. The script
creates a restricted migration account, a separate fixture account scoped to the
test schema, and a random ownership marker. Generated credentials are stored only
in a temporary ACL-protected test-config.json. Keep its path and contents local.

The marker-guarded integration harness is explicitly destructive only to its own
synthetic tables, while retaining the ownership marker. It refuses other database
names/accounts/hosts and never loads .env. After provisioning, its command is:

```powershell
node scripts/verifyEligibilityTest.js --config="ABSOLUTE_PRIVATE_TEST_CONFIG_PATH" --confirm=trike_v2_test --reset-synthetic-tables
```

It verifies fresh installation, repeat execution, populated legacy upgrade,
preserved fixture records, lost-DDL-acknowledgement recovery, foreign keys, the
unique approval constraint, actual rollback and concurrent decisions, private
evidence and renewal. Temporary generated images are removed; the dedicated test
schema and credentials are retained for operator review, not silently dropped.
The fixture user can reset only the dedicated test schema. Do not run this harness
against an existing application database or pass application/production secrets.

## Browser acceptance procedure

Browser verification is separate from mocked HTTP/DOM tests. On an approved local
test instance using the migrated disposable schema and private synthetic root:

1. At http://127.0.0.1:3004/register.html, test all four categories and dynamic
   supporting-evidence instructions. Confirm category selection grants no approval,
   then log in and follow the Discount Verification instructions.
2. At http://127.0.0.1:3004/dashboard.html#discount-verification, confirm legacy
   Regular/unverified state, create an application, upload a generated JPEG/PNG,
   preview it, remove/replace draft evidence, submit and withdraw another draft.
3. With a designated synthetic reviewer, open http://127.0.0.1:3004/admin.html and
   choose Passenger Verification. Test counts, filters, pagination, private preview,
   mandatory rejection reason and explicit verified PHT validity dates.
4. Reject and resubmit from the passenger profile; confirm linked history. Approve,
   apply for renewal, reject renewal and confirm the old approval remains valid.
   Revoke with a reason. Confirm expired eligibility is shown at the end boundary.
5. Repeat document/reviewer requests as another passenger and undesignated admin.
   They must be denied. Try a stale revision from two tabs; only one decision wins.
6. Check DevTools for no-store private responses, no document paths/keys/reviewer
   identities in JSON, and authorization headers on image fetches. Close a preview
   and confirm its Blob URL is revoked. Never capture tokens in screenshots.
7. At 360, 390, 768 and 1440 px, check forms, navigation, keyboard focus and no
   horizontal overflow. Preserve all existing calculator/map/history workflows.
8. With verification disabled, confirm Regular registration/login still works and
   both dashboards show an availability message without requesting eligibility data.

No browser, mobile, production database or TiDB verification is implied by unit
tests. No real identity or medical documents may be used during these checks.

## Actual verification for this batch

- Initial focused API/lifecycle/migration/CORS run: 49 passed, 0 failed.
- Focused registration/frontend run: 10 passed, 0 failed.
- Initial safe full suite: 225 tests, 223 passed, 0 failed, 2 intentionally skipped.
- Final review added a current-state document read after the application lock to
  close a draft-removal race. Its regression plus API/service run: 32 passed.
- Final safe `npm.cmd test` after that fix: **226 tests, 224 passed, 0 failed,
  2 intentionally skipped**. RUN_FARE_API_INTEGRATION remained 0 and the optional
  operator RSA-key path was cleared for the subprocess. The repeated full run was
  justified by that security fix; neither run contacted an existing database.
- `node --check` passed for all 27 changed/new JavaScript files, with the changed
  read helper checked again after its final fix.
- `git diff --check` and separate trailing-whitespace checks on all 14 untracked
  files passed. Git's LF/CRLF normalization notices were not whitespace failures.
- Real database checks remain **unverified, pending operator-run provisioning and
  sanitized results**. No database test credentials were supplied to the agent,
  and the live migration harness was not executed during this implementation.
- No browser/mobile inspection was performed. The procedure above is the manual
  acceptance checklist, not claimed evidence.

## File inventory

Created:

- docs/passenger-verification.md
- public/js/admin-eligibility.js
- public/js/eligibility-ui.js
- public/js/eligibility.js
- scripts/provisionEligibilityTest.js
- scripts/verifyEligibilityTest.js
- src/config/eligibility.js
- src/db/provisionEligibilityReviewer.js
- src/routes/eligibilityRoutes.js
- src/services/eligibilityQueries.js
- src/services/passengerRegistration.js
- tests/eligibilityApi.test.js
- tests/eligibilityFrontend.test.js
- tests/eligibilityRegistration.test.js

Modified:

- .env.example
- README.md
- public/admin.html
- public/css/styles.css
- public/dashboard.html
- public/js/admin.js
- public/js/api.js
- public/js/dashboard.js
- public/js/login.js
- public/js/register.js
- public/register.html
- src/app.js
- src/controllers/authController.js
- src/db/migrationRunner.js
- src/middleware/browserOrigin.js
- src/services/eligibilityService.js
- tests/browserOrigin.test.js
- tests/eligibilityMigrations.test.js
- tests/eligibilityService.test.js
- tests/helpers/eligibilityDatabase.js

No dependency/lockfile, original SQL schema, committed migration manifest, fare
calculator/service/controller, Nominatim, OSRM or Leaflet behavior was changed.
