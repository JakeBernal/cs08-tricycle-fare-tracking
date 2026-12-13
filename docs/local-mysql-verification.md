# Operator-run local MySQL verification

CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026

The operator handles authentication, provisioning and private files. The coding
agent needs only sanitized results. Never share passwords, tokens, JSON contents,
SQL dumps, or screenshots of private configuration. No Batch 4 work is included.

## 1. Read-only preflight

Run in your own interactive PowerShell terminal, without a transcript, from the
workspace. These SQL queries make no changes. An administrative MySQL account is
needed to inspect mysql.user. Enter its password only at mysql.exe's prompt.

```powershell
Set-Location C:\tricyclefare-frontend
Get-Service -Name MySQL80 | Select-Object Name,Status
$MySql = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
$AdminUser = Read-Host 'Local MySQL administrator username'
$SavedLoginFile = $env:MYSQL_TEST_LOGIN_FILE
$env:MYSQL_TEST_LOGIN_FILE = Join-Path $env:TEMP ('trike-preflight-' + [guid]::NewGuid().ToString('N') + '.cnf')
try {
    & $MySql --no-defaults --version
    & $MySql --no-defaults --protocol=TCP --host=127.0.0.1 --port=3306 "--user=$AdminUser" --password --table --execute="SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = 'trike_v2_test'; SELECT User,Host FROM mysql.user WHERE User IN ('trike_migrator_v2_test','trike_fixture_v2_test');"
    if ($LASTEXITCODE -ne 0) { throw 'Preflight failed. Stop here.' }
} finally {
    $env:MYSQL_TEST_LOGIN_FILE = $SavedLoginFile
}
```

Proceed only when the service is Running and BOTH SELECT results contain zero
rows. An access-denied result does not establish absence. An account with either
test username at ANY host is a collision. If any row is returned, stop and report
only which target name already exists. Do not drop, alter or reuse it. If the
service is stopped, stop here; no service-start command is included.

## 2. Private provisioning

Run only after the successful empty preflight. This creates the new isolated
database, two 127.0.0.1-only MySQL accounts and a random ownership marker. The
migrator has schema-scoped SELECT/INSERT/UPDATE/CREATE/ALTER/INDEX/REFERENCES;
the fixture account additionally has DELETE/DROP for this disposable schema.
Neither account has global grants or grant authority. No existing application
schema is named or accessed. The MySQL service itself may already listen on
other interfaces; this helper does not change its settings. Connections and
accounts used here are constrained to loopback.

Expect TWO private password prompts in the provisioning helper: first a read-only
collision/partial_revokes probe, then the creation batch. The helper selects an
escaped exact database grant when partial_revokes is OFF, and a literal database
grant when it is ON. This prevents underscores from widening the grant to other
schema names. It does not change partial_revokes or any server setting.

```powershell
$env:NODE_OPTIONS = $null
node .\scripts\provisionEligibilityTest.js --create "--admin=$AdminUser"
if ($LASTEXITCODE -ne 0) { throw 'Provisioning incomplete. Stop; do not rerun blindly.' }
$TestConfig = Read-Host 'Paste the absolute test-config.json path printed above (keep it local)'
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File .\scripts\privateTestAcl.ps1 -Mode Verify -LiteralPath (Split-Path -Parent $TestConfig)
if ($LASTEXITCODE -ne 0) { throw 'Private directory ACL failed. Stop.' }
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File .\scripts\privateTestAcl.ps1 -Mode Verify -LiteralPath $TestConfig
if ($LASTEXITCODE -ne 0) { throw 'Private configuration ACL failed. Stop.' }
```

The script uses supported MySQL 8.0.42 arguments: --no-defaults first, TCP,
explicit loopback host/port/user and bare --password. SQL goes to stdin while
mysql.exe obtains the password from the interactive console. Run in Windows
Terminal/PowerShell with a real interactive console, not an IDE output panel or
noninteractive job. --abort-source-on-error and --no-login-paths are absent.
No --force is used: a batch SQL error stops execution, but earlier DDL remains.
Do not put a password after --password or pipe a password into this command.
MYSQL_TEST_LOGIN_FILE points to an unused file in the new private directory,
preventing the client's usual login-path file from supplying saved credentials.

