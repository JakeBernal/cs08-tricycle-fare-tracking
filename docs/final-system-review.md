<!-- CS-08 | ELEC 3 - Node.js | JesseZero2 | December 11, 2026 -->
# Final system review and defense checklist

## Evidence status

Operator-verified milestones supplied for this review, not re-queried here:

- Render: [https://trike-cs08.onrender.com](https://trike-cs08.onrender.com),
  connected to TiDB Cloud Starter with verified TLS.
- Custom Node.js/Express REST API, Nominatim/OSRM integration and a local
  directory of 338 Lingayen entries are implemented.
- 11/11 essential live Postman tests passed; latest automated suite:
  **163 passed, 0 failed, 2 intentionally skipped**.
- Original seed: 40 users, 20 routes, 20 fares and 20 logs inserted (100 total).
- Verified post-seed baseline: 21 admins + 22 passengers = 43 users, 23 routes,
  23 fares, 34 activity logs before subsequent activity, one fare setting.
  These are not current totals after later CRUD registration, saves/deletion,
  logins and legitimate settings version changes.
- All 43 password hashes have bcrypt format. This format audit does not prove
  password strength for every pre-existing account or that exposed secrets were rotated.
- Original seed repeated dry-run: zero additions. The decimal precision issue
  was reproduced offline and fixed with seven-decimal coordinate normalization.
- Sample role browser logins, private encrypted credential retrieval, and an
  original API-generated stored OSRM route map passed.
- Migration completed: 20 dedicated sample routes now use five captured OSRM
  routes across four passenger categories; 20 fares were recalculated and 20
  migration audit logs inserted. The migrated stored route map passed.
- Repeated migration and seeder dry-runs returned zero planned changes.
- CREATE, READ, UPDATE and DELETE were demonstrated across supported resources.
  The additional-kilometer rate changed from PHP 5 to PHP 6, and its calculation
  was verified. PHP 5 was then restored under active settings version **30002**.
  Historical settings/fare values remain preserved with exactly one active setting.
- The public mobile workflow passed before the final visual redesign.
- Premium animated homepage and shared theme cover all ten existing pages;
  responsive local WebP assets and CSS-only animations preserve the TRIKE logo,
  functionality, contributor credits and academic DEMO disclaimer.
- Commits: `40a7173` cloud tooling/verified route migration; `bcf55e9` premium
  homepage/site-wide theme. Local UI approval does not establish deployment of
  the latest theme or formal viewport/performance verification.

This final documentation-only task makes **no local/cloud database connection or
mutation**, runs no seeder/migration, changes no credentials or local `.env`, and
does not stage, commit, push, merge or deploy. The accomplishments above come
from prior implementation/operator evidence, not new live verification here.
Existing screenshots, contributor credits and AI Slop artifacts are preserved.

## Verified route fixture capture

The 338-entry directory contains names, queries and OSM references, not routing
coordinates. Its development notes retain metrics for two previous OSRM checks,
but not complete response fixtures. Existing automated provider fixtures are
explicitly simulated, so they were not presented as verified road data.

A one-time capture used the existing Nominatim and OSRM service factories with
a project-identifying User-Agent. Four sequential Nominatim requests had a
1.5-second minimum interval. Each first result matched the exact directory OSM
object: Lingayen Plaza (way 132917613), Epiphany of the Lord Co-Cathedral
(way 96372869), Pangasinan National High School (way 164824184), and Pangasinan
State University (way 164824188). The service caches were retained. Five paced,
sequential OSRM requests used those actual coordinates; none failed or retried.
Provider access was available for this capture. No database was used.

| Directed demonstration route | Road distance | Estimated duration | LineString points |
| --- | ---: | ---: | ---: |
| Lingayen Plaza → Epiphany of the Lord Co-Cathedral | 0.282 km | 43 s | 12 |
| Epiphany of the Lord Co-Cathedral → Lingayen Plaza | 0.584 km | 84 s | 24 |
| Pangasinan National High School → Lingayen Plaza | 1.766 km | 202 s | 41 |
| Pangasinan State University → Lingayen Plaza | 1.691 km | 192 s | 45 |
| Pangasinan State University → Pangasinan National High School | 0.392 km | 95 s | 20 |

The asymmetric first two routes are separately captured directed road estimates;
geometry was not reversed or fabricated. Each of the five scenarios is reused
for regular, student, senior and PWD: 20 demonstration records, not 20 distinct
roads or actual passenger trips. Three scenarios are below 1 km and provide
minimum-fare examples under the tested DEMO rules; the migration requires at
least one minimum result under the actual referenced settings or it stops.

Raw geocoding and OSRM responses, request URLs and capture timestamps are retained
in `src/db/fixtures/lingayen-osrm-v1.json`, outside the public directory. SHA256:
`2ad5b4867a8c29fcedab9630036014eea5e18b3b9747027a2d97e60555891e4a`.
The shared loader pins this digest and validates the LineStrings. The offline
tests replay every captured response through the existing routing service.
No further network access occurs during migration, seeding or automated tests.

Map data © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/);
routing by OSRM. These are driving-profile estimates, not certified tricycle routes,
current road-access guarantees or actual trips. Review the
[Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/) and
[OSRM policy](https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy)
before any future capture. No public autocomplete, systematic area queries,
parallel requests, repeated uncached requests or paid service is introduced.

