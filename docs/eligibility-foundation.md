<!-- CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026 -->
# Batch 2: eligibility database and security foundation

Starting checkpoint: `feature/passenger-verification`, `a67ab84`, clean tree.
The user-approved branch supersedes the older branch named in AGENTS.md.

## Boundary and activation

This batch adds library/service foundations and a separate operator CLI. No
eligibility HTTP routes, upload endpoints, registration changes, reviewer grants,
fare integration or UI changes are mounted. The production application continues
to use its existing schema and behavior. **Existing discount selection remains
self-declared until the later automatic-discount batch.** This batch does not fix
that live authorization gap by itself.

No migration, seeder, app server or database connection was run for this batch.
No existing account, password, role, fare, settings version or route was changed.
The existing `src/db/schema.sql` and cloud sample tools remain unchanged.

Mutations and private document reads require both an explicitly supplied
`environment: 'development'` or `'test'` and `syntheticOnly: true`. They also reject
the process's production mode. Default construction is disabled. These are trusted
server configuration arguments, never request fields. `synthetic: true` on an
upload is an additional acknowledgement, not a detector of real identity content.
Only generated test images may be used. There is no production storage adapter.

## Schema and invariants

Migrations are numbered declarative JSON manifests. `0001_legacy_baseline.json`
describes the original five tables for fresh installation and verifies existing
tables without modifying their rows or definitions. `0002_eligibility_foundation.json`
adds the five domain tables below. The runner bootstraps `schema_migrations`.

| Table | Relationships and purpose |
| --- | --- |
| passenger_eligibility | User ID primary key; declared category defaults to regular; current and active application pointers; revision |
| eligibility_applications | User, category, status, revision, attempt number, previous same-owner application, reviewer, bounded reason, validity/enrollment/submission/decision timestamps |
| eligibility_documents | Same-owner application FK, random storage key, normalized-image metadata/checksum, readiness, evidence expiry and purge marker; no original filename or ID number |
| eligibility_events | Application, actor, event type, state transition, bounded reason, optional document and UTC timestamp |
| eligibility_reviewers | Explicit reviewer designation, granting user/time, revocation time; empty by default |
| schema_migrations | Version, name, SHA-256 checksum, applying/applied state, completed step count and timestamps |

Roles in `users` remain passenger/admin. The declared category is regular,
student, senior or pwd; regular passengers do not need a discount application.
Applications use draft, submitted, approved, rejected, withdrawn, revoked and
superseded. Expired is a derived eligibility result, not a destructive state update.

A stored generated `approved_user_id` is unique when status is approved. Thus the
database allows at most one approved application per passenger, including an
expired approval awaiting replacement. Composite FKs prevent active/current and
resubmission pointers from referring to another passenger's application. Service
locks serialize application creation and decisions; only one draft/submitted
application is permitted through the service. Active pointers are changed only
inside the corresponding approval/revocation transaction.

Missing eligibility rows resolve to regular/unverified without inserts. There is
no account backfill and no inference from historical discount selections. New
relationships use RESTRICT to preserve decision history. No new cascades into
historical tables are introduced. A future account-erasure procedure requires a
separately approved retention design.

## Migration safety

Entry point: `npm run migrate:eligibility -- --plan`. It does **not** load `.env`,
import the application pool, provision databases/accounts, seed records or run at
application startup. Configuration is exclusively supplied through dedicated
`TRIKE_MIGRATION_*` variables. No production execution mode is implemented.

Required configuration names (no values or secrets are stored here):

| Name | Restriction |
| --- | --- |
| NODE_ENV | development or test |
| TRIKE_MIGRATION_PURPOSE | development or disposable |
| TRIKE_MIGRATION_HOST | literal 127.0.0.1 or ::1 only |
| TRIKE_MIGRATION_PORT | Explicit valid TCP port |
| TRIKE_MIGRATION_DATABASE | `trike_development_<suffix>` or `trike_disposable_<suffix>`, matching purpose; lowercase suffix of 1-32 letters/digits/underscores |
| TRIKE_MIGRATION_USER | Dedicated `trike_migrator_<suffix>` account |
| TRIKE_MIGRATION_PASSWORD | Privately injected; never command-line text, logs or Git |

The current `cs08_fare_tracking`, Member 2 database and cloud database names are
rejected. Do not weaken this guard to run the batch against the working database.
Rehearse compatibility on a separately approved, sanitized populated copy with
an allowed name. Production enablement requires a separate reviewed release plan.

