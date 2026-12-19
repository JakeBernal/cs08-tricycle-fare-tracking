# Batch 5 — Fare Reports

CS-08 · ELEC 3 – Node.js · JesseZero2 · December 16, 2026

Target: V2 `feature/passenger-verification`, based on `21cb646`. This is a
private academic review workflow. A discrepancy is **not** a finding of
overcharging, liability, or entitlement to a refund. There is no publication,
penalty, notification service or automated referral. Record an external referral
in feedback only if one actually occurred. A passenger may print or save a
passenger-prepared summary from their own report detail to submit themselves
through the LGU or TODA's official channel. The application does not transmit
anything to the government and the summary states it is not an official finding.
The receiving Lingayen office and official channel are not yet identified.

## Workflow and constraints

- Guests can calculate. An active passenger can save, report one concern per
  saved fare, and use **My Reports** in navigation or on the dashboard.
  Accounts awaiting required verification retain the existing limited access.
- The server locks the owner and fare and verifies route ownership. It copies
  the fare's original applied category, discount, base, addition, subtotal,
  minimum flag, total, distance, endpoints, settings ID and account identity.
  It does not reconstruct missing historical rates from today's settings.
  Amounts are `DECIMAL(10,2)` and compared in integer centavos, actual minus
  estimated. Signed differences, including zero, are valid.
- The immutable snapshot is enforced by the application: the only report
  update changes review fields and revision. The database enforces the amount
  equation, ownership references, declaration and uniqueness. `fare_id` becomes
  null on fare deletion; `source_fare_id` and all report history survive.
  Withdrawing a pending report is final and does not release the one-report key.
- Pending → under review, dismissed or withdrawn. Under review → resolved or
  dismissed. Clarification is passenger-visible feedback that starts or
  continues review, not a separate messaging channel. Terminal states cannot
  be reopened. All administrators can review reports, independently of the
  designated eligibility reviewer list. No self-review. On their own report
  detail, a passenger can choose **Print / save summary** to preview and print a
  summary (reference, status, report type, route, amounts, incident details,
  review timestamps and administrator feedback) for submission to the LGU or
  TODA through its official channel. The summary omits passenger email, internal
  IDs, rate versions and evidence bytes.
- One optional image is submitted atomically with the report. The public
  fictional trip note is a **blank demonstration asset**, never an uploaded
  file. Only that unchanged image or an existing operator-allowlisted synthetic
  fixture is accepted. Never approve real images. MIME, filename, signature,
  dimensions, decode and re-encoding are checked. Private, normalized database
  payloads have a separate quota of 200 images / 100 MiB, 512 KiB and 1024 ×
  1024 per file. Reads require an audited transaction and expire at seven days.
  Cleanup runs while awake and catches up on protected requests after sleep.
  Metadata, reports, free text and audit history remain. Enter fictional details
  only; free text cannot be automatically verified as fictional.

## HTTP contract

Same-origin Bearer authentication throughout. `P` = `/api/reports` (active
passenger, own records); `A` = `/api/admin/reports` (administrator).
No report data is public. Evidence IDs are scoped by report and owner.

| Method and path | Purpose |
| --- | --- |
| `POST P/compare` | `{fare_id,actual_fare}` → exact saved estimate, charge and signed difference; no report written |
| `POST P` | Submit; optional `Idempotency-Key` (16–128 letters, digits, `_` or `-`); returns 201, reference, revision and confirmation |
| `GET P`, `GET A` | Paged results; A also returns unfiltered status counts |
| `GET P/:id`, `GET A/:id` | Snapshot, status, feedback, events and attachment metadata; administrator history includes actors and evidence reads |
| `GET P/:id/evidence/:evidenceId`, `GET A/:id/evidence/:evidenceId` | Private no-store image; access audit commits before bytes are returned |
| `POST P/:id/withdraw` | Withdraw while pending |
| `POST A/:id/review` | `{action,feedback}`; `under_review`, `clarification`, `resolved`, `dismissed` |