## Guarded migration contract

`src/db/migrateCloudRoutes.js` is separate from account provisioning. It imports
the existing strict cloud target/TLS/schema/grant checks but never loads `.env`
or reads/updates password hashes. All 40 dedicated accounts must already match
their exact names, reserved emails and roles. Missing accounts cause a stop.

For each of the 20 numbered passengers, the utility requires exactly one
globally labeled old or upgraded sample route, its exact owner, exactly one
corresponding fare, its unchanged discount category and a recognized creation
event. Legacy coordinates, distance, duration, null geometry and historical
fare amounts must match the original seed contract. Upgraded geometry must
match the retained fixture exactly. Genuine seven-decimal coordinate changes,
changed totals, owners, labels, duplicate pairs or missing records abort.
All 20 pairs are validated before the first write.

The original three API-generated routes cannot match these dedicated labels.
Route IDs, fare IDs, user IDs, foreign-key relationships, creation timestamps,
fare-setting IDs and categories remain unchanged. Amounts are recalculated
using `calculateFare()` and **each fare's existing setting version**, which may
be inactive. Exactly one existing active setting is required and none is changed.

Write mode uses a single TiDB pessimistic transaction, the same first-settings-row
lock used by the settings controller, current locking reads, parameterized values,
owner-constrained updates and affected-row checks. A failure rolls back; the
connection closes on success/failure. There are no deletes, schema operations,
account inserts/updates or password/key generation in the migration.

Each changed pair appends one `CLOUD_SAMPLE_ROUTE_UPGRADED` audit event. The 20
original simulated creation logs remain accurate historical events and are kept.
At execution, migration preserved the baseline users/routes/fares/settings row
counts and **added 20 logs**. The baseline-derived 54 logs (34 + 20) excludes
other activity and is not a measured current total. Subsequent CRUD changed
settings history and may change user/route/fare/log counts. Active setting ID
30002 is a version identifier, not a row count. The operator verified that a
complete rerun plans zero route/fare updates and zero audit inserts. A dropped
commit reply is ambiguous: inspect a fresh dry-run before retrying.

The updated `seed:cloud` uses the same verified scenarios for fresh sample batches.
For the existing legacy batch it intentionally directs the operator to migration
first, without making another set of routes. After migration it recognizes
upgraded pairs and retained creation events; both offline tests and the
operator's repeated cloud dry-run returned zero additions.
Do not run account provisioning to perform this migration. Marker ownership is
a naming convention, not cryptographic proof against manually copied markers.

## Exact PowerShell commands — operator only

The cloud migration has **already completed successfully**. These retained
commands are for separately approved operator review/reuse, not a pending action
or instruction to migrate again. A fresh dry-run should report 20 already-current
pairs and zero writes. Review source and fixture digest first. Use a private
PowerShell console without transcription/screenshots,
the existing restricted application account and temporary cloud-only variables.
No private presentation credentials, keys or JWT secret are needed.

Define this session-only helper; it reads no environment file and logs no secret:

