# Batch 3.1A: operator-run TiDB staging migrations

For migration 0003, transactional BLOB storage and the consolidated Render Free
operator sequence, use [Batch 3.1B](staging-blob-storage.md). Earlier compatibility
results below apply to migrations 0001/0002; version 3 needs its operator-run check.

CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026

Only the separate trike-v2-staging Starter instance is authorized. Keep its
monthly spending limit at $0. No paid feature, billing API, infrastructure,
production data import, BLOB storage, Render deployment or public reviewer
provisioning is included. This is a small bounded verification run, not a load
test; exhausted quotas are a reason to stop, not upgrade. The operator handles
all accounts, authentication, credentials and service settings privately.

## Target and safeguards

- Fixed SQL endpoint: gateway01.ap-southeast-1.prod.aws.tidbcloud.com:4000.
  This shared gateway contains "prod" in its provider-assigned name; the unique
  username prefix selects the INSTANCE. Hostname alone does not isolate it.
  If your instance's Connect panel gives another endpoint, STOP for review.
- Fixed database: trike_v2_staging. This is distinct from the instance display name.
- Require instance acknowledgement, exact prefix/account, a random ownership
  marker, TiDB Serverless 8.5+, strict SQL mode, enforced CHECKs, foreign keys,
  pessimistic transactions, and packet size at least 1 MiB.
- TLS certificate chain AND hostname verification are mandatory. The connected
  socket is checked for encryption, trust and the expected peer hostname.
- No .env loader, app pool, private configuration file reads or account creation
  in either Node CLI. Only the process environment you set below is consumed.
- Migration credentials may have only the listed schema privileges. No DROP,
  DELETE, global administration, wildcard database grants, roles or grant option.
- Fixture credentials additionally require DELETE/DROP ONLY on this database.
  They must never be installed in the application or Render environment.
- Existing local migration config/verification is unchanged. The execution
  engine is shared after each entry point performs its own safety verification.
- Original numbered manifests, compiled DDL, checksums and original SQL are
  unchanged. Staging uses the separately checksummed representation below.

### TiDB 8.5.3 CHECK/FK compatibility, representation v1

The exact conflict is eligibility_applications_fk_0 (user_id -> users.id),
eligibility_applications_fk_1 (reviewed_by -> users.id), and
eligibility_applications_fk_2 ((previous_application_id,user_id) ->
eligibility_applications.(id,user_id)). Each originally ends in ON DELETE RESTRICT.
The approval CHECK reads user_id and reviewed_by:

```sql
CHECK (status <> 'approved' OR
  (reviewed_by IS NOT NULL AND reviewed_by <> user_id
   AND valid_from IS NOT NULL AND valid_until IS NOT NULL))
```

TiDB v8.5.3 HasForeignKeyRefAction rejects any explicit ON DELETE/UPDATE option
on FK columns used by that CHECK, including explicit RESTRICT/NO ACTION. Omitting
the option uses the implicit NO ACTION default, documented as equivalent to
RESTRICT. Representation tidb-8.5-implicit-restrict-v1 removes ONLY ON DELETE
RESTRICT from those three FK clauses. All CHECKs, FK columns/references, generated
columns and unique indexes remain intact. Baseline CASCADE/SET NULL actions and
all other DDL are unchanged. Future source changes require an explicit new
compatibility representation rather than silently extending this frozen version.

The separate ledger schema_migrations_tidb_v1 records versioned names ending in
_tidb_v1 and checksums binding the representation ID, original source checksum
and staging DDL. The previous schema_migrations ledger is validated read-only:
its rows, names and checksums are NEVER rewritten or falsely marked complete.
Existing matching tables can be adopted after full schema verification. Old
recorded-but-missing tables, drift or either ledger's checksum corruption stop
execution before additional DDL. New-ledger interrupted execution also resumes.
Schema inspection accepts only equivalent NO ACTION/RESTRICT metadata for
restrictive DELETE actions and requires restrictive UPDATE actions; it never
normalizes CASCADE/SET NULL into restrictive behavior. The live harness tests
parent DELETE/UPDATE refusal in addition to existing CHECK/FK tests.

