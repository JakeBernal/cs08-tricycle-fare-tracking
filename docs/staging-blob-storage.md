# Batch 3.1B: isolated synthetic staging

CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026

This guide supersedes the storage/runtime steps in `tidb-staging-migrations.md`.
Reuse its privately configured migration/fixture environment and ownership marker.
Never put credentials in Git, chat, public files, command arguments or screenshots.
The operator performs every database/account/configuration action below privately.

## 1. Apply migration 0003

Stop the separate staging web service during schema/fixture maintenance. Never
use the original application database, local app credentials or production TiDB.
In PowerShell at `C:\tricyclefare-frontend`, load your existing private staging
environment (not application `.env`), with `NODE_ENV=test`. Then:

```powershell
$env:NODE_ENV = 'test'
node .\scripts\migrateEligibilityStaging.js --plan
if ($LASTEXITCODE -ne 0) { throw 'Staging plan failed; stop.' }
node .\scripts\migrateEligibilityStaging.js --apply --confirm=trike_v2_staging --confirm-instance=trike-v2-staging
if ($LASTEXITCODE -ne 0) { throw 'Staging migration failed; stop and inspect privately.' }
node .\scripts\migrateEligibilityStaging.js --plan
if ($LASTEXITCODE -ne 0) { throw 'Post-migration verification failed.' }
```

Expected: existing tables verify; version 3 adds `eligibility_storage_quota` and
`eligibility_document_payloads`. Payloads are MEDIUMBLOB, separate from metadata.
The quota singleton is initialized transactionally on first storage use, not by
an untracked migration seed. `schema_migrations_tidb_v1` gains version 3; original
versions 1/2, source manifests and both earlier representation checksums stay
unchanged. The source ledger is never rewritten. No historical records are
inferred, migrated, reset or deleted by applying 0003.

Interrupted DDL: stop web traffic, inspect the sanitized error and rerun the SAME
plan/apply commands. The runner verifies existing DDL before resuming its ledger
checkpoint. Never delete ledger rows, change checksums or drop tables to recover.
CHECK/FK overlap handling for versions 1/2 is unchanged. Version 3 CHECKs do not
reference its FK column. Actual version 3 TiDB execution is operator verification,
not implied by the previously passed version 1/2 compatibility run.

## 2. Essential actual BLOB verification

**This explicitly resets guarded, disposable staging synthetic tables.** Run before
creating reusable browser passwords or collecting new staging fixtures. It does
not drop the database, accounts or ownership marker. Do not run against a website
in use. No previous 15-check troubleshooting run is required.

```powershell
node .\scripts\verifyEligibilityStaging.js --verify --confirm=trike_v2_staging --confirm-instance=trike-v2-staging --reset-synthetic-tables --blob-only
if ($LASTEXITCODE -ne 0) { throw 'BLOB verification failed; share sanitized output only.' }
```

The BLOB service pool uses the already provisioned `PREFIX.v2_fixture` account,
verified against its fixture identity/grants on each checkout. Migration SQL
continues to use `PREFIX.v2_migrator`. Draft removal and retention execute
`DELETE FROM eligibility_document_payloads WHERE document_id = ?`; the migrator
intentionally cannot do that. No grant change is required. Runtime table-level
DELETE remains as documented; never give the migrator DELETE or DROP.

The existing harness now supports real DB BLOBs. It checks migration/legacy
preservation, constraints, concurrent service decisions, generated uniqueness,
private audited reads, renewal preservation, approval rollback, upload/audit
rollback, both capacity boundaries, transactional removal and retention cleanup.
Quota-boundary checks temporarily set the isolated quota row to capacity and
restore it in `finally`; an interrupted test is recovered by rerunning this
guarded synthetic-reset mode. No real identity documents are used.

Full-suite and recovery-only modes remain available; their migration counts and
reset allowlists now include version 3. They retain original safety gates. Only
`--blob-only` uses actual persistent images; other modes use transient images.

Offline checks (no cloud connection):

```powershell
$env:RUN_FARE_API_INTEGRATION = '0'
Remove-Item Env:DB_SERVER_PUBLIC_KEY_PATH -ErrorAction SilentlyContinue
node --test tests/databaseDocumentStorage.test.js tests/syntheticStaging.test.js tests/eligibilityApi.test.js tests/stagingCompatibility.test.js tests/stagingRecovery.test.js tests/stagingConcurrency.test.js tests/eligibilityMigrations.test.js
npm.cmd test
git diff --check
```