```powershell
Set-Location C:\tricyclefare-frontend
function Invoke-TrikeSampleRouteMigration {
    param([switch]$Write)
    $env:CLOUD_SEED_HOST = 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com'
    $env:CLOUD_SEED_PORT = '4000'
    $env:CLOUD_SEED_DATABASE = 'cs08_fare_tracking_cloud'
    $env:CLOUD_SEED_USER = Read-Host 'Restricted TiDB application username'
    $dbSecret = Read-Host 'Cloud database password' -AsSecureString
    try {
        $env:CLOUD_SEED_PASSWORD = [System.Net.NetworkCredential]::new('', $dbSecret).Password
        if ($Write) {
            npm.cmd run migrate:cloud-routes -- --write --confirm=UPGRADE-CS08-SAMPLE-ROUTES
        } else {
            npm.cmd run migrate:cloud-routes -- --dry-run
        }
        if ($LASTEXITCODE -ne 0) { throw 'Migration stopped; review source/preconditions privately before retrying.' }
    } finally {
        Get-ChildItem Env:CLOUD_SEED_* | Remove-Item
        $dbSecret.Dispose()
        Remove-Variable dbSecret
    }
}
```

Read-only dry-run (does contact the cloud, but performs no inserts, updates,
password generation or exports):

```powershell
Invoke-TrikeSampleRouteMigration
```

Historical first plan: 20 route updates, 20 fare updates, 20 audit inserts,
zero already-current pairs and minimum-fare examples. That migration has been
executed; the current unchanged batch should instead plan zero changes and 20
already-current pairs. Stop and review unexpected differences. A successful
dry-run does not automatically authorize writes.

Only after explicit operator approval, execute:

```powershell
Invoke-TrikeSampleRouteMigration -Write
```

Then repeat `Invoke-TrikeSampleRouteMigration`: expect zero route/fare updates,
zero audit inserts and 20 already-current pairs. Check the ordinary seeder's
read-only `npm.cmd run seed:cloud -- --dry-run` with the same temporary connection
setup and no retention variables: expect zero additions. Never use `npm run seed`
against cloud or the existing local database. Do not weaken TLS or grants to
bypass a guard. The helper removes temporary environment variables afterward.

## Frontend review and manual mobile checks

Source review covered map rendering, stored geometry parsing, passenger/admin
dashboards, calculator, history, responsive CSS and loading/error paths. Existing
behavior already rejects invalid historical geometry and displays an explicit
unavailable message without regenerating a route. Maps use Leaflet, retained
OSM attribution and ResizeObserver resizing. Ownership/role gating and protected
401 session clearing remain in place. The later approved visual-only work adds
an immersive premium homepage and a shared background across the ten pages;
it does not alter backend services, authentication, fare logic or database records.

### Committed UI treatment and image assets

`public/css/home.css` keeps the approved hero, feature cards and journey section;
`public/css/theme.css` shares the decorative Lingayen/tricycle scene using
page-specific CSS variables. About/authentication pages use stronger scenery,
while calculator, history and administration retain restrained backgrounds and
opaque functional panels. Backgrounds cannot intercept pointer events or cover
Leaflet controls. Architecture light/dark mode and existing navigation, IDs,
event hooks, confirmation dialogs and contributor credits are preserved.

The original `public/images/home/hero-premium-bg.png`, `hero-lingayen-bg.png`
and transparent `hero-tricycle.png` remain intact. Delivered premium WebP
variants are 768 px / 35,264 bytes, 1200 px / 67,106 bytes and 1600 px / 98,158
bytes. The homepage picture and shared CSS select responsive local assets rather
than defaulting to the 1.79 MB PNG or duplicating large scenes. Short CSS-only
transform/opacity entrances and hover effects respect reduced motion; forms,
tables, maps and dialogs do not receive moving entrance effects. No new external
image requests, animation framework, continuous loops or frontend dependency was added.

The browser automation inventory reported **browser access host unavailable**.
The operator locally approved the final visual design; the public mobile workflow
was successfully exercised **before** that redesign. Neither establishes formal
rendered verification of the latest theme. The local browser harnesses were not
run in a browser during theme implementation. Offline tests verify logic and
states, not viewport layout, screen readers, measured performance or animation
smoothness. Deployment of the latest theme is not confirmed.

Remaining manual procedure: review the latest local build at
http://localhost:3003 first, then repeat at https://trike-cs08.onrender.com after
separately approved theme deployment. Use existing records; avoid write-based
retesting solely to capture optional screenshots.