The server's DATABASE(), CURRENT_USER(), version, strict SQL mode and foreign-key
enforcement are checked. Supported minimums are MySQL 8.0.16 and TiDB 8.5. TiDB
CHECK enforcement must already be enabled by an operator. The runner does not
change global integrity settings. MariaDB/older servers are rejected.

SHOW GRANTS must expose only USAGE and dedicated-schema SELECT, INSERT, UPDATE,
CREATE, ALTER, INDEX and REFERENCES privileges. Root, global/schema-external
grants, role grants, ALL PRIVILEGES, DELETE/DROP and grant delegation are rejected.
Use a migration account distinct from the application's restricted runtime account.

`--plan` performs metadata reads only. `--apply --confirm=<exact database name>`
is required for DDL. Run it only after separate approval of the isolated target.
A database advisory lock serializes apply runners. Every existing table is
preflighted before even creating the ledger. The verifier checks required column
types/defaults/nullability/generation, keys, same-schema FK targets/delete rules,
and enforced CHECK expressions. Extra columns/indexes are allowed for additive
compatibility; this is not an exhaustive schema diff or DBA security audit.

Manifests compile to CREATE TABLE IF NOT EXISTS statements only. Applied legacy
tables are verified, not altered. There is no UPDATE/DELETE of application data.
Checksums cover manifest text with CRLF normalized to LF plus compiled DDL, so a
compiler change affecting old statements also fails checksum validation. Published
manifests are immutable. Add a new version for future changes; never edit history.

## Interrupted DDL recovery

MySQL/TiDB DDL must not be treated as transactionally reversible. The ledger marks
a version applying before its first step. After each CREATE or existing-table
verification, the completed step count is recorded. It marks applied only after
all tables pass verification.

1. Stop additional runners and inspect the dedicated target privately. Preserve
   backups and any failed command's context without recording passwords.
2. Run the same immutable manifests with `--plan`. Inspect ledger state and actual
   schema. A CREATE may have succeeded even when its acknowledgement was lost.
3. For an applying version with matching checksum and matching existing tables,
   rerun the same explicitly confirmed apply command. It verifies/reuses those
   tables and creates only missing ones. The progress counter never moves backward.
4. For checksum mismatch, missing recorded tables or schema drift, stop. Restore
   the matching code or obtain a DBA-reviewed forward repair. Never delete ledger
   rows, falsify progress/checksums, drop populated tables or rerun a seed to repair it.
5. For lost final acknowledgement, inspect a fresh plan/history before deciding
   whether anything remains. Keep backups until independent verification succeeds.

No automatic destructive rollback or down migration is provided. Future ALTER
migrations require new verified/resumable step support; they cannot silently be
inserted into this CREATE-only runner.