## 3. Dedicated runtime account (operator only)

Use the TiDB console's private SQL session, authenticated by you. Replace PREFIX
with the existing instance prefix. Before creating anything, confirm the logical
`v2_app` / prefixed `PREFIX.v2_app` account is absent in the instance's user list.
If it exists, inspect its grants privately and continue only if it is dedicated
to this staging instance; do not recreate/reset it blindly. Its full username
must fit 32 characters. CREATE USER and every GRANT must use the prefixed name.

Only if absent, execute privately with a newly generated test-only password:

```sql
CREATE USER 'PREFIX.v2_app'@'%' IDENTIFIED BY '<new private test-only password, at least 16 characters>';
```

Grant the following exact scopes to this dedicated account (no GRANT OPTION).
The SELECT database pattern escapes underscores. Individual table scopes use
literal unescaped schema/table names. No schema-wide writes or DDL are granted.

```sql
GRANT SELECT ON `trike\_v2\_staging`.* TO 'PREFIX.v2_app'@'%';
GRANT INSERT, UPDATE, DELETE ON `trike_v2_staging`.`users` TO 'PREFIX.v2_app'@'%';
GRANT INSERT, UPDATE, DELETE ON `trike_v2_staging`.`fare_settings` TO 'PREFIX.v2_app'@'%';
GRANT INSERT, UPDATE, DELETE ON `trike_v2_staging`.`route_history` TO 'PREFIX.v2_app'@'%';
GRANT INSERT, UPDATE, DELETE ON `trike_v2_staging`.`fare_calculations` TO 'PREFIX.v2_app'@'%';
GRANT INSERT, UPDATE, DELETE ON `trike_v2_staging`.`activity_logs` TO 'PREFIX.v2_app'@'%';
GRANT INSERT, UPDATE, DELETE ON `trike_v2_staging`.`passenger_eligibility` TO 'PREFIX.v2_app'@'%';
GRANT INSERT, UPDATE, DELETE ON `trike_v2_staging`.`eligibility_applications` TO 'PREFIX.v2_app'@'%';
GRANT INSERT, UPDATE, DELETE ON `trike_v2_staging`.`eligibility_documents` TO 'PREFIX.v2_app'@'%';
GRANT INSERT, UPDATE, DELETE ON `trike_v2_staging`.`eligibility_events` TO 'PREFIX.v2_app'@'%';
GRANT INSERT, UPDATE, DELETE ON `trike_v2_staging`.`eligibility_document_payloads` TO 'PREFIX.v2_app'@'%';
GRANT INSERT, UPDATE ON `trike_v2_staging`.`eligibility_storage_quota` TO 'PREFIX.v2_app'@'%';
SHOW GRANTS FOR 'PREFIX.v2_app'@'%';
```

The application checks these scopes, verified TLS, actual TiDB identity, integrity
settings and the existing ownership marker each time it checks out a connection.
Guard/ledger/reviewer writes and schema CREATE/ALTER/DROP are refused. Runtime
account cannot provision reviewers. Do not deploy the migration or fixture password.

## 4. Synthetic browser identities

First generate the only files permitted by the cloud upload allowlist. Run from
the workspace; outputs go to a new temporary fixture directory, never `public/`.
Existing files are not overwritten. If the directory already contains fixtures,
inspect/reuse those files and their hashes privately instead of regenerating.

```powershell
@'
import sharp from 'sharp';
import {mkdir, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
const directory=path.join(tmpdir(),'trike-synthetic-fixtures');
await mkdir(directory,{recursive:true});
const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="256"><rect width="512" height="256" fill="#1B3264"/><text x="25" y="100" fill="white" font-size="24">SYNTHETIC TEST ONLY</text><text x="25" y="150" fill="white" font-size="20">NO IDENTITY DATA - TRIKE V2</text></svg>');
const hashes=[];
for(const format of ['png','jpeg']){
    const bytes=await sharp(svg).toFormat(format).toBuffer();
    const file=path.join(directory,'synthetic.'+format);
    await writeFile(file,bytes,{flag:'wx'});
    hashes.push(createHash('sha256').update(bytes).digest('hex'));
    console.log('Fixture: '+file);
}
console.log('TRIKE_SYNTHETIC_IMAGE_SHA256='+hashes.join(','));
'@ | node --input-type=module
```