Creation accepts `fare_id`, `report_type` (`overcharging`, `discount_not_honored`,
`incorrect_fare`, `other`), `actual_fare` (PHP 0.01–99,999,999.99),
`incident_at` (ISO with offset or PHT local date/time), `description` (10–4,000
characters), `declaration_accepted: true`, optional `incident_location`,
`plate_number`, `body_number` and `evidence` (`filename`, `mime_type`, base64
`data`, `synthetic: true`). Other top-level fields are rejected. Report and
evidence events, activity log, payload and quota commit or roll back together.

List filters: `q` (reference or route; administrator also name/email),
`status`, `type`, `category`, `from`, `until` (inclusive PHT submission dates),
`page`, `page_size` (default 10, maximum 50). Only bounded pagination integers
are interpolated; values use `execute`. Dates are serialized in UTC and displayed
in Asia/Manila. Status changes require the quoted current revision, e.g.
`If-Match: "1"`. Feedback is 5–1,000 characters, optional only for marking under
review. Stale decisions or duplicates return 409. Refresh before retrying any
unconfirmed write.

## Local verification

Use Node 22.13+ or 24+ and the existing dependencies. Leave
`RUN_FARE_API_INTEGRATION` unset. No external database or routing service is
needed. Stop if another service already occupies the browser test port.

```powershell
node --test tests/stagingCompatibility.test.js tests/syntheticStaging.test.js tests/eligibilityMigrations.test.js
node --test tests/fareReports.test.js tests/automaticDiscountFrontend.test.js
node tests/browser/fare-reports.mjs
npm test
git diff --check
```

The browser script launches a temporary Chrome profile and the real app at
`http://127.0.0.1:3003` with `verifiedRuntimePool`, simulated SQL/TLS and
provider responses. It accepts an optional Chrome executable path as argument
one. It does not use a running local database, real accounts or hosted secrets.

## Operator-only release order

These are future steps requiring approval. No runtime process applies DDL
or grants. Do not run fixture resets, seed scripts or destructive verification.

1. Check `git branch --show-current`, `git status --short`, `git diff --check`
   and the tests above. Keep Render auto-deployment off during the cutover.
   Stage only the reviewed Batch 5 files listed below by explicit path
   (`git add -- <paths>`). Review `git diff --cached --stat` and
   `git diff --cached --check`. After authorization, `git commit -m "Add private passenger fare reports and administrator review"` then
   `git push origin feature/passenger-verification`. Do not merge into `main`.
2. In a private operator shell with the existing dedicated staging migration
   environment, run `node scripts/migrateEligibilityStaging.js --plan`.
   Expect verification of 0001–0004 and exactly five creates for 0005 on
   `trike_v2_staging` / `trike-v2-staging`. Stop on any drift, unexpected DDL
   or an already applied draft. Never edit an applied checksum.
3. After approval and a recoverable backup, use
   `node scripts/migrateEligibilityStaging.js --apply --confirm=trike_v2_staging --confirm-instance=trike-v2-staging`.
   Repeat `--plan` and expect verification only. The source checksum is
   `4be7f12985cb92237b592cabcfc44243a6d4a659feebc6c995b5305b18f542ee`;
   `schema_migrations_tidb_v1` version 5 (`fare_reports_tidb_v1`) must be
   applied with five completed steps and checksum
   `1cafb7cfe9548286842be8e88ebf966ae3bd9d46934144285a75b9b40becd87a`.
   The earlier unshipped draft checksum beginning `a7693925` is obsolete.