1. In DevTools responsive mode set 360, 390, 768, 1024, 1440 and 1920 CSS pixels;
   review all ten pages, especially `/calculator.html`, `/dashboard.html`,
   `/history.html`, `/admin.html`, `/login.html` and `/register.html`, using the
   correct privately retained role. Check no page-level horizontal overflow,
   readable route labels, visible navigation/focus and touch-sized controls.
2. Open the passenger's own sample fare details and route details; verify A/B
   labels, actual location names, road LineString and stored fare breakdown.
   Close/reopen and resize the viewport; ensure the map fits its visible panel.
   In admin, inspect both an upgraded demo record and an original API record.
3. For missing-geometry behavior use the existing **offline browser fixture**
   scenario; do not damage a live row. Expect a clear unavailable message and
   available historical fare values. No straight-line replacement or provider
   regeneration should occur. Block map tiles in DevTools to check tile error
   messaging while retained geometry and record values remain accessible.
4. Throttle the network to observe loading/disabled controls; block `/api/fares`
   or `/api/routes` on reload to check retry/error states. Use an empty-data offline
   fixture for empty states; do not empty a live account. Undo DevTools blocking.
5. Guest `/dashboard.html` and `/admin.html` should redirect to login. Passenger
   admin access and administrator passenger-page navigation must follow role
   routing. Clear/expire the session using browser controls and verify protected
   401 clears the session and requests a new login.
6. Check architecture light/dark mode, keyboard focus, password visibility,
   table actions and dialogs, loading/error messages, reduced-motion behavior,
   background positioning and image requests. Measure performance on a controlled
   device/network before making speed claims; confirm animation smoothness by
   observation. These checks remain pending for the final theme.

## CRUD and authorization defense evidence

The operator already demonstrated CREATE (registration/fare save), READ (history
and stored route details), UPDATE (additional-kilometer rate PHP 5 to PHP 6,
verified calculation and restoration to PHP 5 under version 30002), and DELETE
(disposable owned fare, associated route retained). Historical fare preservation
was verified. No claim is made that every negative/authorization row below has
been exercised live. The 11 essential Postman tests are a separate verified set,
not proof of exhaustive ownership/role/expired-token/input-boundary coverage.

The following table retains exact defense/review cases. Remaining authorization
checks include cross-account fare/profile access, denied unowned deletion,
passenger admin endpoints/settings access, expired/missing tokens and invalid
inputs. Record which were run and the actual HTTP results before claiming full
live coverage. These are **manual live tests**, not actions taken in this task.
Creation, login, save, settings update and deletion can mutate records/logs. Obtain explicit
operator approval and use a separately designated disposable defense account/fare;
never delete the 20 samples or original three routes to demonstrate deletion.
Record HTTP status/result without passwords or Bearer tokens in screenshots.

| Requirement | Exact manual demonstration | Expected result |
| --- | --- | --- |
| Account creation | `/register.html`: approved unique reserved example email, fictional name, private password; confirm password stays frontend-only | `POST /api/auth/register` with name/email/password → 201; passenger only; user information, no token; redirect to login |
| Invalid registration | Blank name, malformed email, password under 8 characters or over 72 UTF-8 bytes; reuse an existing email | 400 for invalid input; 409 for duplicate; no extra user |
| Login | `/login.html` with each existing retained role; wrong password once | `POST /api/auth/login` → 200 with token/user privately, correct landing page; wrong password 401. Successful login adds normal activity |
| Public calculation | Guest `/calculator.html`: Lingayen Plaza → Epiphany of the Lord Co-Cathedral; test regular/student/senior/PWD sequentially, respecting provider pacing | `POST /api/routes/calculate` → 200 with route geometry and actual DEMO breakdown; preview creates no saved fare |
| Fare creation | Approved passenger, Calculate then Save once | `POST /api/fares` → 201 with fare_id, route_id and fare_setting_id; server recomputes route/fare and binds authenticated user |
| Read and ownership | `GET /api/fares`, `GET /api/routes`, `GET /api/fares/:id`, `GET /api/users/:ownId` with passenger token | 200, own history/profile only; no password_hash in API user results |
| Cross-account protection | Passenger A requests passenger B's designated fare via `GET /api/fares/:id`; optionally tries DELETE against that same unowned ID | 404 for inaccessible fare; DELETE rejection changes nothing. `GET /api/users/:otherId` → 403 |
| Admin update | First `GET /api/settings/fares`, note all seven fields and ETag. With separate approval use admin Settings review to submit a legitimate agreed change; REST sends `PUT /api/settings/fares` and quoted `If-Match` version | 200 creates a new version, old version inactive, exactly one active; previously stored fares keep original version/amounts. Stale If-Match → 409; malformed/negative/overprecision values → 400 |
| Fare deletion | With approval, DELETE only the newly saved disposable owned fare via history confirmation or `DELETE /api/fares/:id` | 200, subsequent GET → 404; associated route remains and deletion is audited |
| Role protection | Passenger token requests `GET /api/users`, `GET /api/admin/dashboard`, or `PUT /api/settings/fares` | 403; settings unchanged |
| Missing/expired authorization | Omit/expire token for history/save/admin requests | 401; no protected data or writes |
| Invalid fare input | Unknown discount type, missing/blank origin or destination; malformed fare ID; do not inject fabricated client totals as authoritative | 400; no saved records. Any accepted save uses server-derived totals and authenticated identity |