Set the printed comma-separated hashes in the staging web service's private
configuration. Distribute the exact fixture files to invited testers. File edits
or re-encoding change their hashes and are rejected before image decoding. At
most 16 approved hashes can be configured. Do not whitelist any real document.

The BLOB harness leaves synthetic accounts 101/102 (passengers) and 103/104
(admins), with unknown generated passwords. Reviewer 103 is designated by the
controlled fixture provisioning helper; 104 remains undesignated. Before browser
testing, verify these exact synthetic rows privately. You personally assign
fresh test-only password hashes to the selected accounts. No public account or
reviewer creation endpoint is added. Eligibility access requires an existing
email matching `staging<number>@synthetic.test`. Controlled NEW registrations
are now supported through an operator email allowlist and migration 0004; follow
[the registration/activation correction](passenger-activation-staging.md) for
the narrow additional grant, activation rules and exact deployment sequence.

One private hash-generation command per chosen password (PowerShell):

```powershell
$syntheticPassword = Read-Host 'New synthetic-only password (8+ characters, <=72 UTF-8 bytes)' -AsSecureString
$env:TRIKE_SYNTHETIC_PASSWORD = [System.Net.NetworkCredential]::new('', $syntheticPassword).Password
node --input-type=module -e "import bcrypt from 'bcrypt'; console.log(await bcrypt.hash(process.env.TRIKE_SYNTHETIC_PASSWORD,10));"
Remove-Item Env:TRIKE_SYNTHETIC_PASSWORD
Remove-Variable syntheticPassword
```

Keep the printed hash private. In your own authenticated TiDB console, update
only the expected synthetic account, replacing the hash placeholder:

```sql
UPDATE trike_v2_staging.users SET password_hash = '<privately generated bcrypt hash>'
WHERE id = 101 AND email = 'staging101@synthetic.test' AND role = 'passenger';
-- Repeat with a DIFFERENT password/hash for id 103, staging103@synthetic.test, role admin.
```

Require exactly one affected row. Do not alter existing real accounts. Do not
reuse these passwords elsewhere. Subsequent reset verification invalidates these
passwords/fixtures; finish verification before assigning browser credentials.

## 5. Separate Render Free web service (operator configuration only)

Use the existing GitHub repository, reviewed feature branch and a NEW web service;
do not edit the existing production service. Select **Free**, one instance and a
separate `onrender.com` hostname. Disable auto-deploy until your reviewed commit
is pushed by you. Node must satisfy package engines (Node 22.13+ or 24+).
Build: `npm ci --omit=dev`. Start: `node src/server.js`. Health: `/api/health`.
No seed/migration command runs at build or startup. No disk, background worker,
cron, object store, paid tier or keep-alive pinger is needed.

Set these environment variables privately in the NEW service:

| Variable | Value |
| --- | --- |
| NODE_ENV | production |
| HOST | 0.0.0.0 |
| PORT | use Render's provided port |
| TZ | UTC |
| TRIKE_DEPLOYMENT | synthetic-staging |
| DEPLOYMENT_MODE | single-process |
| DEMO_ACCOUNTS_REVIEWED | true, after your synthetic-account review |
| WEB_CONCURRENCY | 1 |
| JWT_SECRET | new random secret, at least 32 characters; staging only |
| JWT_EXPIRES_IN | 1h |
| DB_HOST / TRIKE_STAGING_HOST | gateway01.ap-southeast-1.prod.aws.tidbcloud.com |
| DB_PORT / TRIKE_STAGING_PORT | 4000 |
| DB_NAME / TRIKE_STAGING_DATABASE | trike_v2_staging |
| DB_USER | PREFIX.v2_app |
| DB_PASSWORD | dedicated runtime password |
| DB_SSL | true |
| TRIKE_STAGING_INSTANCE | trike-v2-staging |
| TRIKE_STAGING_PREFIX | existing instance prefix |
| TRIKE_STAGING_MARKER | existing private 64-hex ownership marker |
| TRIKE_STAGING_ACK | synthetic-only-zero-spend |
| TRIKE_SYNTHETIC_IMAGE_SHA256 | exact hashes printed by the synthetic fixture generator above |
| ELIGIBILITY_ENABLED / ELIGIBILITY_SYNTHETIC_ONLY | true |
| ELIGIBILITY_STORAGE_PROVIDER | database |
| CORS_ALLOWED_ORIGINS | empty for same-origin UI |
| NOMINATIM_BASE_URL | `https://nominatim.openstreetmap.org` (synthetic staging default) |
| NOMINATIM_USER_AGENT | identify TRIKE and include an operator contact; defaults to the academic application name/version on synthetic staging |
| OSRM_BASE_URL | `https://router.project-osrm.org` (synthetic staging default) |
| OSRM_USER_AGENT | optional; defaults to the Nominatim identifier |
| EXTERNAL_API_TIMEOUT_MS | positive integer in milliseconds, default `8000` |