The helper applies and verifies a protected DACL on the temporary parent BEFORE
generating credentials. Only the current Windows SID and SYSTEM receive full
control. The config file gets its own protected DACL, with inheritance disabled,
and its owner must be the current user. Credential consumers verify both ACLs
before reading. Reparse points and paths outside the dedicated temporary tree
are rejected. Windows administrators can still take ownership using privileged
OS rights; this is not encryption or protection from a compromised login.
The ACL verifier reads metadata only. Do not Get-Content the config for the agent.

Provisioning is not transactional: an authentication/DDL/ACL failure may leave
partial dedicated resources. Stop and inspect locally; no destructive recovery
command is supplied. Protect the temporary folder from automatic cleanup until
verification ends. Account creation and prompting have not been executed by the
coding agent against this MySQL server.

## 3. Actual database integration verification

Use the SAME private PowerShell session, or locally set TestConfig again with
Read-Host. Do not use npm start, .env, application credentials or an application
database. Run this BEFORE creating browser accounts.

```powershell
$env:NODE_OPTIONS = $null
$env:RUN_FARE_API_INTEGRATION = '0'
$env:DB_SERVER_PUBLIC_KEY_PATH = $null
node .\scripts\verifyEligibilityTest.js "--config=$TestConfig" --confirm=trike_v2_test --reset-synthetic-tables
$DbExit = $LASTEXITCODE
Write-Host "Database verification exit code: $DbExit"
if ($DbExit -ne 0) { throw 'Database verification failed. Stop before browser setup.' }
```

The explicit reset flag authorizes resetting the known synthetic tables ONLY
inside this newly provisioned, marker-matched trike_v2_test. The harness never
drops a database or an account. It rejects unknown tables. Do not rerun after
browser testing unless you intend to erase that disposable test history.

The harness tests fresh installation, repeat execution, populated legacy upgrade,
interrupted-DDL recovery after an actual CREATE acknowledgement is lost, controlled
reviewer designation, competing decisions over separate pooled connections,
cross-owner foreign keys, the unique approved-user constraint, self-review denial,
authorized/unauthorized evidence access, rejected renewal preservation, SQL
transaction rollback on an injected audit failure, and unchanged historical
fixture IDs/hashes/fares/routes/settings versions. All fixtures and images are
synthetic. Temporary generated integration images are removed in finally; the
test schema/accounts/config remain under your control. A passing run prints
13 PASS lines and a MySQL-version summary. No TiDB execution is implied.

Share only the PASS lines, summary, exit code and any sanitized failure
stage/code. Review output locally before sharing. No config path or file is
needed by the agent. A failure is not permission to modify an existing database.

## 4. Isolated browser environment

After the database harness succeeds, YOU run the following setup once. It creates
four local TRIKE accounts in the disposable schema, with random passwords stored
only in a separately ACL-protected browser-accounts.json beside your config.
Duplicate account/file names fail; existing passwords are never replaced.
Only browser-reviewer is designated; browser-admin remains undesignated. Both
passengers start regular and unapproved. There is no public provisioning API.

```powershell
node .\scripts\eligibilityBrowserTest.js "--config=$TestConfig" --create-synthetic-accounts --confirm=trike_v2_test
if ($LASTEXITCODE -ne 0) { throw 'Synthetic setup failed. Stop; inspect privately before retrying.' }
$AccountsFile = Join-Path (Split-Path -Parent $TestConfig) 'browser-accounts.json'
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File .\scripts\privateTestAcl.ps1 -Mode Verify -LiteralPath $AccountsFile
if ($LASTEXITCODE -ne 0) { throw 'Account-file ACL failed. Stop.' }
notepad.exe $AccountsFile
Get-NetTCPConnection -State Listen -LocalPort 3004 -ErrorAction SilentlyContinue | Select-Object LocalAddress,LocalPort,OwningProcess
```

Read passwords privately in Notepad; do not send the file or a screenshot.
If port 3004 is occupied, stop and report that condition. Do not kill its process.
Otherwise start the dedicated server in this terminal:

```powershell
node .\scripts\eligibilityBrowserTest.js "--config=$TestConfig" --serve --confirm=trike_v2_test
```