Source evidence: `authController.js`, `fareController.js`, `routeController.js`,
`userController.js`, `settingsController.js`, route middleware, `auth.js`,
`authorize.js`, `validate.js`. No password reset, public admin registration,
profile editing or user deletion API exists. CRUD is demonstrated across
account creation, fare create/read/delete and settings version updates; this is
not full update/delete support for every entity. Clarify that interpretation if
the instructor requires full CRUD per resource; no unsupported endpoint was added.

## Fare-settings count interpretation

`fare_settings` is versioned configuration, not a trip transaction table. The
existing approved admin update transaction deactivates the current version,
inserts the legitimate replacement and audits the change. It supports genuine
historical versions; fare foreign keys preserve the version used at calculation.
There is no reason to manufacture 19 identical configurations for the defense.
The verified post-seed baseline met the supplied 20-record counts for the other
four tables and exceeded 20 users per role; it is not a fresh current inventory.

**Remaining instructor issue:** if “20 records per main table” literally includes
configuration tables, 20 settings rows have not been demonstrated. The original
baseline contained one row; the later legitimate update/restoration created
history, but its current row count is not freshly audited here. Version 30002
does not prove 30,002 rows. Ask the instructor to
accept the configuration/history distinction, or agree on legitimate historical
scenarios in a separately approved demonstration environment. Do not claim an
exemption or full compliance without that decision. Full official guidelines
were not independently available in this review; technology/full-CRUD acceptance
and any other earlier rubric gaps remain subject to instructor confirmation.

## Credential rotation — operator procedure only

No credentials were read, generated for real accounts, rotated or disclosed by
this task. Use a password manager and a short planned maintenance window; do not
record secret values in transcripts, screenshots, shell command text, SQL query
history, Git or chat. Preserve encrypted presentation files and keys privately.

1. **Prepare:** identify the exact restricted TiDB SQL user and the exact exposed
   application admin ID/email privately. Confirm a backup/recovery route with the
   account owner. Prepare distinct fresh DB, admin and JWT secrets privately.
   Do not run the sample seeder or regenerate the sample accounts/keys.