Map tiles and active fare settings load independently of geocoding and routing.
Explicit provider URLs take precedence; a failed request is never retried against
another provider. For a failed calculation or save, match `X-Request-ID` to the
server's `runtime_error` record. `fare.geocode` and `fare.route` identify the
provider step; `INVALID_PROVIDER_CONFIG` means the configuration failed validation.
`auth.activation`, `eligibility.recovery` and `fare.eligibility` identify separate
account checks. Share only the sanitized diagnostic fields.

Optional `TRIKE_STAGING_CA`: trusted PEM CA only if needed for your TiDB
certificate chain. Never disable certificate/hostname verification. Do not set
`NODE_TLS_REJECT_UNAUTHORIZED=0`, `DB_SERVER_PUBLIC_KEY_PATH`, local storage root,
migration/fixture users/passwords or raised document limits. Keep existing map
provider settings/attribution; use an operator contact in the Nominatim user agent.
Use only verified proxy IP/CIDRs if configuring TRUST_PROXY, never blanket trust.
Configure TiDB access restrictions for your operator and Render outbound addresses
through your own account. Do not weaken TLS or grant global privileges to fix
connection errors. A failed guard/grant/ledger check must stop verification.

Verify TiDB monthly spending limit is STILL **$0**, disable paid upgrades and
automatic overages, and review Render workspace billing/usage limits yourself.
The 100 MiB payload cap excludes indexes, history and request-unit consumption;
it is not a cloud billing meter. Stop synthetic traffic if free quota is depleted.
No code provisions or upgrades services. See [Render Free limits](https://render.com/docs/free)
and [TiDB Starter spending limits](https://docs.pingcap.com/tidbcloud/manage-serverless-spend-limit/).

## 6. Browser acceptance and retention limits

On the NEW staging hostname, open `/login.html`, sign in as staging101, then use
the passenger Discount Verification section. Create a fresh draft (withdraw a
submitted fixture first if necessary), upload a generated synthetic JPEG/PNG,
preview it, remove it, upload again and submit. Sign in as designated reviewer
staging103: inspect evidence, reject with a reason, verify resubmission, approve
with explicit applicable validity dates, and verify decision history. Confirm
staging104 and another passenger cannot retrieve the image. Inspect the browser
network: binary responses have `private, no-store`; JSON never has payloads,
storage keys, hashes or private reviewer fields. Confirm images survive a normal
web-service restart. Test the existing calculator/map/history without changing
the fare formula/selector. No browser verification is claimed by offline tests.

Limits are fixed: input AND normalized JPEG/PNG <=512 KiB, <=1024 x1024 pixels,
<=2 live documents per application, <=200 payloads and <=100 MiB aggregate bytes,
one active image decode per process. Filenames/signatures/decoded images are
validated; sharp re-encodes without EXIF/GPS/XMP/ICC metadata. Keys are random.
Upload metadata, payload, quota, revision and audit share one transaction;
removal/retention audit and quota decrement also share one transaction. A lost
commit reply cannot cause out-of-transaction payload deletion. Existing eligibility
approval/history and fare records survive payload deletion.

Payload access and approval/submission evidence checks stop at exactly seven days
from upload. Physical cleanup runs at startup, every minute while awake and before
protected requests. **Render Free sleeps: physical deletion may occur after seven
days while the app is asleep/unavailable.** No exact wall-clock deletion guarantee
is possible with this in-process scheduler. This is a synthetic-only limitation;
if exact physical deletion is mandatory, pause staging until an approved free
receiving/scheduling mechanism is confirmed. No paid scheduler is introduced.
The BLOB harness explicitly verifies expired access denial and physical cleanup.

Only the operator and invited testers may possess synthetic account passwords.
Cloud uploads additionally require the exact SHA-256 of an operator-generated
fixture; the acknowledgement/filename alone cannot authorize arbitrary images.
Use generated fixtures exclusively; never advertise public document enrollment.
Real-document collection, production storage, policy approvals and Batch 4
automatic fare discounts remain outside this batch.