4. Schedule a maintenance window. **The old wrapper rejects new table grants;
   the new wrapper requires them.** Coordinate the runtime grants below with
   manual deployment. Use the authorized grant administrator, not the web or
   migration identity. Substitute the existing V2 app principal privately for
   `PREFIX.v2_app` and use its existing host. Keep all previous grants, including
   the escaped schema SELECT. No schema-wide writes, DDL, grant option or
   eligibility reviewer writes.

   ```sql
   GRANT INSERT, UPDATE ON `trike_v2_staging`.`fare_reports` TO 'PREFIX.v2_app'@'%';
   GRANT INSERT ON `trike_v2_staging`.`fare_report_events` TO 'PREFIX.v2_app'@'%';
   GRANT INSERT, UPDATE ON `trike_v2_staging`.`fare_report_evidence` TO 'PREFIX.v2_app'@'%';
   GRANT INSERT, DELETE ON `trike_v2_staging`.`fare_report_evidence_payloads` TO 'PREFIX.v2_app'@'%';
   GRANT INSERT, UPDATE ON `trike_v2_staging`.`fare_report_storage_quota` TO 'PREFIX.v2_app'@'%';
   ```

5. Verify grants privately. Manually deploy the reviewed commit to the
   **existing free V2 Render service** using its existing build/start settings,
   synthetic-only policy and TLS runtime account. Keep TiDB zero-spend. No new
   environment variables, disks, paid cron or external services. Check
   `/api/health` and existing authenticated APIs before reopening traffic.
   To roll back, coordinate restoring only the previous runtime grant set with
   redeployment of `21cb646`; leave additive tables, history and ledgers intact.

## Hosted acceptance (approved synthetic records only)

- [ ] Verify health, login, all seven previous admin sections and the new eighth
  **Fare Reports** section. Verify guest calculation and login redirect at `/reports.html`.
- [ ] On `/calculator.html`, exercise Regular and approved Student, PWD and
  Senior Citizen discounts; pending special accounts cannot save or report.
  Save a fare, then check reporting from the breakdown, `/history.html` row
  and saved-fare details.
- [ ] Verify disabled submit before declaration, comparison, invalid inputs,
  successful reference and duplicate protection. Confirm only fictional
  approved images work. Check another passenger cannot list, view, withdraw or
  preview the report. Check private image headers and absence of private keys.
- [ ] On `/reports.html` and `/admin.html` verify PHT dates, filters, pagination,
  status counts, empty results, feedback and loading/error recovery at 360,
  390, 768 and 1440 px. Check keyboard focus and preview close.
- [ ] On separate reports exercise withdrawal, clarification, resolution and
  dismissal. Check confirmations, stale decisions, actor/time history, activity
  logs and separation from eligibility review privileges.
- [ ] With separately approved test changes, verify historical values after
  repricing and fare deletion. Confirm expired evidence becomes unreadable and
  cleanup releases quota without deleting history. Verify spend and service health.

## Change inventory (paths relative to the repository)

New:

```text
docs/batch5-fare-reports.md
public/assets/demo-trip-note.png
public/js/report-workspace.js
public/js/reports.js
public/reports.html
src/db/migrations/0005_fare_reports.json
src/routes/fareReportRoutes.js
src/services/fareReportPolicy.js
src/services/fareReportService.js
tests/browser/fare-reports.mjs
tests/fareReports.test.js
tests/helpers/reportDatabase.js
```

Modified:

```text
public/admin.html
public/calculator.html
public/css/styles.css
public/dashboard.html
public/js/admin.js
public/js/calculator.js
public/js/eligibility-ui.js
public/js/history.js
public/js/navigation.js
public/js/passenger-ui.js
src/app.js
src/db/stagingCompatibilityV1.js
src/db/stagingMigrations.js
src/services/databaseDocumentStorage.js
tests/adminDashboard.test.js
tests/automaticDiscountFrontend.test.js
tests/databaseDocumentStorage.test.js
tests/eligibilityMigrations.test.js
tests/helpers/verifiedRuntimeFixture.js
tests/passengerActivation.test.js
tests/stagingCompatibility.test.js
tests/syntheticStaging.test.js
```