2. **TiDB app password:** an authorized database operator changes only that SQL
   user's password using the provider-supported user management/`ALTER USER`
   procedure over verified TLS, retaining existing grants. This is a DBA action;
   do not grant account-administration powers to the application user. Coordinate
   immediately with Render `DB_PASSWORD` and later manual `CLOUD_SEED_PASSWORD`
   sessions. Verify a new TLS connection works and the old password fails.
   Do not assume existing sessions were revoked: have the DBA inspect/retire any
   unauthorized sessions as appropriate, without terminating unrelated processes.
   [TiDB ALTER USER reference](https://docs.pingcap.com/tidb/stable/sql-statement-alter-user/).
3. **Exposed application admin password:** there is no reset endpoint. In a
   separately approved operator maintenance action, privately generate a bcrypt
   cost-10 hash of the new password, then parameterize an update of **only**
   `users.password_hash` for the confirmed ID + email + `role='admin'`, requiring
   exactly one affected row in a transaction. Review the exact bound operation
   privately before execution. Keep ID, name, email, role and history unchanged;
   never paste plaintext into SQL or place a hash in documentation. This task
   intentionally does not supply or execute a general-purpose reset utility.
4. **JWT signing secret:** update Render `JWT_SECRET` to an independent strong
   random secret of at least 32 characters and apply together with the new DB
   password. Keep production acknowledgements, verified TLS and existing
   single-process/proxy configuration. Use Render **Save and deploy** for the
   existing build, not merely “Save only” or a plain restart: restart retains
   the deployed environment. Coordinate the transition to avoid overlapping
   old/new authentication configurations. Allow a short maintenance interruption;
   no zero-downtime rotation guarantee is claimed.
   [Render environment variables](https://render.com/docs/configure-environment-variables),
   [restart behavior](https://render.com/docs/deploys#restarting-a-service).
5. **Verify:** `/api/health` returns healthy; new admin password logs in and old
   password returns 401; a pre-rotation JWT returns 401 on a protected endpoint;
   new passenger/admin sessions still work; old DB credentials cannot establish
   a new connection. Do not put passwords/tokens in screenshots. Remove obsolete
   local secret copies through the operator's private retention procedure; do
   not alter `.env` as part of this implementation task.

Changing the admin password alone does **not** invalidate an already-issued JWT:
the current middleware validates the signature/expiry and looks up user identity,
not a password version. Coordinated JWT-secret replacement invalidates every old
token after the old application instance is gone, forcing all users to log in.
Do not keep the exposed secret as a fallback. If the exposed password belongs to
a retained presentation account, update the private password-manager entry and
mark its old encrypted export obsolete; retain the original artifact privately
for provenance rather than treating it as a current credential.

## Git review and suggested commits (not executed)

Existing successful commits are `40a7173` (secure cloud sample seeder and verified
OSRM route migration) and `bcf55e9` (premium animated homepage/site-wide theme).
Do not recreate those commits or rewrite their history. Preserve all untracked
screenshots and privately review any proposed publication for passwords, JWTs,
database credentials, keys or personal information. Existing references are
historical evidence; no new sensitive cloud/login/Postman images are embedded or
linked by this finalization, and no new optional screenshots are required.
Do not use `git add .` or include `.env`, exports or keys.
Suggested documentation-only commands for the operator after manual review:

```powershell
git add -- README.md docs/cloud-sample-data.md docs/final-system-review.md
git diff --cached --check
git diff --cached --stat
git commit -m "docs: record verified cloud milestones and defense procedures"
```

These commands are suggestions only; this task executes none of them. They do not
push or deploy. Screenshots are omitted pending private-data review.

## Final verification

Focused offline command:
`node --test tests/cloudRouteMigration.test.js tests/phase2Frontend.test.js tests/phase3Passenger.test.js tests/phase4Admin.test.js tests/seedCloud.test.js`.
Full suite: `npm test`, with `RUN_FARE_API_INTEGRATION=0`; syntax checks for every
changed/new JavaScript file and `git diff --check`. The prior implementation
results below do not independently certify live TiDB locks/TLS or mobile layout.
The migration and repeated zero-change dry-runs have since been operator verified.

Completed December 11, 2026: focused suite **62 passed, 0 failed**; full suite
**165 tests, 163 passed, 0 failed, 2 intentionally skipped**. All six JavaScript
syntax checks passed (`seedCloud.js`, `cloudSampleRoutes.js`,
`migrateCloudRoutes.js`, `seedCloud.test.js`, `cloudRouteMigration.test.js`,
`tests/helpers/cloudDatabase.js`). `git diff --check` and explicit whitespace
checks of the untracked source/data/documentation passed. The final source,
fixture digest, mutation statements, test changes and documentation were reviewed.

The later site-wide theme regression passed **47 focused tests** and the complete
suite again reported **163 passed, 0 failed, 2 intentionally skipped**;
`git diff --check` passed. All ten pages retained their exact functional markup
apart from the stylesheet link, and the approved `home.css` remained unchanged
during the shared-theme extension. This documentation-only finalization requires
a documentation diff/whitespace review; it does not rerun code tests or claim a
new live, viewport or performance result. Outstanding items remain credential
rotation, expanded live authorization verification, latest-theme viewport and
performance testing/deployment, and instructor fare-settings-count clarification.