This batch does not enable cloud application eligibility. A future staging
runtime must explicitly check the v1 staging ledger; do not change the original
ledger merely to satisfy the current local-only application's schema gate.

Sources: [TiDB v8.5.3 constraint.go](https://github.com/pingcap/tidb/blob/v8.5.3/pkg/table/constraint.go),
[TiDB reference-operation defaults](https://docs.pingcap.com/tidb/stable/foreign-key/).

## 1. Operator-only provisioning

In the console for the NEW instance, verify the instance display name, region,
prefix and $0 spending limit. Restrict network access to your current operator
IP where supported; no Render networking is needed for this batch. Run privately:

```sql
SELECT VERSION(), CURRENT_USER();
SELECT @@foreign_key_checks, @@tidb_txn_mode, @@sql_mode,
       @@max_allowed_packet, @@GLOBAL.tidb_enable_check_constraint;
SELECT SCHEMA_NAME FROM information_schema.SCHEMATA
WHERE SCHEMA_NAME = 'trike_v2_staging';
SELECT User, Host FROM mysql.user
WHERE User IN ('PREFIX.v2_migrator', 'PREFIX.v2_fixture');
SELECT CHAR_LENGTH('PREFIX.v2_migrator') AS migrator_length,
       CHAR_LENGTH('PREFIX.v2_fixture') AS fixture_length;
```

Replace PREFIX with your staging instance prefix before querying accounts.
For a fresh installation, the database/account existence results must be empty,
and both username lengths must be at most 32. If provisioning
previously failed, use the continuation procedure below instead of rerunning the
creation block. If account inspection is denied, confirm existence through your
administrative user-management interface; an access error does not prove absence.

Create two password-authenticated users privately, with logical names
v2_migrator and v2_fixture, each with its own generated password
(at least 16 characters). Use the instance's user-management UI or privately
prepared CREATE USER statements. Do not use root, reuse an app credential, add
roles/global privileges, or place passwords in chat, Git, terminal transcripts
or command-line arguments. TiDB Cloud Starter requires the FULL prefixed username
in CREATE USER, GRANT, SHOW GRANTS and connection settings. Each full username,
including PREFIX and the dot, must be at most 32 characters. The CLI checks this
before connecting. Verify the account host shown in your console;
the examples use '%', with TLS and the instance's network restrictions.

Generate a 64-character random ownership token in your PRIVATE PowerShell session:

```powershell
$env:NODE_OPTIONS = $null
$StagingMarker = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
```

Retain it privately for the guard INSERT and environment prompt below. Do not
share it. In your private SQL console, replace PREFIX and MARKER below with the
staging instance prefix and generated token. No IF NOT EXISTS is intentional:
occupied names must fail. Execute only after the empty preflight above:

```sql
CREATE DATABASE trike_v2_staging
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Run each CREATE USER ONLY after confirming that exact account is absent.
-- Substitute independently generated passwords privately; never use these labels.
CREATE USER 'PREFIX.v2_migrator'@'%' IDENTIFIED BY 'PRIVATE_MIGRATOR_PASSWORD';
CREATE USER 'PREFIX.v2_fixture'@'%' IDENTIFIED BY 'PRIVATE_FIXTURE_PASSWORD';

GRANT SELECT, INSERT, UPDATE, CREATE, ALTER, INDEX, REFERENCES
  ON `trike\_v2\_staging`.* TO 'PREFIX.v2_migrator'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES
  ON `trike\_v2\_staging`.* TO 'PREFIX.v2_fixture'@'%';

CREATE TABLE trike_v2_staging.trike_staging_guard (
  id INT NOT NULL PRIMARY KEY,
  instance_name VARCHAR(64) NOT NULL,
  user_prefix VARCHAR(32) NOT NULL,
  marker CHAR(64) NOT NULL,
  CHECK (id = 1)
) ENGINE=InnoDB;
INSERT INTO trike_v2_staging.trike_staging_guard
  (id, instance_name, user_prefix, marker)
VALUES (1, 'trike-v2-staging', 'PREFIX', 'MARKER');

SHOW GRANTS FOR 'PREFIX.v2_migrator'@'%';
SHOW GRANTS FOR 'PREFIX.v2_fixture'@'%';
```

The backslash-escaped underscores prevent schema wildcard grants. The CLIs
reject unescaped database patterns or extra privileges. The ownership marker is
an accidental-target fence in addition to identity, prefix, TLS and grants; it
is not protection from an administrator deliberately changing the database.
DDL is not transactional: if provisioning partially fails, STOP and inspect
privately. No destructive recovery/account-cleanup commands are supplied.

### Continue safely after ERROR 1470 / partial provisioning

Do not rerun the complete creation block. First verify the staging instance,
prefix, TLS and $0 limit, then run the read-only existence checks above. Account
creation failure does not roll back a preceding CREATE DATABASE.

If the database exists, inspect it privately:

```sql
SHOW CREATE DATABASE trike_v2_staging;
SELECT TABLE_NAME, TABLE_TYPE FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'trike_v2_staging';
```

If trike_staging_guard exists, also run:

```sql
SHOW CREATE TABLE trike_v2_staging.trike_staging_guard;
SELECT id, instance_name, user_prefix, CHAR_LENGTH(marker) AS marker_length
FROM trike_v2_staging.trike_staging_guard;
```

- Database absent: run CREATE DATABASE once. Existing empty database confirmed to
  be from this staging attempt: keep it and skip CREATE DATABASE.
- Each NEW prefixed account absent: create only that account using the statements
  above. Existing account: inspect its SHOW GRANTS, confirm it belongs to this
  staging attempt and retain its password; do not recreate, rename or reset it.
  Apply only missing approved grants after that review. Extra privileges or
  uncertain account ownership require private review before continuing.
- Guard absent in the otherwise empty staging database: create it once and insert
  a new retained marker. Guard exists but is empty: verify its definition, then
  insert the retained/new marker once. Populated guard: retain its existing marker
  and verify instance/prefix/id; the CLI will check its exact value. Never replace
  a populated guard or guess a lost marker.
- Unexpected tables, unreviewed data or inconsistent ownership: stop. If expected
  migration tables already exist with a verified guard, use --plan and the
  documented recovery procedure; do not recreate tables or run fixture resets
  until their contents are explicitly reviewed as disposable synthetic data.

Use the existing retained marker in the environment below. No DROP, broad
IF NOT EXISTS, account ALTER or guard UPDATE is needed for this continuation.

## 2. Private operator environment

Use an interactive PowerShell window without transcription. No configuration file
is needed. These settings affect only this terminal and its child processes:

```powershell
Set-Location C:\tricyclefare-frontend
$env:NODE_OPTIONS = $null
$env:NODE_TLS_REJECT_UNAUTHORIZED = $null
$env:NODE_ENV = 'test'
$env:TRIKE_STAGING_ACK = 'synthetic-only-zero-spend'
$env:TRIKE_STAGING_HOST = 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com'
$env:TRIKE_STAGING_PORT = '4000'
$env:TRIKE_STAGING_DATABASE = 'trike_v2_staging'
$env:TRIKE_STAGING_INSTANCE = 'trike-v2-staging'
$env:TRIKE_STAGING_PREFIX = Read-Host 'Staging instance username prefix'
$env:TRIKE_STAGING_USER = $env:TRIKE_STAGING_PREFIX + '.v2_migrator'
$env:TRIKE_STAGING_FIXTURE_USER = $env:TRIKE_STAGING_PREFIX + '.v2_fixture'

function Set-PrivateStagingValue([string]$Name) {
    $value = Read-Host $Name -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($value)
    try {
        [Environment]::SetEnvironmentVariable($Name,
            [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer), 'Process')
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        $value.Dispose()
    }
}
Set-PrivateStagingValue 'TRIKE_STAGING_PASSWORD'
Set-PrivateStagingValue 'TRIKE_STAGING_FIXTURE_PASSWORD'
$env:TRIKE_STAGING_MARKER = $StagingMarker
# If using a new terminal, enter the SAME retained marker instead:
# Set-PrivateStagingValue 'TRIKE_STAGING_MARKER'
```

Do not print/list these environment variables. NODE_ENV=test applies only to
these operator CLIs; this is not a recommendation to deploy a development server.
Node uses trusted system CA certificates by default. If the verified connection
requires a specific trusted CA, set TRIKE_STAGING_CA privately to its PEM text
(or literal \n-separated text). Never disable TLS verification or use the local
MySQL RSA-key configuration for cloud authentication.

## 3. Read-only plans and explicit writes

No arguments defaults to a read-only plan. --plan is also accepted:

```powershell
node .\scripts\migrateEligibilityStaging.js --plan
if ($LASTEXITCODE -ne 0) { throw 'Staging plan failed. Stop.' }
node .\scripts\verifyEligibilityStaging.js --plan
if ($LASTEXITCODE -ne 0) { throw 'Compatibility plan failed. Stop.' }
```

A plan checks TLS, identity, grants, marker, known tables, schema and ledger.
It does not acquire locks, change settings, write a marker, migrate or seed.

For the ACTUAL compatibility checks, read the reset warning, then run:

```powershell
node .\scripts\verifyEligibilityStaging.js --verify --confirm=trike_v2_staging --confirm-instance=trike-v2-staging --reset-synthetic-tables
if ($LASTEXITCODE -ne 0) { throw 'Actual TiDB verification failed. Stop; inspect sanitized stage/code.' }
```

**This intentionally resets the named synthetic tables inside the marker-owned
staging database several times to test fresh installation, legacy upgrade and
recovery. Run before any staging user testing.** It refuses unknown tables and
never drops a database, account or ownership guard, disables constraints, changes
global settings, or targets production. Concurrent maintenance is excluded by an
advisory lock shared with the migration CLI. If cross-connection exclusion fails,
the harness stops BEFORE resetting fixtures. Do not run other writers against
staging during verification.

A successful harness prints 15 PASS checks and the observed TiDB version:

- Verified TLS, identity, restricted accounts and ownership marker.
- Actual cross-connection advisory lock exclusion/release/transfer.
- Read-only default plan, fresh installation and repeated execution.
- Legacy populated upgrade with original IDs/hashes/fares/settings preserved.
- Real CREATE followed by simulated lost acknowledgement, then ledger recovery.
- CHECK rejection for revision/attempt/date/self-approval violations.
- Two competing real service decisions: one success, one stale conflict.
- User, composite ownership and self-referencing history foreign keys.
- Generated approved-user value and unique effective-approval constraint.
- Authorized synthetic image reads, unauthorized denial and committed audit.
- Renewal preservation and actual rollback on an injected audit-write failure.
- Unchanged original fixture accounts, routes, fares, settings and audit rows.

The generated eight-pixel PNG is held only in memory; no BLOB implementation or
upload destination is introduced. There are at most four database connections
and a tiny synthetic fixture set. The test schema is left populated for review.
The harness never runs as part of npm test and does not read local private files.

After success, verify the separate apply entry point and final read-only state:

```powershell
node .\scripts\migrateEligibilityStaging.js --apply --confirm=trike_v2_staging --confirm-instance=trike-v2-staging
if ($LASTEXITCODE -ne 0) { throw 'Staging apply verification failed. Stop.' }
node .\scripts\migrateEligibilityStaging.js --plan
```

The same apply command performs a fresh migration if the harness is not run,
but that does NOT establish actual compatibility-test success.

## Recovery and results

After the reported CHECK/FK failure, keep the existing database, short prefixed
accounts, guard, marker and private environment. Do not reprovision resources,
edit checksums or drop tables manually. First inspect the resumable plan:

```powershell
node .\scripts\migrateEligibilityStaging.js --plan
if ($LASTEXITCODE -ne 0) { throw 'Partial staging state needs review. Stop.' }
node .\scripts\migrateEligibilityStaging.js --apply --confirm=trike_v2_staging --confirm-instance=trike-v2-staging
if ($LASTEXITCODE -ne 0) { throw 'Compatibility resume failed. Stop.' }
```

This verifies/adopts the partial schema and records the new representation without
updating the original ledger or deleting data. If successful, rerun the existing
synthetic harness to establish actual TiDB behavior:

```powershell
node .\scripts\verifyEligibilityStaging.js --verify --confirm=trike_v2_staging --confirm-instance=trike-v2-staging --reset-synthetic-tables
if ($LASTEXITCODE -ne 0) { throw 'Actual TiDB compatibility verification failed. Stop.' }
```

The explicit harness reset discards only reviewed disposable synthetic tables,
including BOTH ledgers, then exercises fresh/legacy/interrupted installation
using the new representation. It preserves the database, accounts and ownership
guard. It is distinct from the non-destructive resume command above. Do not use
the original local migration CLI on this cloud database.

If DDL is interrupted, do not alter numbered manifests, checksums or ledger rows.
First rerun --plan privately. A valid applying ledger plus matching partial DDL
can be resumed with the same explicit apply command. Schema drift, unknown tables,
changed checksums, failed enforcement or an ownership mismatch require inspection
and review; there is no automatic repair, reset or privilege escalation.
After connection loss, a COMMIT may have succeeded: inspect before retrying an
individual decision. The full harness reset flag is a separate explicit decision
to discard this isolated synthetic test history. Never use it on existing data.

Share only PASS lines, observed TiDB version, CLI exit codes and sanitized failure
stage/code after private review. Never send passwords, marker, username prefix,
environment dumps, TLS material, hashes, SQL rows or configuration contents.
Keep your marker/passwords privately if another run is needed; then clear secrets:

```powershell
$env:TRIKE_STAGING_PASSWORD = $null
$env:TRIKE_STAGING_FIXTURE_PASSWORD = $null
$env:TRIKE_STAGING_MARKER = $null
$StagingMarker = $null
Remove-Item Function:\Set-PrivateStagingValue
```

Closing the private terminal also discards its process environment. No database
or account deletion is included. Keep the fixture password out of any future
web-service configuration. Batch 3.1B BLOB storage and deployment remain pending.

## Implementation verification

Checkpoint: feature/passenger-verification, fa6fe7b, initially clean. Changed only
the local runner's delegation to the extracted execution engine; its target,
privilege and configuration safeguards are unchanged. Added the shared engine,
staging policy/metadata module, migration CLI, operator-only live harness, 14
offline staging tests and this guide. No packages or lockfiles changed.

Initial Batch 3.1A offline checks: npm.cmd test reported 243 tests, 241 passed,
2 intentionally skipped, 0 failed. After the username correction, the affected
staging suite passed 14/14, including 32-character boundary checks for both
accounts. The full suite was not repeated for that correction.
Six JavaScript syntax checks, git diff --check and new-file whitespace checks
passed. Git comparison confirmed the existing migration manifests and schema
compiler are byte-unchanged; golden tests confirm both compiled checksums.
No private operator files/credentials, database connections or cloud services
were accessed. Actual TiDB execution remains pending the operator commands above.

CHECK/FK correction: only the affected offline suites were run, with 31 tests
passed and no failures. New tests cover exact DDL scope, source immutability,
separate ledger checksums, adopting the old partial schema, interrupted v1 DDL,
corrupt histories and restrictive metadata. No full suite or live database run
was performed for this correction.

Interrupted-recovery diagnostics: the previous ERR_ASSERTION output did not name
the failing assertion, so it alone cannot establish the live root cause. The
harness now verifies the compatibility ledger was removed by its explicit reset,
requires the exact injected post-CREATE error, confirms committed table presence
and the v1 applying checkpoint/checksums, then verifies resumed completion and
legacy records against a snapshot taken BEFORE interruption. Fixed RECOVERY_*
identifiers distinguish those failures; assertion values/private details remain
suppressed. Report that identifier if the same operator-run harness fails again.
No migration/ledger checksums or recovery guarantees were relaxed.

Full-versus-standalone isolation correction: recovery now uses newly opened,
TLS/identity/grant/marker-verified migration and fixture sessions, avoiding the
prepared-statement/session state reused across earlier DROP/CREATE scenarios.
The original coordinator holds the maintenance lock continuously while the fresh
worker runs. Autocommit must be ON; no global or session setting is changed.
Read-only statement tracing now restores the exact original execute method,
rather than retaining a bound replacement. Full verification can use five total
connections while the worker and later two-connection service pool are active;
isolated modes use fewer. This corrects harness coupling; it does not prove a
TiDB server defect. No ledger or fixture-integrity assertion is relaxed.

To verify the REMAINING checks independently, use your same private environment:

```powershell
node .\scripts\verifyEligibilityStaging.js --verify --confirm=trike_v2_staging --confirm-instance=trike-v2-staging --reset-synthetic-tables --remaining-only
if ($LASTEXITCODE -ne 0) { throw 'Remaining compatibility checks failed. Share only sanitized diagnostics.' }
```

This preserves all target, TLS, authorization, ownership, maintenance and reset
guards. It resets the disposable synthetic tables and builds required legacy
fixtures plus the migrated schema once, then verifies CHECKs, concurrency, FKs,
generated uniqueness, document authorization/audit, renewal, rollback and history.
It skips the already-passed installation/repeat/legacy-upgrade/recovery scenarios.
The database, accounts and ownership guard remain. It cannot be combined with
--recovery-only. A partial-mode pass is not reported as a complete 15-check pass.

Unclassified recovery errors now include fixed source/schema reason IDs, a safe
error type and valid driver SQLSTATE/errno where available. Arbitrary exception
messages, SQL values, assertion differences and private identifiers are omitted.

For recovery debugging alone, use the SAME private environment and explicit reset:

```powershell
node .\scripts\verifyEligibilityStaging.js --verify --confirm=trike_v2_staging --confirm-instance=trike-v2-staging --reset-synthetic-tables --recovery-only
if ($LASTEXITCODE -ne 0) { throw 'Recovery-only verification failed. Share only sanitized diagnostics.' }
```

This retains verified TLS, exact target/prefix, both restricted-account checks,
ownership marker, maintenance lock, known-table checks and explicit reset consent.
It resets disposable synthetic tables, rebuilds legacy fixtures and tests only
interruption/checkpoint/resume/preservation, skipping the other compatibility
scenarios. Database, accounts and ownership guard remain intact.

RECOVERY_EXPECTED_DDL_FAILURE now reports expected/observed category and safe code,
plus matched/create_succeeded/injected flags. Categories distinguish a database
error, wrapped database error, wrapped injection, other error or no rejection.
The exact original injected object is still required for success. If injected=1
but a database error is observed, a subsequent error masked the synthetic fault;
if matched=1/create_succeeded=0, CREATE itself failed; all flags zero indicates
the injection was never reached. No raw message, SQL, assertion values or cause
details are printed. The earlier identifier alone does not establish which of
these occurred on the operator's server. Eleven directly affected offline tests
passed for this diagnostic/mode update; no live run or full suite was performed.

Sources: TiDB [CHECK metadata](https://docs.pingcap.com/tidbcloud/information-schema-tidb-check-constraints/),
[CHECK enforcement](https://docs.pingcap.com/tidb/stable/constraints/),
[SHOW CREATE TABLE](https://docs.pingcap.com/tidb/stable/sql-statement-show-create-table/),
[database-pattern privileges](https://docs.pingcap.com/tidb/stable/sql-statement-grant-privileges/).

Concurrency-only debugging (same privately configured environment):

```powershell
node .\scripts\verifyEligibilityStaging.js --verify --confirm=trike_v2_staging --confirm-instance=trike-v2-staging --reset-synthetic-tables --concurrency-only
if ($LASTEXITCODE -ne 0) { throw 'Concurrency verification failed. Share only sanitized diagnostics.' }
```

This resets only the guarded staging synthetic tables, rebuilds legacy fixtures,
applies/verifies migrations and provisions the synthetic reviewer before racing
two actual service decisions. All TLS, ownership, grants, maintenance locking,
known-table and explicit-reset safeguards remain. No accounts/database/guard are
dropped. It skips recovery and unrelated compatibility scenarios.

The previous concurrency stage failed at its legacy eligibility precondition:
the harness database facade lacked `execute`, required by `getEligibility`.
Both facade methods now acquire and verify the current pooled session; read
queries release it even on failure. Application transaction/locking/error
handling is unchanged: no deadlock is relabeled as a stale 409 and no ambiguous
commit is retried. Exactly one success and one 409 remain mandatory, followed by
checks for committed approval, the active pointer and exactly one approval audit.
Failure output identifies the phase/assertion and safe outcome status, driver
code, error type, SQLSTATE and errno; SQL, raw messages and account values are
omitted. Actual TiDB concurrency behavior still requires this operator-run check.