References: [TiDB DDL transaction behavior](https://docs.pingcap.com/tidb/stable/transaction-overview/),
[TiDB CHECK and FK requirements](https://docs.pingcap.com/tidb/stable/constraints/),
[TiDB advisory locks](https://docs.pingcap.com/tidb/stable/locking-functions/).

## Private storage interface

`createLocalPrivateStore` supplies `put`, `read`, `remove`, `cleanup` and validated
`limits`. A future provider must implement the same private key/byte contract,
including normalization before accepting evidence; no method returns a public URL.
`normalizeImage` can be reused by a future adapter.

The trusted caller supplies an **already provisioned**, absolute private root
outside the repository and outside any ancestor of it. Canonical paths are checked;
symlink/junction roots, replaced directories, linked files and malformed keys are
rejected. Only cryptographically random 32-byte hex keys address objects.
Original filenames are validated then discarded. Objects and pending staging files
live in separate private subdirectories. Exclusive file creation, fsync and rename
avoid exposing partial objects. Unix modes request 0700 directories/0600 files.
Windows ACLs must be provisioned by the operator; POSIX modes do not establish a
Windows access policy. The root must be writable only by the app/test identity.

Initial formats are JPEG and PNG. Extension, MIME and signature must agree. Sharp
validates metadata bounds and fully decodes/re-encodes the pixels; metadata-only
inspection is not considered validation. Animated/multipage inputs are rejected.
Output strips EXIF/GPS/XMP/ICC and is checked again for size/dimensions. No original
bytes are persisted. Malformed input receives generic errors without its contents.

Configurable operational limits default to 5 MiB per image, 4096 pixels per side,
12 million pixels and three documents per application. These are development
resource limits, not legal retention/validity rules. Higher configurable values
have fixed development ceilings. At most two local puts are admitted concurrently;
decoding is time-bounded. Database-locked counts prevent application upload races.

The service holds a shared database advisory storage lock around uploads and
reconciliation, starting its transaction after acquiring that lock. Cleanup takes
the same lock, queries the complete persisted key set, then removes only unreferenced
objects/pending files older than an explicitly supplied grace period (minimum one
minute). Never call adapter cleanup with a guessed/partial key set. Reuse one local
adapter and database per private root; all writers must follow this lock protocol.
No recurring job, scheduler or retention deletion is enabled.

Failed metadata writes remove newly created objects where possible. Unlink failure
leaves an orphan for reconciliation. A lost commit acknowledgement retains the
object because its metadata may have committed; blindly deleting it would risk
destroying valid evidence. Production antivirus/quarantine policy and hosted storage
retention are unresolved; ready means normalized-image validation, not government
authenticity or malware certification.

Approved dependency: sharp, pinned to 0.35.6 with its lockfile. No multipart parser
is added because this batch exposes no upload endpoint. Sharp's default output
[strips metadata](https://sharp.pixelplumbing.com/api-output/); validation also follows
the [OWASP upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

## Authorization and lifecycle services

`createEligibilityService` accepts injected database/storage interfaces. Actor IDs
must come from existing verified authentication when future routes are introduced.
There is no method granting reviewer privileges. Designations require a separately
approved administrative/operator procedure; demo admins are not populated here.

Reviewer checks reload the current users.role and nonrevoked reviewer designation
from the database. Tokens/browser roles confer no designation. Owner/reviewer
checks are repeated inside transactions. Accounts lock in sorted ID order; the
profile and application are locked before mutation. Revisions reject stale actions.
Self-review is rejected both in service authorization and the approval CHECK.

Creation, evidence attachment, submission, approval, rejection, withdrawal,
supersession and revocation append events in the same transaction. Authorized
document-read attempts commit an audit event before any bytes are released. A
failed audit prevents access. Read bytes must match the stored length/checksum.
These events are database-only: no document bytes, storage keys, original filenames
or free-text reasons are published to the existing stdout/file activity logger.
Future HTTP handlers must not log request bodies or serve private root paths.

Rejected/withdrawn attempts remain historical rows. Resubmission links a new draft
to the previous same-owner attempt. Pending/rejected renewal leaves the active
approval untouched. A new approval supersedes the previous one atomically; revoked
approval clears the active pointer. Expiry uses explicit UTC validity bounds with
an exclusive end boundary. No background task is needed to deny expired eligibility.
Student approval cannot exceed the recorded enrollment end or evidence expiry.
Every approval requires explicit dates; no unconfirmed legal duration is assumed.

## Verification and remaining limits

Focused command:

```powershell
node --test tests/eligibilityMigrations.test.js tests/eligibilityStorage.test.js tests/eligibilityService.test.js
```

It uses SQL/metadata doubles and generated colored images in checked temporary
directories. It does not contact MySQL, TiDB, Render, Nominatim or OSRM. The two
existing real write suites must remain disabled with RUN_FARE_API_INTEGRATION=0.

Actual December 13, 2026 results on Node 22.17.0:

- Focused tests: 39 passed after correcting two test assertions. An additional
  checksum-portability case was then included in the full run (40 new tests total).
- `npm.cmd test` ran once with RUN_FARE_API_INTEGRATION=0 and the optional operator
  RSA-key path cleared for that subprocess: **205 tests, 203 passed, 0 failed,
  2 intentionally skipped**.
- `node --check` passed for all 11 new JavaScript files; `git diff --check` passed.
- Approved sharp installation completed; npm reported zero known vulnerabilities
  during its installation audit. This is not a penetration-test result.

No explicitly disposable database was supplied. Actual MySQL/TiDB DDL execution,
metadata normalization, cross-connection locking, native Linux/Render packaging,
Windows production ACLs and crash durability still require isolated/operator
verification. Mock results are not evidence that those live checks passed.

Before real documents: approve privacy ownership/lawful processing, accepted proof,
minor handling, renewal rules, retention including backups, reviewer provisioning,
security monitoring, malware controls and a private hosted provider. Do not collect
diagnoses or unnecessary medical data. Fare-policy sources, complaints, calculator
enforcement and production rollout are reserved for subsequent approved batches.
