<!-- CS-08 | ELEC 3 - Node.js | JesseZero2 | December 11, 2026 -->
# Safe cloud sample data seeder

> **Completed cloud milestones (operator verified, December 11, 2026):** the
> original seed inserted 100 records; the guarded migration subsequently updated
> 20 sample routes, recalculated 20 fares and inserted 20 migration audit logs.
> Both tools' repeated dry-runs returned zero planned changes. Encrypted
> presentation credentials were retrieved privately, both sample-role logins
> passed and the migrated stored route map was verified. Cloud tooling is
> committed as `40a7173`; no cloud commands are run by this documentation update.
> See [migration evidence and operator procedures](final-system-review.md).

`src/db/seedCloud.js` adapts the development seed's sample structure into a
separate, manual cloud workflow. Implementation and automated tests never
connect to a database. The original `src/db/seed.js`, `npm run seed`, local
environment, contributor credits, screenshots and AI Slop artifacts are preserved.
Do not run either command against the existing local database.

## Evidence and expected results

The operator reports Render deployment at [https://trike-cs08.onrender.com](https://trike-cs08.onrender.com),
TiDB Cloud Starter with verified TLS, 11/11 essential live Postman tests passed,
and the latest automated result of **163 passed, 0 failed, 2 intentionally skipped**.
These are previously verified milestones, not a fresh live audit by this
documentation-only task. The latest premium theme (`bcf55e9`) is locally approved;
its deployment and formal viewport/performance testing are not confirmed.

| Record category | Pre-seed count | Original seed additions | Verified post-seed baseline |
| --- | ---: | ---: | ---: |
| Administrators | 1 | 20 | 21 |
| Passengers | 2 | 20 | 22 |
| Users, total | 3 | 40 | 43 |
| Fare settings | 1 | 0 | 1 |
| Route history | 3 | 20 | 23 |
| Fare calculations | 3 | 20 | 23 |
| Activity logs | 14 | 20 | 34 |

These are the verified baseline counts before subsequent login/CRUD activity,
not current totals. All 43 baseline accounts had bcrypt-formatted hashes;
40 were the dedicated fictional samples. Later registration, fare saves/deletion,
settings changes and audit events may change counts. Migration preserved users,
routes and fare row counts while adding 20 audit logs; 34 + 20 = 54 is only a
baseline-derived expectation before other activity, not a measured current log total.

The live additional-kilometer rate was changed from PHP 5 to PHP 6 and verified,
then restored to PHP 5 under active settings version **30002**. Legitimate
historical versions remain; exactly one setting is active. A version ID does not
indicate a table count. **Twenty fare-setting records have not been demonstrated.**
Instructor clarification is needed on whether this versioned configuration table
falls under the 20-per-main-table rule. Do not create artificial versions to inflate
counts. The complete instructor document was not independently reviewed; full
compliance is not claimed.

## Data and safety design

- Exactly 20 fictional admins and 20 fictional passengers use names beginning
  `CS08-CLOUD-SAMPLE-v1 Fictional` and reserved email addresses
  `trike.cloud.v1.admin01@example.com` through `admin20`, and corresponding
  `passenger01` through `passenger20`. The production guard rejects
  `example.invalid`; `example.com` works with existing auth validation. These
  are fictional accounts, never email delivery targets.
- Each new account receives a unique crypto-generated 32-byte random password
  (43 ASCII characters, within the 72-byte auth limit), hashed with bcrypt cost
  10, matching existing authentication. No existing password is updated.
- The original batch used explicitly SIMULATED routes with synthetic coordinates,
  distances/durations and null geometry, including four zero-distance minimum
  examples. Those were never represented as OSRM measurements. The successful
  migration replaced the 20 sample route contents with five captured OSRM road
  routes, each reused across regular (`none`), student, senior and PWD categories.
  The current reusable seeder uses these same verified fixtures for fresh batches.
  Names, coordinates, distances, estimated durations and LineStrings come from
  the retained capture; no provider request occurs during seeding or migration.
  Demonstration records are not actual passenger trips or certified tricycle routes.
- `calculateFare()` computes amounts with the existing active setting for new
  samples; migration used each associated fare's historical setting version.
  At least one result must equal the minimum fare or the workflow stops; it
  never alters rates to force a demonstration. Historical creation logs remain
  accurate records of the original simulated batch. See the final review for
  the five directed routes, fixture digest and guarded migration contract.
- Exactly one active setting must already exist. Historical fare records are
  checked against their own settings version on rerun and never rewritten.
- Only dedicated `CLOUD_SEED_*` variables configure the connection. Fixed host,
  port and database are required. TLS certificate and hostname verification
  are always enabled using Node's trusted certificate store. There is no
  insecure fallback or local `.env` import. Use Node 22+ as in the application.
- Before any inserts: verify `DATABASE()`, TiDB `VERSION()`, `CURRENT_USER()`,
  restricted schema-scoped grants, InnoDB tables, required column types and
  primary/auto-increment IDs, unique email index and all six expected foreign
  keys. Root and global/schema-administration privileges are rejected.
  Unexpected grants/schema cause a stop; do not grant root privileges to bypass it.
- Parameterized values and code-owned SQL identifiers are used throughout.
  There is no schema initialization, update, delete, truncate or drop workflow.
- One TiDB pessimistic transaction holds the existing active-settings row lock
  before any duplicate checks or inserts. All write-mode reads use `FOR UPDATE`.
  Concurrent copies serialize there; deadlock/timeout/conflict failures roll back
  and require an operator-reviewed rerun. This is mock-tested ordering, not a
  live concurrency certification. Run only one operator copy, preferably while
  fare settings are not being edited.
- Stable account emails/names, global route labels, associated route fares and
  log descriptions identify the v1 batch. Existing matches are checked, reused
  and not updated; missing samples are inserted. Unexpected owner/content,
  duplicate markers or mismatched password format cause rollback. The namespace
  is a convention, not cryptographic ownership proof: manually copying every
  marker can imitate a sample. Review namespace collisions before execution.
- Dry-run is the default. It only performs metadata and data reads in a
  transaction, then rolls back: no insert, password generation, export or
  row lock. Actual writes need both `--write` and the exact confirmation string.
- Errors roll back the transaction and close the connection; success commits
  once and closes it. Raw SQL, driver and filesystem errors are never printed.
  A dropped connection during commit can leave the outcome uncertain; inspect
  a fresh dry-run before retrying. Never infer rollback solely from a lost reply.

## Manual dry-run (contacts the cloud; operator only)

Use a private **PowerShell 7+** console with Node installed. Disable transcripts,
screen recording and CI log capture. Do not paste credentials into command text,
chat, screenshots, Git, Render logs or the repository. Do not set
`NODE_TLS_REJECT_UNAUTHORIZED=0` or preload environment files with `NODE_OPTIONS`.
Use the existing restricted application username, including its TiDB cluster
prefix if required, rather than root. These commands prompt for it privately
and do not read or modify `.env`.

```powershell
Set-Location C:\tricyclefare-frontend
$env:CLOUD_SEED_HOST = 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com'
$env:CLOUD_SEED_PORT = '4000'
$env:CLOUD_SEED_DATABASE = 'cs08_fare_tracking_cloud'
$env:CLOUD_SEED_USER = Read-Host 'Restricted TiDB application username'
$dbSecret = Read-Host 'Cloud database password' -AsSecureString
try {
    $env:CLOUD_SEED_PASSWORD = [System.Net.NetworkCredential]::new('', $dbSecret).Password
    npm.cmd run seed:cloud -- --dry-run
    if ($LASTEXITCODE -ne 0) { throw 'Dry-run stopped; review configuration before proceeding.' }
} finally {
    Get-ChildItem Env:CLOUD_SEED_* | Remove-Item
    $dbSecret.Dispose()
    Remove-Variable dbSecret
}
```

The existing migrated batch has already returned zero planned additions.
Review any future plan against that state, not the historical pre-seed counts.
A dry-run is not approval for seeding and does not test INSERT permission, actual lock behavior,
encrypted-file creation, or a future transaction's exact view of the database.

## Prepare private presentation credential retention

The deployed sample batch already has a retained encrypted export and key.
Preserve those files; do not run this first-time setup to retrieve existing
credentials. Use the retrieval section below with the existing private files.
This setup is retained only for a separately approved future fresh batch.

Do this **before the first write**. Only newly generated passwords can be
retained. Existing passwords cannot be recovered or reset by this workflow.
Without retention, actual writes require `--discard-passwords`; those new
accounts then have unknown, unrecoverable passwords. Prefer retaining just one
admin and one passenger for the presentation, protecting those credentials as
real privileged logins. There is no public/common admin password.

Create a private directory outside every repository and web-served folder,
restrict its Windows ACL, and generate a passphrase-encrypted RSA private key.
The script sees only the public key. Never upload the private key/passphrase.
Use a new directory or filenames if these files already exist; creation is
exclusive and never overwrites them.

```powershell
$privateDir = Join-Path $env:LOCALAPPDATA 'TRIKE-Presentation-Private'
New-Item -ItemType Directory -Path $privateDir -ErrorAction Stop | Out-Null
$operatorSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
icacls.exe $privateDir /inheritance:r /grant:r "*${operatorSid}:(OI)(CI)F" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Private directory ACL setup failed.' }
$env:CLOUD_SEED_KEY_DIRECTORY = $privateDir
$keySecret = Read-Host 'New strong private-key passphrase (retain in password manager)' -AsSecureString
try {
    $env:CLOUD_SEED_KEY_PASSPHRASE = [System.Net.NetworkCredential]::new('', $keySecret).Password
    @'
const { generateKeyPairSync } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 3072 });
const directory = process.env.CLOUD_SEED_KEY_DIRECTORY;
writeFileSync(join(directory, 'presentation-private.pem'), privateKey.export({
  type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc',
  passphrase: process.env.CLOUD_SEED_KEY_PASSPHRASE
}), { flag: 'wx', mode: 0o600 });
writeFileSync(join(directory, 'presentation-public.pem'), publicKey.export({
  type: 'spki', format: 'pem'
}), { flag: 'wx', mode: 0o600 });
'@ | node
    if ($LASTEXITCODE -ne 0) { throw 'Private key preparation failed; inspect the private directory.' }
} finally {
    Remove-Item Env:CLOUD_SEED_KEY_DIRECTORY, Env:CLOUD_SEED_KEY_PASSPHRASE -ErrorAction SilentlyContinue
    $keySecret.Dispose()
    Remove-Variable keySecret
}
```

Verify that only your operator Windows account can access that directory.
The operator must protect Windows files with ACLs; POSIX mode `0600` alone
does not provide Windows ACL isolation.

## Actual seeding — only after manual review and approval

The existing 40-account batch is already provisioned and migrated. The following
is a reusable operator procedure, not an instruction to seed again or regenerate
presentation passwords/keys. Preserve the existing private export and key.

This block performs database writes. It is documentation, not an authorization
to execute it during implementation. Use a fresh export filename on each
attempt. Selected credentials are RSA-OAEP-SHA256 encrypted before file creation,
and the exclusive file is flushed before commit. Export failure rolls back.
A leftover encrypted export after rollback/commit uncertainty is not proof
that accounts exist. Preserve it privately until the outcome is established.

```powershell
Set-Location C:\tricyclefare-frontend
$privateDir = Join-Path $env:LOCALAPPDATA 'TRIKE-Presentation-Private'
$env:CLOUD_SEED_HOST = 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com'
$env:CLOUD_SEED_PORT = '4000'
$env:CLOUD_SEED_DATABASE = 'cs08_fare_tracking_cloud'
$env:CLOUD_SEED_USER = Read-Host 'Restricted TiDB application username'
$env:CLOUD_SEED_RETAIN = 'trike.cloud.v1.admin01@example.com,trike.cloud.v1.passenger01@example.com'
$env:CLOUD_SEED_PUBLIC_KEY = Join-Path $privateDir 'presentation-public.pem'
$env:CLOUD_SEED_CREDENTIAL_FILE = Join-Path $privateDir 'presentation-credentials.encrypted.json'
$dbSecret = Read-Host 'Cloud database password' -AsSecureString
try {
    $env:CLOUD_SEED_PASSWORD = [System.Net.NetworkCredential]::new('', $dbSecret).Password
    npm.cmd run seed:cloud -- --write --confirm=ADD-CS08-CLOUD-SAMPLES
    if ($LASTEXITCODE -ne 0) { throw 'Seeding stopped; inspect with dry-run before retrying.' }
} finally {
    Get-ChildItem Env:CLOUD_SEED_* | Remove-Item
    $dbSecret.Dispose()
    Remove-Variable dbSecret
}
```

For a rerun after confirmed success, retain the original encrypted file and
keys. Use the same connection setup above, **omit all three retention variables**,
and replace the npm invocation with:

```powershell
npm.cmd run seed:cloud -- --write --confirm=ADD-CS08-CLOUD-SAMPLES --discard-passwords
```

Existing accounts keep their passwords. A complete unchanged batch inserts
zero records. If an existing selected email is requested for export, the script
stops because the plaintext is unavailable. Missing samples may be repaired;
any newly generated password discarded during repair cannot be retrieved.

## Retrieve one retained password privately

After a successful commit and a fresh dry-run showing no remaining additions,
use PowerShell 7+ to copy one decrypted password directly to the clipboard.
Do not evaluate `$login` or print its properties. Disable Windows clipboard
history/cloud sync beforehand; paste only into a private password manager or
the intended HTTPS login form. The private-key passphrase is never passed to
the seeder. Keep the encrypted export and encrypted private key privately.

```powershell
$privateDir = Join-Path $env:LOCALAPPDATA 'TRIKE-Presentation-Private'
$email = 'trike.cloud.v1.admin01@example.com' # or passenger01
$keySecret = Read-Host 'Private-key passphrase' -AsSecureString
$rsa = [System.Security.Cryptography.RSA]::Create()
try {
    $phrase = [System.Net.NetworkCredential]::new('', $keySecret).Password
    $pem = [System.IO.File]::ReadAllText((Join-Path $privateDir 'presentation-private.pem'))
    $rsa.ImportFromEncryptedPem($pem, $phrase)
    $export = Get-Content (Join-Path $privateDir 'presentation-credentials.encrypted.json') -Raw | ConvertFrom-Json
    $entry = @($export.accounts | Where-Object email -eq $email)
    if ($entry.Count -ne 1) { throw 'Selected credential is not present.' }
    $bytes = $rsa.Decrypt([Convert]::FromBase64String($entry[0].ciphertext), [System.Security.Cryptography.RSAEncryptionPadding]::OaepSHA256)
    $login = [System.Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json
    Set-Clipboard -Value $login.password
    Read-Host 'Paste privately now; press Enter to clear the clipboard' | Out-Null
} finally {
    Set-Clipboard -Value ''
    if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
    $rsa.Dispose()
    $keySecret.Dispose()
    Remove-Variable phrase, pem, login, bytes, keySecret -ErrorAction SilentlyContinue
}
```

Environment variables and managed-memory strings are temporary, not a secret
vault or guaranteed memory erasure. Close the private console when finished.
Do not share presentation admin access publicly. Retained accounts have normal
application privileges; this change adds no special sample-account restrictions.

## Verification and manual checks

Offline tests: `node --test tests/seedCloud.test.js`; baseline: `npm test`.
Latest December 11, 2026 full-suite result: **165 tests, 163 passed, 0 failed,
2 intentionally skipped**. The earlier combined cloud/migration/frontend focused
run passed 62 tests; the final site-wide frontend focused run passed 47 tests.
JavaScript syntax and whitespace checks passed during implementation. This
documentation-only task does not rerun tests, connect to TiDB or execute either tool.
Do not enable `RUN_FARE_API_INTEGRATION`. Tests use in-memory SQL doubles and
temporary fictional encryption fixtures, never MySQL/TiDB or live providers.
They cover target/grant/schema rejection, read-only planning, generated bcrypt
passwords, category/minimum calculations, foreign-key associations, reruns and
partial repair, collisions, transaction rollback/close, and encrypted export.
These offline tests do not verify a real TLS handshake, live grants/locks,
deployed browser or current counts. The separate successful operator execution
provides cloud/TLS and sample-login evidence; live concurrency/load certification
and credential rotation are not implied.

Completed manual checks include zero-change migration/seeder dry-runs, private
credential retrieval, sample administrator/passenger logins and migrated stored
route-map rendering. For any separately approved future review, use existing
records and compare their verified fixture/category breakdowns; original SIMULATED
creation logs remain historical. Do not change settings, save extra fares or
delete records merely to verify the seed. Login and CRUD activity can change
totals, so do not label the baseline table as the current database inventory.

Presentation credentials remain private and accounts retain ordinary role
permissions. Rotate the restricted TiDB password, previously exposed admin
password and JWT signing secret using the [operator procedure](final-system-review.md#credential-rotation--operator-procedure-only).
No rotation is claimed. Preserve existing encrypted exports and keys privately;
never commit them, embed passwords/tokens in screenshots or publish admin access.

If any guard fails, stop and inspect the intended schema/account configuration;
do not weaken TLS, broaden privileges or rewrite existing data to force success.