The launcher checks the test marker and applied migrations, uses only the fixture
account, removes inherited database/private-key settings, generates a process-only
JWT secret, enables synthetic-only eligibility, uses private browser-documents
outside Git/public, uses UTC in the server process for stored validity dates,
and binds 127.0.0.1:3004. It imports the server only AFTER
setting the isolated configuration; it does not load .env or run npm prestart.
The usual port 3003 instance is untouched. Ctrl+C stops this instance. A restart
invalidates previous browser sessions; sign in again. Documents/history persist
in this disposable environment. No cleanup of databases/accounts is performed.

Open http://127.0.0.1:3004/login.html in separate browser profiles/private windows
for simultaneous users; sessionStorage is shared among tabs in some navigation
scenarios, so separate profiles give clearer isolation.

- browser-passenger-a@synthetic.test: dashboard.html, Discount Verification.
- browser-passenger-b@synthetic.test: cross-account denial checks.
- browser-reviewer@synthetic.test: admin.html, Passenger Verification.
- browser-admin@synthetic.test: ordinary admin functions; verification access denied.

Manual acceptance checks (record actual outcomes):

1. At /register.html create fresh synthetic Regular, Student, Senior and PWD
   passengers; confirm redirect to login and no verified approval. Use only
   @synthetic.test emails and generated test passwords kept locally.
2. Passenger A creates a Student application, supplies a future synthetic
   enrollment end date, uploads synthetic-evidence.png from the private directory,
   confirms synthetic-only evidence, previews/removes/re-adds it, then submits.
   Try missing evidence and an invalid file; expect clear rejection messages.
3. Designated reviewer filters the queue, opens the evidence and approves with
   explicit test validity dates within the supplied enrollment period. Check
   the passenger's effective eligibility, dates and decision history.
4. Request corrections by rejection with a mandatory reason; resubmit in a new
   attempt. Reject a renewal while an earlier approval is valid: it remains
   effective. Test withdrawal, expiry and revocation with a reason on separate
   synthetic attempts. No universal legal validity period is assumed.
5. Passenger B and the undesignated admin must not access A's document or review
   it. Copy only the document endpoint's numeric ID locally; an authenticated
   GET /api/eligibility/documents/ID/content from those accounts must deny access.
   An authorized reviewer gets Cache-Control: private, no-store, nosniff, sandbox
   CSP, same-origin resource policy and a fixed filename. Check DevTools without
   sharing Authorization headers, JWTs or document bytes.
6. Two reviewer sessions acting on the same revision must produce one accepted
   decision and a stale/conflict response for the other. Check history for one
   decision. Reviewers must not approve their own applications.
7. Check layouts at 360/390/768/1440 pixels, loading/empty/error states, login and
   role redirects. Existing calculator selectors/formula, maps and history should
   remain usable. Batch 4 automatic discounts are not included.

No real documents, production collection, production/TiDB verification or browser
results are claimed. Report setup status, database PASS/FAIL summary, browser
steps actually checked and any sanitized errors. Leave database/account cleanup
for a separately reviewed operator decision.

## Preparation checks performed by the coding agent

Starting checkpoint: feature/passenger-verification at 55e30da, with the existing
uncommitted Batch 3 changes preserved. No administrative authentication, MySQL
connections, private configuration reads or browser launch were performed.

The three focused preparation tests passed, including Windows ACL verification on
a NEW synthetic dummy config and rejection of unsafe targets. The regression
command was npm.cmd test (npm.ps1 was blocked by the existing execution policy):
After the exact-grant security correction, the final regression run reported
230 tests, 228 passed, 2 intentionally skipped, 0 failed. All 12 focused migration
tests passed; the browser environment check passed again after the UTC setting.
Seven changed/new JS files passed node --check; git diff --check and additional
preparation-file whitespace checks passed. No dependencies were
added. Real MySQL and browser results remain pending the operator's commands.

References: MySQL [batch input and password prompting](https://dev.mysql.com/doc/refman/8.0/en/batch-mode.html),
[client options](https://dev.mysql.com/doc/refman/8.0/en/mysql-command-options.html),
[option files](https://dev.mysql.com/doc/refman/8.0/en/option-file-options.html),
and Microsoft [Set-Acl](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/set-acl).
