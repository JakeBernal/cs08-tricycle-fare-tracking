# TRIKE | CS-08 Tricycle Fare Tracking System

V2 coordinated registration, activation and **Batch 4 automatic discounts**:
[implementation, operator deployment and browser acceptance](docs/batch4-automatic-discounts.md).
Normal registration accepts ordinary names/emails; special accounts need approval.
Hosted documents remain restricted to approved synthetic fixtures. Authenticated
discounts now use current database approval; guest category previews are hypothetical.
This update requires no migration after 0001–0004 and does not deploy itself.

Batch 2 development foundation: [eligibility schema, private synthetic storage,
reviewer authorization and migration recovery](docs/eligibility-foundation.md).
That foundation did not activate verification in the production application or mount eligibility routes.

Batch 3 connects [registration, profile applications and designated-admin review](docs/passenger-verification.md)
behind a disabled-by-default synthetic local-test gate. Batch 4 connects those
approvals to fares in the enabled V2 environment; real document collection remains disabled.

> **December 11, 2026 verified milestone:** the public system runs at
> [trike-cs08.onrender.com](https://trike-cs08.onrender.com) on Render with
> TiDB Cloud Starter and verified TLS. All 11 essential live Postman tests passed;
> the latest automated suite reported **163 passed, 0 failed, 2 intentionally skipped**.
> Cloud seeding, the 20-route OSRM migration, sample-role logins and supported
> CRUD demonstrations succeeded. Counts below are dated baselines, not a fresh
> database inventory after CRUD activity.
>
> Cloud tooling is committed as `40a7173`; the premium homepage and ten-page
> shared theme are committed as `bcf55e9` and locally approved. Deployment of
> that latest theme and formal viewport/performance testing are not confirmed.
> See [safe cloud sample seeding](docs/cloud-sample-data.md) and the
> [final system review](docs/final-system-review.md) for evidence, guarded operator
> commands, credential rotation and remaining instructor clarifications.

## 1. Project title, one-line description and live URL

A responsive web application for estimating tricycle fares from road-route distances, viewing interactive maps, and tracking saved fare calculations. Built with Node.js, Express.js, MySQL, and vanilla JavaScript.

![TRIKE home page](docs/screenshots/frontend/32_final_home_page.png)

| Academic information | Details |
| --- | --- |
| Case study | CS-08 - Tricycle Fare Calculator and Route Information API |
| Course | ELEC 3 - Node.js |
| School | Pangasinan State University |
| Instructor | Carl Gustaf Patrik B. Ferrer |
| Repository | [cs08-tricycle-fare-tracking](https://github.com/JakeBernal/cs08-tricycle-fare-tracking) |
| Development status | Render/TiDB deployment and essential live checks passed; latest premium theme committed and locally approved, deployment unconfirmed |
| Latest test evidence | December 11, 2026: 165 tests, 163 passed, 0 failed, 2 intentionally skipped. Earlier outputs in docs/comparison-integration-tests.txt and docs/test-results.txt remain historical evidence |

> **Academic demonstration only.** Fare rules are administrator-configurable DEMO settings. They are not official LGU or LTFRB fare matrices. Road routes and travel durations are estimates, not certified tricycle routes. TRIKE does not track live vehicles, process payments, or verify discount eligibility.

**Public live URL:** [https://trike-cs08.onrender.com](https://trike-cs08.onrender.com). Local review URL: http://localhost:3003/. Official task title: CS-08 Tricycle Fare Calculator and Route Information API. Existing working title, CS-08 Tricycle Fare Tracking System, is retained.

### Academic compliance status and remaining gaps

- The complete instructor SY 2026-2027 Requirements and Guides was not available among inspected artifacts. This documentation follows the supplied checklist; full rubric verification and instructor acceptance are pending.
- Instructor confirmation is needed for MySQL/custom CSS instead of SQLite/Tailwind, node:test instead of the PIM/PSM document's Jest/Supertest listing if binding, and the secure start-command flag if literal script compliance is mandatory.
- Separately packaged third-party middleware is now mounted: cors enforces explicit API browser-response grants, empty by default (section 6). CommonJS awareness is documented; no working CommonJS subsystem is claimed. The local database authentication helper uses node:path for absolute key paths.
- A retrospective AI Slop comparison is documented in section 14, with original-source hashes, the operator-supplied prompt, screenshots and reproducible offline results. Neither its rounding references nor conclusions constitute instructor approval.
- Render deployment, TiDB verified TLS, 40 dedicated fictional cloud accounts, encrypted presentation credential retrieval and sample-role logins are verified. Outstanding credential rotation, broader authorization verification and the fare-settings record-count interpretation remain open; these milestones do not establish complete production hardening or instructor acceptance.
- Full black-box endpoint coverage beyond the 11 essential Postman checks, exhaustive callback/health-Promise branch tests, real isolated database concurrency/write integration, and formal latest-theme browser/mobile/screen-reader evidence remain incomplete. Two write-based suites stay intentionally skipped.
- Final individual contribution attribution needs team confirmation. Existing screenshots retain their historical context; review any unpublished evidence for credentials, tokens or personal data before public release. Latest-theme deployment, formal viewport/performance testing and a complete live authorization matrix remain unverified.

## 2. Problem statement, objectives and intended users

Commuters may have difficulty estimating travel distances and expected fares before taking a tricycle. TRIKE provides a transparent fare estimate using Philippine location search, road-network routing and database-backed fare rules. Guests can calculate an estimate without registering; passengers can save and manage personal fare records; administrators can review system records and maintain fare settings.

### Objectives

- Search Philippine locations using Nominatim and estimate road distance using OSRM.
- Display origin and destination markers and route geometry through Leaflet.
- Calculate itemized estimates with configurable base fare, included distance, per-kilometer charge, discounts and minimum fare.
- Persist users, fare-setting versions, routes, fare calculations and activity logs in MySQL.
- Implement a role-protected REST API and responsive web interface.
- Demonstrate Node.js programming concepts, external APIs, testing and collaborative Git development.

Guests explore public information and estimates; passengers save and review their own records; administrators inspect system data and maintain versioned rules.

## 3. Features with screenshots

| Guest | Passenger | Administrator |
| --- | --- | --- |
| Home, About, Architecture and Fare Rates | Public information and calculator | System-wide dashboard and statistics |
| Calculate a route and estimated fare | Register, log in and log out | Role-protected account access |
| View route map and fare breakdown | Personal dashboard and read-only profile | Read-only user directory |
| Register or log in | Save, search, filter, view and delete own fare records | Review fare and route histories across users |
| | View stored route maps | Update versioned fare rules and review activity logs |

Deleting a fare does not delete its associated route history. Existing fare records retain the amounts and settings version originally used, even after an administrator changes active rates. Administrator records and statistics are not payment or revenue records.

### Local calculator suggestions

Starting Point and Destination offer a local directory of **338 entries**, including
all 32 barangays and 43 schools, colleges and universities. On December 11, 2026,
the original 42-entry directory was expanded using named OpenStreetMap objects
filtered against a NAMRIA/PSA/OCHA-derived Lingayen administrative polygon.
The 332 OSM entries preserve exact `name` tags and individual object source URLs;
six barangays retain their original [PSA PSGC references](https://psa.gov.ph/classification/psgc/barangays/0105522000).
Map directory data © OpenStreetMap contributors, available under the
[Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
See [directory sources, limitations and live check evidence](public/data/README.md).

- The calculator loads the local JSON once per page instance using a same-origin
  request. Typing does not call Nominatim, OSRM, or the calculation/save APIs.
- Suggestions match case-insensitive names, full search queries, and aliases.
  Exact and prefix matches take priority over substring and typo matches.
  Typo matching is limited to queries of 5-48 normalized characters: one edit
  for 5-8 characters, up to two for longer queries, including adjacent swaps.
  At most six suggestions are shown.
- Use Up/Down then Enter to select, Escape to dismiss, or mouse/touch selection.
  Enter without an active suggestion retains the normal calculation workflow.
  Selection fills the complete searchQuery; editing or Reset clears selection.
- These are directory names, not GPS fixes or verified routing results. Only four
  entries have geocodingVerified: true following representative live tests;
  the other 334 remain unverified. The dataset has no coordinates.
  Source accuracy, current names, access, and actual provider matches are not
  guaranteed. The existing explicit Calculate Fare and Save Fare workflows
  remain responsible for backend geocoding, routing and authoritative fares.
- Manual entry remains available for unlisted locations throughout the
  Philippines. If loading or validation fails, suggestions are unavailable and
  manual calculations remain functional. Failed loads are not retried on typing.

Offline checks: node --test tests/localLocations.test.js. For manual checks,
open http://localhost:3003/calculator.html, test keyboard and touch selection,
edit a selected location, Reset, and try an unlisted location. In DevTools,
confirm a single local dataset request and no calculation/provider requests
while typing; block /data/lingayen-locations.json and reload to check fallback.
Check layouts at 360, 390, 768 and 1440 pixels. Do not submit real provider
requests or save test records as part of automated verification.

### Ten website pages

Express serves the frontend from `public/`. Use the actual HTML paths below.

| Page | URL | Purpose |
| --- | --- | --- |
| Home | `/` or `/index.html` | Introduction and navigation |
| Login | `/login.html` | Passenger and administrator authentication |
| Register | `/register.html` | New passenger account |
| Fare Calculator | `/calculator.html` | Route map, estimate breakdown and authenticated saving |
| My Account | `/dashboard.html` | Passenger summary and profile |
| History | `/history.html` | Personal saved fares and route records |
| Administration | `/admin.html` | Users, statistics, fare/route records, settings and logs |
| About | `/about.html` | Project purpose and limitations |
| Fare Rates | `/fare-rates.html` | Current active DEMO fare rules |
| Architecture | `/architecture.html` | Application components and data flow |

### Premium homepage and shared visual theme

Commit `bcf55e9` adds an immersive Lingayen hero, authentication-aware feature
links and a three-step journey section. `public/css/home.css` preserves the
approved homepage; `public/css/theme.css` supplies a shared decorative background
and page-specific intensity across the other existing pages. Forms, records,
administrative panels and dialogs retain solid surfaces; decorative layers stay
behind content and cannot intercept pointer events. The TRIKE logo, navigation,
functionality, academic DEMO disclaimer and contributor credits are preserved.

Original assets remain intact in `public/images/home/`: `hero-premium-bg.png`,
`hero-lingayen-bg.png` and transparent `hero-tricycle.png`. Responsive WebP
variants are local. The premium background variants are 768 px / 35,264 bytes,
1200 px / 67,106 bytes and 1600 px / 98,158 bytes; the 1.79 MB original PNG is
not the default delivered background. The homepage uses a responsive picture;
other pages select one CSS background variant for the viewport, avoiding a second
large hero scene on the homepage. CSS-only entrances and hover transitions use
short transform/opacity effects and respect `prefers-reduced-motion`; there are
no animation libraries, continuous background animations or new dependencies.

The operator approved the local visual design. The public mobile workflow passed
before this final redesign; that evidence does not verify the latest theme.
Browser automation reported its access host unavailable during theme work.
Formal checks at 360, 390, 768, 1024, 1440 and 1920 px, screen-reader review,
measured performance and animation smoothness remain pending. No latest-theme
deployment is claimed. Existing UI screenshots below show earlier designs.

### Screenshot evidence

| Evidence | Screenshot |
| --- | --- |
| Database health | [Database verification](docs/screenshots/frontend/43_database_health_check.png) |
| Node.js compatibility | [Engine verification](docs/screenshots/frontend/44_node_compatibility_verification.png) |
| Location autocomplete | [Local suggestions](docs/screenshots/frontend/45_location_autocomplete.png) |
| Manual location input | [Manual entry](docs/screenshots/frontend/46_autocomplete_manual_input.png) |
| Autocomplete route | [Route calculation](docs/screenshots/frontend/47_autocomplete_route_calculation.png) |
| Mobile calculator | [Mobile calculator](docs/screenshots/frontend/48_autocomplete_mobile.png) |
| Mobile map | [Mobile map](docs/screenshots/frontend/49_autocomplete_mobile_map.png) |
| Historical autocomplete tests | [Test results](docs/screenshots/frontend/50_autocomplete_test_results.png) |

### Screenshots

63 frontend evidence files were counted on December 10, 2026, including the latest database audit, system architecture, authentication tests and database connection evidence. See the complete frontend screenshots folder.

| Evidence | Screenshot |
| --- | --- |
| Login | [Login page](docs/screenshots/frontend/02_login_page.png) |
| Registration | [Register page](docs/screenshots/frontend/03_register_page.png) |
| Route map | [Calculator](docs/screenshots/frontend/05_calculator_desktop.png) |
| Save fare | [Successful save](docs/screenshots/frontend/08_successful_fare_save.png) |
| Passenger dashboard | [Dashboard](docs/screenshots/frontend/12_passenger_dashboard.png) |
| Personal fare history | [History](docs/screenshots/frontend/13_fare_history.png) |
| Stored route | [Saved route map](docs/screenshots/frontend/15_saved_route_map.png) |
| Administrator | [Admin dashboard](docs/screenshots/frontend/21_admin_dashboard.png) |
| Mobile layout | [Mobile view](docs/screenshots/frontend/27_admin_mobile.png) |
| Architecture | [System architecture](docs/screenshots/frontend/31_system_architecture.png) |
| Delete fare | [Deletion test](docs/screenshots/frontend/34_fare_deletion_test.png) |
| Update rates | [Settings update](docs/screenshots/frontend/35_admin_settings_update.png) |
| Public rates | [Updated rates](docs/screenshots/frontend/36_updated_fare_rates.png) |
| Restore rates | [Restored settings](docs/screenshots/frontend/38_restored_fare_settings.png) |
| Preserve old fare | [Historical fare verification](docs/screenshots/frontend/39_historical_fare_verification.png) |
| Security tests | [Test results](docs/screenshots/frontend/40_security_tests.png) |
| Dependency audit | [Audit result](docs/screenshots/frontend/41_dependency_audit.png) |
| Server health | [Health check](docs/screenshots/frontend/42_final_health_check.png) |
| Architecture light mode | [Light mode](docs/screenshots/frontend/52_architecture_light_mode.png) |
| Architecture dark mode | [Dark mode](docs/screenshots/frontend/53_architecture_dark_mode.png) |
| Architecture mobile | [Mobile layout](docs/screenshots/frontend/54_architecture_mobile.png) |
| Standalone architecture | [Repository documentation](docs/screenshots/frontend/55_architecture_standalone.png) |
| Final authentication tests | [Test results](docs/screenshots/frontend/56_final_authentication_tests.png) |
| RSA database connection | [Database health](docs/screenshots/frontend/57_rsa_database_connection.png) |
| AI Slop desktop comparison | [Desktop](docs/screenshots/frontend/58_ai_slop_comparison_desktop.png) |
| AI Slop mobile comparison | [Mobile](docs/screenshots/frontend/59_ai_slop_comparison_mobile.png) |
| Comparative test results | [Test results](docs/screenshots/frontend/60_ai_slop_comparison_test_results.png) |
| Standalone comparison | [Documentation](docs/screenshots/frontend/61_ai_slop_comparison_standalone.png) |

Screenshot references are historical evidence, not proof of the current theme or
current database totals. New cloud/login/Postman screenshots are not embedded or
linked here without a completed private-data review. Do not publish images
containing passwords, JWTs, database credentials, keys or personal information.
No additional optional screenshots are required to complete this documentation.

Database audit: [51_database_compliance_audit.png](docs/screenshots/frontend/51_database_compliance_audit.png). Earlier screenshots preserve their original local verification state; the architecture screenshot predates this enhancement.

## 4. Technology stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js 22.13+ within the 22.x release line recommended for full development (including ESLint 10); tested version 22.17.0 |
| Backend | Express.js, JavaScript ES Modules |
| Database | MySQL, `mysql2/promise` |
| Frontend | HTML5, CSS3, vanilla JavaScript |
| Authentication | `bcrypt` and `jsonwebtoken` |
| Maps | Leaflet 1.9.4 and OpenStreetMap tiles |
| Geocoding and routing | Nominatim and OSRM |
| External HTTP | Built-in `fetch()` and `AbortSignal.timeout()` |
| Tests | `node:test` and `node:assert/strict` |
| Other declared packages | `cors` (runtime dependency); `eslint` 10 (development dependency). See [`package.json`](package.json) for declared versions and [`package-lock.json`](package-lock.json) for locked versions. |
| Version control | Git and GitHub |

**Unconfirmed technology deviations:** MySQL and custom CSS differ from the initial SQLite/Tailwind CSS listing. The local PIM/PSM document also names Jest/Supertest, while actual tests use node:test. Instructor acceptance remains unconfirmed. The installed cors dependency is mounted with the restrictive policy documented in section 6.

## 5. System architecture

The Express application serves both static frontend pages and JSON APIs. Controllers and services perform validation, authentication, routing, fare calculation and database operations. See the [architecture page source](public/architecture.html) or open `/architecture.html` on the running server.

```mermaid
flowchart LR
    U[Guest / Passenger / Admin] --> FE[Browser UI and Leaflet]
    FE -->|HTTP JSON / Bearer JWT| API[Express REST API]
    API --> MW[Security and validation middleware]
    MW --> SVC[Controllers and services]
    SVC --> DB[(MySQL)]
    SVC --> NOM[Nominatim geocoding]
    SVC --> OSRM[OSRM routing]
    FE --> TILES[OpenStreetMap tiles]
```

The browser requests map tiles directly. Location search and route calculation requests are sent through the backend, which handles request pacing, caching, timeouts and upstream failures. A calculation preview does not create a saved fare. An authenticated save recalculates the fare on the server and writes the route, fare and activity within a transaction.

The [standalone copy](docs/architecture.html) opens from the repository without Express. The [public architecture page](public/architecture.html) keeps website navigation. Both document status/color legends, users, hosting, frontend/local JSON, backend, all five tables, external APIs, directions, a build/deployment pipeline and three workflows. CSS-only System/Light/Dark controls are available. Live means working locally, not public deployment. Local autocomplete filters 42 places without provider calls while typing.

## 6. Course topics map

These examples were verified in the actual source, not added as artificial demonstrations. Source wiring does not prove every branch was executed in this documentation task. The complete SY 2026-2027 Requirements and Guides was not available among inspected artifacts; this assessment follows the supplied task checklist and does not claim instructor certification.

| Topic | Exact filename and function | Working evidence / gap |
| --- | --- | --- |
| Variables/constants, types, operators | [fareService.js](src/services/fareService.js): calculateFare, readSetting, roundMoney | const settings/numbers/booleans/strings, conversion, arithmetic, comparison. |
| Conditionals, loops, arrays, objects | [fareService.js](src/services/fareService.js): calculateFare; [validate.js](src/middleware/validate.js): validateFareSettings | if, for-of, discountTypes array, discountRates and breakdown objects. |
| Functions, parameters, returns, arrows | [fareService.js](src/services/fareService.js): calculateFare(distanceKm, settings, discountType), roundMoney | Default argument, returned fare object and arrow rounding helper. |
| String methods | [authController.js](src/controllers/authController.js): register, login | trim/toLowerCase normalize actual submitted names/emails. |
| Array and object methods | [adminController.js](src/controllers/adminController.js): getDashboard; [local-locations.js](public/js/local-locations.js): matchLocations | filter/reduce of real query results; map/sort/slice of directory matches. |
| Built-in object methods | [admin-data.js](public/js/admin-data.js): dashboardData; [fare-view.js](public/js/fare-view.js): changedValues | Object.entries/Object.fromEntries normalize dashboard stats; Object.keys identifies changed saved/preview values. |
| Callbacks and EventEmitter | [eventBus.js](src/utils/eventBus.js): publishActivity, recordAccountActivity | on(activity, writeActivityLog) is wired to real account, fare and settings events. |
| Node.js callback API | [fileLogger.js](src/utils/fileLogger.js): writeActivityLog | node:fs mkdir and appendFile callbacks are actual development logging. Production deliberately uses stdout. |
| Synchronous helpers | [fareService.js](src/services/fareService.js): readSetting, roundMoney, calculateFare | Validation and fare computation return synchronously. |
| Asynchronous work | [nominatimService.js](src/services/nominatimService.js): createNominatimService / performSearch; [osrmService.js](src/services/osrmService.js): createOSRMService / performRoute | Actual fetch, result parsing, timeout and paced requests. |
| Promises: then/catch/finally | [healthCheck.js](src/db/healthCheck.js): checkDatabaseConnection | Real pool acquisition/query chain, propagated rejection and connection release. Called by startup and /api/health. |
| Promise coordination | [adminController.js](src/controllers/adminController.js): getDashboard | Promise.all for independent actual SQL aggregates/lists. |
| Async/await, throw, try/catch/finally | [fareController.js](src/controllers/fareController.js): createFare, deleteFare | Validation throws; awaited providers/transactions; rollback and release/discard paths. |
| ES Modules | [app.js](src/app.js), [package.json](package.json) | import/export and type: module in the actual application. |
| CommonJS awareness | README explanation below | Conceptual comparison only; no CommonJS application implementation is claimed. |
| npm dependencies/devDependencies/scripts | [package.json](package.json), [package-lock.json](package-lock.json) | express/mysql2/bcrypt/jsonwebtoken/cors are used; eslint is a development dependency. |
| Built-in fs | [fileLogger.js](src/utils/fileLogger.js): writeActivityLog | Working mkdir/appendFile callback API; not a detached teaching example. |
| Built-in events and crypto | [eventBus.js](src/utils/eventBus.js): publishActivity; [app.js](src/app.js): request-ID callback; [saveProtection.js](src/middleware/saveProtection.js): protectFareSave | EventEmitter, randomUUID, createHash used in real operations. |
| Built-in url and timers | [app.js](src/app.js): publicDirectory; [providerQueue.js](src/utils/providerQueue.js): createProviderQueue | fileURLToPath/new URL for ESM static paths; node:timers/promises delay. |
| Built-in path module | [databaseAuthentication.js](src/config/databaseAuthentication.js), databaseAuthenticationOptions | node:path isAbsolute and resolve validate the startup-only trusted RSA key path; node:fs reads it and node:crypto validates it. |
| HTTP server, REST, JSON and methods | [server.js](src/server.js): startServer; [app.js](src/app.js); [fareRoutes.js](src/routes/fareRoutes.js) | app.listen creates the HTTP server; GET/POST/PUT/DELETE routes return res.json. No separate raw node:http server is claimed. |
| Built-in Express middleware | [app.js](src/app.js): express.json, express.urlencoded, express.static | All are mounted. Express is third-party software, but these are its built-in middleware. |
| Custom middleware | [auth.js](src/middleware/auth.js): authenticate; [authorize.js](src/middleware/authorize.js): authorize; [validate.js](src/middleware/validate.js): validateBody; [rateLimit.js](src/middleware/rateLimit.js): createRateLimit | Mounted authentication, roles, validation and limits. |
| Separate third-party middleware | [browserOrigin.js](src/middleware/browserOrigin.js): createBrowserOriginPolicy calls imported cors; [security.js](src/config/security.js): corsAllowedOrigins; [app.js](src/app.js): app.use('/api', createBrowserOriginPolicy()) | Mounted API origin allowlist and fixed preflight policy; denies cross-origin browser reads by default. |
| Error middleware | [errorHandler.js](src/middleware/errorHandler.js): errorHandler(error, req, res, next) | Four-argument error handler mounted after notFound. |
| Git/GitHub collaboration | Local commit log and [pull requests](https://github.com/JakeBernal/cs08-tricycle-fare-tracking/pulls) | Prior backend merge commits, feature branch and eight frontend commits; see contributor section. |

CommonJS uses require() and module.exports; ES Modules use import and export. ESM is the implemented format. The fs callbacks, health-check Promise chain and startup-only node:path key validation are real working-code examples. [databaseAuthentication.js](src/config/databaseAuthentication.js): databaseAuthenticationOptions also uses synchronous readFileSync only for an explicitly configured local key at startup; request-time logging uses asynchronous fs callbacks. There is no implementation gap in the requested callbacks, synchronous/asynchronous code, fs, path or .then/.catch/.finally mapping. Exhaustive isolated callback/health-Promise branch testing remains incomplete. CommonJS implementation remains a gap only if required literally; instructor clarification and full rubric verification are pending.

### Section 2 third-party middleware: browser-origin policy

[browserOrigin.js](src/middleware/browserOrigin.js): createBrowserOriginPolicy uses the existing cors package in the real `/api` request pipeline, after security headers/request IDs and before body parsing/routes. This provides an explicit, validated policy for any operator-authorized browser consumer while keeping the current frontend on relative same-origin URLs. No dependency was installed. Built-in, custom and error middleware references are listed separately above; bcrypt, jsonwebtoken and mysql2 library usage alone did not satisfy the separate middleware requirement.

- **Configuration:** [security.js](src/config/security.js): corsAllowedOrigins reads `CORS_ALLOWED_ORIGINS` once when the middleware is created. Unset/empty means no cross-origin grants. To authorize a browser consumer, an operator may supply comma-separated exact serialized HTTP(S) origins, for example `https://review.example.test,http://localhost:4000`. These are documentation fixtures, not enabled origins. Restart is required after configuration changes. [`.env.example`](.env.example) documents the optional variable; private `.env` is untouched.
- **Validation:** scheme, host and port must match exactly. Paths, trailing slashes, query strings, fragments, URL credentials, opaque `null`, wildcards and noncanonical URL forms are rejected at application initialization. Neither Host nor forwarded headers supply trusted origins. Only an exact allowlist match can be returned in `Access-Control-Allow-Origin`; there is no arbitrary reflection.
- **Preflight:** matching origins receive 204 with fixed methods `GET, HEAD, POST, PUT, DELETE` and request headers `Content-Type, Authorization, If-Match, Idempotency-Key`. `ETag` and `Retry-After` are exposed response headers. Cookie/credential-mode grants are disabled. Unsupported requested methods/headers are not reflected, so the browser rejects those preflights even if the OPTIONS response is 204. Preflight is metadata, not permission to skip route authorization; actual requests still traverse authentication, authorization, validation and rate limits.
- **Default and limitations:** missing or unlisted Origin values continue to normal routing without CORS grants. Same-origin browsers need no grant; Postman/direct clients retain access. Denied preflight requests fall through normal Express routing; status alone is not the decision. CORS restricts browser JavaScript reading responses, not request delivery: simple cross-origin requests can still execute, and non-browser clients can supply any Origin. It is neither authentication nor CSRF protection. CSP `connect-src 'self'`, existing security headers and Bearer-token controls are unchanged. Authorizing a separate consumer does not change TRIKE's CSP or create cookie-based authentication. See the [official cors documentation](https://expressjs.com/en/resources/middleware/cors/).
- **Offline evidence:** [browserOrigin.test.js](tests/browserOrigin.test.js) covers empty configuration, permitted/missing/disallowed/opaque origins, invalid configuration, forged Host, fixed preflights, API-only scope, protected-route 401, security headers and malformed-JSON error handling. It blocks database access and uses ephemeral loopback HTTP servers. Run `node --test tests/browserOrigin.test.js`. Browser and production proxy verification remain manual.

December 10, 2026 verification: focused suite 7/7 passed; regular regression suite 143 tests, 141 passed, 0 failed, 2 intentionally skipped with `RUN_FARE_API_INTEGRATION=0`. On this Windows host, PowerShell blocked the npm.ps1 launcher; `npm.cmd test` ran the normal `node --test` script successfully. The isolated AI Slop comparison tests and evidence were preserved. Syntax checks passed for app.js, security.js, browserOrigin.js and browserOrigin.test.js; `git diff --check` passed.

**Read-only manual verification after an operator restarts the designated server with the updated code:**

1. Open `http://localhost:3003/` and browse public information. In DevTools Network, confirm requests remain on `/api/...` and the console has no same-origin CORS failures.
2. In Postman send `GET http://localhost:3003/api/map/config` without Origin: expect 200. Send `GET http://localhost:3003/api/users` without a token: expect 401. Neither requires database writes.
3. Send the map-config GET again with `Origin: https://unlisted.example.test`: expect no `Access-Control-Allow-Origin`, even though Postman can read the 200 response. Send `OPTIONS http://localhost:3003/api/fares` with that Origin and `Access-Control-Request-Method: POST`: expect no origin grant; do not infer permission from status alone.
4. For optional operator-configured allowlist verification, set `CORS_ALLOWED_ORIGINS` in the launch environment to a controlled test origin and restart. Repeat the map-config GET with that exact Origin: expect matching `Access-Control-Allow-Origin` and `Vary: Origin`, without `Access-Control-Allow-Credentials`. OPTIONS with that Origin, `Access-Control-Request-Method: POST` and `Access-Control-Request-Headers: authorization,content-type` should return 204 with the fixed lists above. A suffix lookalike origin must receive no grant. Do not send actual write requests. In a browser page served from the controlled origin, a credential-omitting map-config fetch should succeed only while that exact origin is authorized; an unlisted origin's fetch must fail browser CORS checks. Restore the empty launch setting and restart afterward.

## 7. RESTful API

All examples below are **fictional documentation fixtures**, not local records, real route measurements, executed requests or current-rate promises. IDs 9001/9002 are fictitious. No passwords, usable JWTs or hashes are published. The login marker is a redaction. Table route/fare objects are selected-key excerpts; complete calculation shapes follow.

All endpoints use the application origin. JSON writes use Content-Type: application/json. Protected calls require Authorization: Bearer followed by a legitimately issued token. Generic unexpected failures may return sanitized 500 on every endpoint; malformed JSON returns 400, oversized JSON bodies 413, and unknown paths 404.

| Method | Endpoint | Description | Request body / parameters | Sample JSON response | Required role | Handler statuses |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/api/health` | Server and DB health | None | `{"status":"success","application":"CS08 Tricycle Fare Tracking","server":"running","database":"connected"}` | Public | 200; 503 |
| GET | `/api/map/config` | Allowlisted public map config | None | `{"tileUrl":"https://tile.openstreetmap.org/{z}/{x}/{y}.png","attributionText":"OpenStreetMap contributors","attributionUrl":"https://www.openstreetmap.org/copyright","maxZoom":19,"center":[16.02182,120.23194],"zoom":14}` | Public | 200; 500 invalid config |
| POST | `/api/auth/register` | Create passenger; no JWT | name, email, password | `{"message":"Registration successful.","user":{"id":9001,"name":"Fictional Passenger","email":"passenger@example.test","role":"passenger"}}` | Public | 201; 400, 409, 429, 503 |
| POST | `/api/auth/login` | Authenticate; issue JWT | email, password | `{"message":"Login successful.","token":"[issued JWT omitted]","user":{"id":9001,"name":"Fictional Passenger","email":"passenger@example.test","role":"passenger"}}` | Public | 200; 400, 401, 429, 503 |
| GET | `/api/users` | List users, id ascending | None; no password hashes returned | `{"total":1,"users":[{"id":9001,"name":"Fictional Passenger","email":"passenger@example.test","role":"passenger","created_at":"2026-01-01T00:00:00.000Z"}]}` | Admin | 200; 401, 403 |
| GET | `/api/users/:id` | Read profile | Positive safe integer id, max 4294967295 | `{"user":{"id":9001,"name":"Fictional Passenger","email":"passenger@example.test","role":"passenger","created_at":"2026-01-01T00:00:00.000Z"}}` | Self or admin | 200; 400, 401, 403, 404 |
| POST | `/api/routes/calculate` | Preview without saving | origin, destination, optional discount_type | `{"message":"Route calculated successfully.","disclaimer":"DEMO fares for academic purposes only.","fare_setting_id":9001,"route":{"distance_km":3},"fare":{"total_fare":20}}` | Public | 200; 400, 404, 429, 502, 503, 504 |
| GET | `/api/routes` | Stored routes, newest 100 | None; filters are client-side | `{"total":0,"routes":[]}` | Passenger: own; admin: all | 200; 401 |
| GET | `/api/fares` | Saved fares, newest 100 | None; filters are client-side | `{"disclaimer":"DEMO fares for academic purposes only.","total":0,"fares":[]}` | Passenger: own; admin: all | 200; 401 |
| GET | `/api/fares/:id` | Historical breakdown | Positive decimal integer id | `{"disclaimer":"DEMO fares for academic purposes only.","fare":{"id":9001,"user_id":9001,"route_id":9001,"fare_setting_id":9001,"discount_type":"student","base_fare":"15.00","additional_charge":"10.00","subtotal":"25.00","discount_amount":"5.00","minimum_fare_applied":0,"total_fare":20,"created_at":"2026-01-01T00:00:00.000Z","origin_name":"Fictional starting point","destination_name":"Fictional destination","origin_lat":"16.0000000","origin_lon":"120.0000000","destination_lat":"16.0100000","destination_lon":"120.0100000","distance_km":3}}` | Owner or admin; inaccessible fare returns 404 | 200; 400, 401, 404 |
| POST | `/api/fares` | Recalculate and save in transaction | origin, destination, optional discount_type; optional Idempotency-Key | `{"message":"Fare saved successfully.","disclaimer":"DEMO fares for academic purposes only.","fare_id":9001,"route_id":9001,"fare_setting_id":9001,"route":{"distance_km":3},"fare":{"id":9001,"total_fare":20,"user_id":9001,"route_id":9001,"fare_setting_id":9001}}` | Authenticated passenger or admin | 201; 400, 401, 404, 409, 429, 502, 503, 504 |
| DELETE | `/api/fares/:id` | Delete fare; retain associated route | Positive decimal integer id | `{"message":"Fare deleted successfully.","fare_id":9001}` | Owner or admin | 200; 400, 401, 404 |
| GET | `/api/settings/fares` | Read active rates/version; ETag | None | `{"disclaimer":"DEMO fares for academic purposes only.","settings":{"id":9001,"base_fare":15,"included_km":1,"rate_per_km":5,"minimum_fare":15,"student_discount":20,"senior_discount":20,"pwd_discount":20,"is_active":1,"updated_by":9002,"created_at":"2026-01-01T00:00:00.000Z","updated_at":"2026-01-01T00:00:00.000Z"}}` | Public | 200; 404 |
| PUT | `/api/settings/fares` | Create retained settings version | Seven numeric fields; optional If-Match quoted version | `{"message":"DEMO fare settings updated successfully.","settings":{"id":9001,"base_fare":15,"included_km":1,"rate_per_km":5,"minimum_fare":15,"student_discount":20,"senior_discount":20,"pwd_discount":20,"is_active":1,"updated_by":9002,"created_at":"2026-01-01T00:00:00.000Z","updated_at":"2026-01-01T00:00:00.000Z"}}` | Admin | 200; 400, 401, 403, 409 |
| GET | `/api/admin/dashboard` | Global totals; latest 50 fares/logs | None | `{"stats":{"totalUsers":0,"passengers":0,"administrators":0,"totalCalculations":0,"totalEstimatedFare":0},"fareRecords":[],"activityLogs":[]}` | Admin | 200; 401, 403 |

### Request and response shapes

Preview request (documentation only):

```json
{
  "origin": "Fictional starting point",
  "destination": "Fictional destination",
  "discount_type": "student"
}
```

Full preview response; the synthetic coordinates do not assert an actual three-kilometer road route:

```json
{
  "message": "Route calculated successfully.",
  "disclaimer": "DEMO fares for academic purposes only.",
  "fare_setting_id": 9001,
  "route": {
    "origin": {
      "name": "Fictional starting point",
      "lat": 16,
      "lon": 120
    },
    "destination": {
      "name": "Fictional destination",
      "lat": 16.01,
      "lon": 120.01
    },
    "distance_km": 3,
    "duration_seconds": 360,
    "duration_minutes": 6,
    "route_geometry": {
      "type": "LineString",
      "coordinates": [
        [
          120,
          16
        ],
        [
          120.01,
          16.01
        ]
      ]
    }
  },
  "fare": {
    "distance_km": 3,
    "included_km": 1,
    "additional_km": 2,
    "rate_per_km": 5,
    "discount_type": "student",
    "discount_rate": 20,
    "base_fare": 15,
    "additional_charge": 10,
    "subtotal": 25,
    "discount_amount": 5,
    "discounted_fare": 20,
    "minimum_fare": 15,
    "minimum_fare_applied": false,
    "total_fare": 20
  }
}
```

POST /api/fares returns 201 with this same full route shape and computed fare breakdown, plus top-level fare_id, route_id and fare_setting_id. The fare object also includes id, user_id, route_id and fare_setting_id. Save recalculates server-side and never trusts preview totals.

GET fare responses contain persisted fare columns and joined origin/destination names/coordinates/distance. Not all computed preview fields are stored: discount_rate, discounted_fare and minimum_fare are not fare_calculations columns. Never regenerate historical values from current settings. Stored geometry/duration come from GET /api/routes when available; geometry may be null. Database DECIMAL values can remain strings in fare responses; formatFare converts distance_km and total_fare. Route-list coordinates/distance and the seven active-rate fields are numeric.

GET routes/fares totals count loaded records, capped at 100, not lifetime history. Dashboard statistics are global aggregates, while fareRecords and activityLogs each cap at 50. GET users has no SQL limit and returns the full loaded directory count. Timestamp serialization reflects stored/driver values; frontend views use Philippine time.

### Validation and failure rules

| Input / operation | Actual rule |
| --- | --- |
| Register | Trimmed nonempty name up to 100 JS characters; normalized email up to 150 and basic email regex; password at least 8 characters and at most 72 UTF-8 bytes. Confirm password is frontend-only. Public role always passenger. Duplicate email 409; reserved demonstration domain blocked in production. |
| Login | Nonempty strings, email up to 150 trimmed characters, password at most 72 UTF-8 bytes. Invalid account/password is generic 401. |
| Calculate/save | Trimmed origin/destination strings of 2-200 characters; equal case-insensitive endpoints rejected. discount_type defaults to none; allowed none/student/senior/pwd. Guest preview categories are hypothetical. Authenticated preview/save derives one category from current approval, ignoring claimed entitlement. IDs, totals and coordinates in a client body cannot override authoritative backend calculation. |
| Settings body | Exactly the seven authoritative fields are read: base_fare, included_km, rate_per_km, minimum_fare, student_discount, senior_discount, pwd_discount. Values must be finite nonnegative numbers; discounts at most 100. Money maximum 99999999.99, 2 decimal places; included_km maximum 99999.999, 3 places. |
| Settings version | GET/PUT emit ETag. Optional If-Match must be a quoted positive decimal version: malformed 400; stale or missing/multiple active state 409. Updated UI sends its reviewed version. Legacy callers omitting it keep serialized last-write-wins semantics. |
| Duplicate saves | Optional Idempotency-Key is 16-128 ASCII letters/digits/underscore/hyphen. Per-owner normalized content is guarded even with a different key. In-flight, completed or uncertain duplicates receive 409 within the retained ten-minute window; no old success response is replayed. |
| JWT | HS256, valid positive id and integer iat/exp, nonfuture issuance, expiration and lifetime at most 24h. DB role/account are rechecked; missing/invalid/expired token 401; prohibited administrator access 403. |
| Abuse / capacity | Login 30/IP/15min and 15/email/15min; registration 5/IP/hour; auth global 120/min and 8 concurrent controllers. Calculate/save share 20/IP/minute. 429 includes Retry-After; capacity can return 503. |
| Providers | Missing location/route 404; HTTP/network/malformed result 502; queue/cooldown/active settings unavailable 503; timeout 504. Upstream 429/503 triggers backoff: first failure can be 502, following uncached calls 503. No successful route is simulated. |

Error example; error labels vary by handler:

```json
{
  "error": "Request Error",
  "message": "Invalid discount type.",
  "statusCode": 400
}
```

### Fare computation

The backend uses the active fare-setting version rather than hardcoded frontend totals.

1. Additional distance = maximum of zero and (route distance - included distance).
2. Additional charge = additional distance x per-kilometer rate.
3. Subtotal = base fare + additional charge.
4. Discount amount = subtotal x selected discount rate.
5. Total estimate = maximum of minimum fare and (subtotal - discount amount).

Example DEMO configuration: base fare PHP 15.00, included distance 1 km, additional rate PHP 5.00/km, minimum fare PHP 15.00, and 20% discounts for student, senior citizen and PWD categories. These are demonstration values; the Fare Rates page retrieves the current settings dynamically.

For a 1.537 km route, the regular estimate is approximately PHP 17.68. A student discount can reduce that estimate to the PHP 15.00 minimum. The backend handles monetary rounding; displayed distance is rounded for presentation.

![Student fare estimate](docs/screenshots/frontend/07_student_discount.png)

### Security and data integrity

- Bcrypt password hashing (cost 10), JWT expiration enforcement, and database-verified account roles.
- Bounded authentication abuse limits, concurrent authentication controls, and rate limits for route calculation/saving.
- Parameterized SQL, input validation, safe DOM rendering, Content Security Policy and other security headers.
- Private files excluded from static serving; API responses use no-store caching headers.
- Transactional fare writes and settings version changes, rollback handling, and stale-edit detection.
- Ten-minute, process-local duplicate-save guard. It is not durable idempotency and resets when the process restarts.
- Provider pacing, bounded caches/queues and backoff during upstream throttling.
- Production demo identity restrictions, configurable verified MySQL TLS, and stdout logging.

See the [security and deployment review](docs/security-deployment-review.md) for findings, implemented fixes, remaining limitations and operator instructions. This is a source review and offline test report, not a penetration test or security certification.

## 8. External APIs

Services and libraries are distinct. Links below are documentation/policies; no live geocoding, routing or tile requests were performed. Actual private provider environment values were not inspected. **Payments are not applicable to CS-08.**

| Component | Purpose and official links | Authentication / keys | Existing controls / failures |
| --- | --- | --- | --- |
| Nominatim external API | [Search API](https://nominatim.org/release-docs/latest/api/Search/), [usage policy](https://operations.osmfoundation.org/policies/nominatim/) | Public default has no API key; identifying application User-Agent required. Alternatives may have different requirements. | Backend createNominatimService/searchLocations; example base https://nominatim.openstreetmap.org, countrycodes=ph. Sequential starts at least 1,100 ms apart; queue cap 10; 500-entry, 24-hour cache. Timeout defaults to 8,000 ms per request. Empty results 404; HTTP/network/malformed response 502; queue/cooldown 503; timeout 504. |
| OSRM external API | [Route service](https://project-osrm.org/docs/v5.24.0/api/#route-service), [project policy](https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy), [operator policy summary](https://routing.openstreetmap.de/about.html) | Public demo default has no key; application User-Agent identifies requests. No production SLA. | Backend createOSRMService/getRoute and createProviderQueue; example https://router.project-osrm.org. Driving geometry/distance/duration, no alternatives/instructions; 1,100 ms starts, 10 distinct pending keys, coalescing, 100-entry five-minute cache. Same default 8,000 ms request timeout and safe 404/502/503/504 classes. |
| OpenStreetMap tiles | [Tile policy](https://operations.osmfoundation.org/policies/tiles/), [copyright](https://www.openstreetmap.org/copyright) | No private browser key for public standard tiles; HTTPS, attribution and browser Referer required. | Direct browser image requests, provider HTTP cache headers respected; no bulk/offline download or tile prefetch. No application-defined tile timeout; tileerror reports unavailable map tiles while fare text remains usable. |
| Leaflet frontend library | [Leaflet 1.9.4 reference](https://leafletjs.com/reference-1.9.4.html) | No library key/account; tile-provider terms are separate. | Pinned 1.9.4 assets with SRI; createRouteMap displays markers and returned/stored GeoJSON. Missing library/tiles leaves text usable. It is not a geocoding service or external API. |

Public Nominatim is restricted to moderate explicit end-user searches, application-wide maximum one request/second, identification, caching, attribution and switchable providers. No provider autocomplete/systematic queries are allowed. OSRM operator guidance also limits requests to one/second, prohibits heavy use/scraping and requires attribution/identification/map-fix links. Local 1,100 ms pacing is not approval for wide public traffic. Both adapters back off on 429/503 and Retry-After (minimum 60 seconds, maximum one hour), without automatic retries. Queue waiting is additional to each request timeout.

OSM tiles require HTTPS, visible attribution, a valid Referer, normal cache behavior and no bulk/prefetch downloads. TRIKE uses strict-origin-when-cross-origin and browser caching, not forced tile no-cache. Provider URLs/identities are server-configurable; public tile configuration must not contain private keys. All caches, cooldowns and rate/duplicate guards are single-process and reset on restart. Requests disclose submitted locations to configured providers; confidential information should not be entered. Recheck terms before deployment.

## 9. Installation and run commands

Prerequisites: a maintained Node.js 22.x release at or above 22.13.0 (22.17.0 was used in development), MySQL 8, Git, and a configured local database. The production start flag `--env-file-if-exists` was introduced in Node.js 22.9.0; ESLint 10 requires at least 22.13.0 on the Node.js 22.x line. Other Node.js release lines have not been tested for this project.

References: [Node.js CLI documentation](https://nodejs.org/download/release/v22.17.0/docs/api/cli.html) and [ESLint 10 migration guide](https://eslint.org/docs/latest/use/migrate-to-10.0.0).

```powershell
git clone https://github.com/JakeBernal/cs08-tricycle-fare-tracking.git
cd cs08-tricycle-fare-tracking
```

The final cloud and premium-theme milestones are on `feat/cloud-sample-data`.
For this review checkout, use:

```powershell
git switch feat/cloud-sample-data
```

Install dependencies and create the local configuration if it does not already exist:

```powershell
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Do not overwrite an existing `.env`. Edit the local file using your own MySQL account, database name and generated JWT secret. Never commit or publish actual environment values.

For a fresh development database only, review [`src/db/schema.sql`](src/db/schema.sql) before applying it. The schema defines the tables but does not create/select the database, provision users, or insert initial fare settings:

```powershell
git ls-files '*.sql'
npm.cmd run
```

Apply the verified schema to the intended development database and initialize its fare settings. Exact schema import commands depend on the actual SQL files and MySQL account; do not guess or run destructive reset commands. The existing `npm run seed` script is for isolated local demo data only. Inspect it before use, and never run it against an existing database with records you need to preserve or against production.

Start the application:

```powershell
npm.cmd run dev
```

Open `http://localhost:<PORT>/` using the configured port. The template `.env.example` sets port 3000; the frontend development instance was tested at port 3003. Do not change a working local port just to match the example.

The declared scripts in [`package.json`](package.json) are:

| PowerShell command | Script | Purpose |
| --- | --- | --- |
| `npm.cmd run prestart` | `npm install` | Required course lifecycle; automatically runs before npm start |
| `npm.cmd run dev` | `node --watch --env-file=.env src/server.js` | Local development with automatic restart |
| `npm.cmd start` | `node --env-file-if-exists=.env src/server.js` | Normal startup; supports injected production environment |
| `npm.cmd test` | `node --test` | Automated tests |
| `npm.cmd run db:check` | `node --env-file=.env src/db/healthCheck.js` | Local database health diagnostic |
| `npm.cmd run seed` | `node --env-file=.env src/db/seed.js` | Isolated development demo only; do not run on existing or production data |

For example, the running application's health endpoint can be checked from a second terminal:

```powershell
Invoke-RestMethod http://localhost:3003/api/health | ConvertTo-Json
```


### Script compliance and deployment implications

Required prestart is exactly npm install. The guide-requested start is node src/server.js; the retained secure start is node --env-file-if-exists=.env src/server.js. This deliberate difference supports optional local .env and hosting-injected variables; **instructor confirmation remains required if literal matching is mandatory**. dev, test, seed, db:check and Node engine ^22.13.0 || >=24 remain unchanged.

npm start now automatically invokes npm install first. It can need registry access, execute dependency lifecycle scripts, alter dependency resolution/lockfile when necessary, add development dependencies depending on npm configuration, and delay/fail startup. This is not equivalent to build-only npm ci. Operators must approve the lifecycle or run the direct secure Node command after a controlled build. No npm install or prestart was run for this metadata change; npm test does not invoke prestart.

## 10. Environment variables

Use [`.env.example`](.env.example) as the authoritative list of variables and their examples. The following groups summarize the configuration without exposing credentials.

| Variables | Purpose |
| --- | --- |
| `NODE_ENV`, `PORT`, `HOST` | Runtime mode and network binding |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `DB_SSL`, `DB_SSL_CA` | Verified database TLS when needed |
| `DB_SERVER_PUBLIC_KEY_PATH` | Optional absolute path to a trusted RSA public PEM; only NODE_ENV=development with DB_HOST=127.0.0.1 or ::1 |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Private signing secret and explicit expiry (1s to 24h) |
| `NOMINATIM_BASE_URL`, `NOMINATIM_USER_AGENT` | Geocoding endpoint and identification |
| `OSRM_BASE_URL`, `OSRM_USER_AGENT` | Routing endpoint and identification |
| `MAP_TILE_URL`, `MAP_TILE_ATTRIBUTION_TEXT`, `MAP_TILE_ATTRIBUTION_URL` | Public map tile configuration and attribution; no private credentials |
| `EXTERNAL_API_TIMEOUT_MS` | External service timeout |
| `TRUST_PROXY` | Verified hosting proxy addresses/CIDRs only |
| `DEMO_ACCOUNTS_REVIEWED`, `DEPLOYMENT_MODE` | Production operator acknowledgements after actual verification |

Use a fresh high-entropy JWT secret of at least 32 characters for production. Do not publish passwords, JWTs, database connection strings or private map credentials.

### Local MySQL authentication after a restart

MySQL caching_sha2_password can use cached authentication until a server restart clears its cache. mysql2 3.26.1 then rejects an unverified RSA key exchange with PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED. This is a security safeguard, not a reason to enable public-key retrieval. See the [official mysql2 advisory](https://github.com/sidorares/node-mysql2/security/advisories/GHSA-cc6q-ch5m-cffx).

For local development without TLS, the operator can manually set DB_SERVER_PUBLIC_KEY_PATH in the private .env to the **absolute path** of the trusted MySQL RSA public key obtained directly from the protected server directory. The existing operator copy is under %LOCALAPPDATA%/TRIKE/mysql/public_key.pem. Expand %LOCALAPPDATA% to its actual directory before writing the value: Node environment files do not expand it. Use forward slashes in the Windows path. Do not copy the key into public/, the repository, screenshots or documentation. This change does not edit .env or copy/read the operator's key automatically during implementation.

The option requires NODE_ENV=development and an exact DB_HOST of 127.0.0.1 or ::1; localhost and other hostnames are deliberately rejected. At startup, the server reads a PEM public key, requires RSA with at least 2048 bits and passes it to mysql2 as serverPublicKey. Missing, unreadable, malformed, private and unsuitable keys stop startup with a sanitized error. allowPublicKeyRetrieval remains false. A valid but wrong server key cannot authenticate and is never replaced through network retrieval.

RSA protects the authentication exchange; it does **not** encrypt SQL traffic. Remote and production databases must use verified TLS (DB_SSL=true, DB_SSL_CA when required), with certificate and hostname verification preserved, and omit DB_SERVER_PUBLIC_KEY_PATH. Pinning is not a production TLS substitute. The key is loaded once per Node startup. If MySQL rotates its key, obtain the new trusted public key out of band and restart only the designated application after operator review.

After manually configuring the path, restart the designated app with `node --env-file-if-exists=.env src/server.js` (npm start also invokes the prestart installation lifecycle). Open http://localhost:3003/api/health and check its database status, then review existing read-only pages. Repeat after the next normal computer/MySQL restart to confirm persistence; do not seed or change accounts. No live database/restart verification was performed for this fix.

## 11. Database setup and sample data

| Table | Purpose |
| --- | --- |
| `users` | Account details, bcrypt password hashes and passenger/admin roles |
| `fare_settings` | Versioned base fare, included distance, per-km rate, minimum fare, discounts, active status and updating administrator |
| `route_history` | Origin/destination names and coordinates, distance, duration and stored GeoJSON route geometry |
| `fare_calculations` | Saved fare breakdown linked to a user, route and settings version |
| `activity_logs` | Registration, login, fare and administrator activity records |

```mermaid
erDiagram
    USERS ||--o{ ROUTE_HISTORY : owns
    USERS ||--o{ FARE_CALCULATIONS : owns
    ROUTE_HISTORY ||--o{ FARE_CALCULATIONS : references
    FARE_SETTINGS ||--o{ FARE_CALCULATIONS : governs
    USERS o|--o{ FARE_SETTINGS : updates
    USERS o|--o{ ACTIVITY_LOGS : associated_with
```

The diagram represents logical relationships verified against [`src/db/schema.sql`](src/db/schema.sql), not a live database inspection. Each table has an auto-incrementing unsigned integer primary key. `fare_calculations.fare_setting_id` references `fare_settings.id`; the settings row ID identifies the historical version.

| Foreign key | On deletion of referenced row |
| --- | --- |
| `fare_settings.updated_by` → `users.id` | SET NULL |
| `route_history.user_id` → `users.id` | CASCADE |
| `fare_calculations.user_id` → `users.id` | CASCADE |
| `fare_calculations.route_id` → `route_history.id` | CASCADE |
| `fare_calculations.fare_setting_id` → `fare_settings.id` | RESTRICT |
| `activity_logs.user_id` → `users.id` | SET NULL |

The schema includes unique user emails, enumerated roles and discount categories, nonnegative fare/distance checks, discount percentage bounds (0–100), and coordinate bounds. It stores route geometry in a nullable JSON column. It does not explicitly declare `ENGINE=InnoDB` or enforce a unique active settings row; verify actual table engines and constraints before hosting. Active-settings consistency is checked by the application. Do not change or delete existing database records to verify this documentation.


### Verified cloud baseline and later activity (December 11, 2026)

The original seed inserted 40 dedicated fictional users, 20 routes, 20 fares and
20 logs (100 records). Its verified post-seed baseline was **21 administrators,
22 passengers, 23 routes, 23 fares, 34 activity logs and one fare setting**.
All 43 baseline users had bcrypt-formatted hashes. Sample administrator/passenger
logins and encrypted presentation credential retrieval passed.

The subsequent guarded migration updated the 20 sample routes using five captured
OSRM routes across regular/student/senior/PWD categories, recalculated 20 fares
against their historical settings versions and inserted 20 migration audit logs.
Original API routes, IDs, accounts and passwords were preserved; the migrated
stored route map passed. Repeated migration and seeder dry-runs planned zero changes.

Later CRUD registration, fare save/delete, login and settings demonstrations may
have changed totals. The per-kilometer additional rate was changed from PHP 5 to
PHP 6 and its calculation verified; PHP 5 was restored under **active settings
version 30002**. Exactly one active setting is retained with legitimate historical
versions. Neither current table totals nor 20 fare-setting rows are claimed here;
the high version ID is not a row count. See the [final review](docs/final-system-review.md).

### Historical local database audit (supplied evidence, December 10, 2026)

| Item | Local audit value |
| --- | --- |
| MySQL | 8.0.42; successful connection reported |
| Passengers | 23 |
| Administrators | 20 |
| Total users | 43 |
| Fare settings versions | 7 |
| Active settings | Exactly one: ID 7, base fare PHP 15.00 |
| Route history | 22 records |
| Fare calculations | 21 records |
| Activity logs | 38 records |
| Storage engine | All five tables InnoDB |

[Database audit screenshot](docs/screenshots/frontend/51_database_compliance_audit.png) exists and is counted in the historical 63-file inventory. These are supplied local audit counts, not new queries from this task, production counts or proof that every account is fictional. The local engine state was verified by that audit even though the schema does not explicitly declare ENGINE; cloud TLS/schema checks belong to the separate cloud workflow.

Preserve Fare #21, all existing local records and historical settings. Never reset,
re-seed, migrate or rewrite that database to create compliance evidence. The
development seed remains restricted to separately authorized isolated setup.
Cloud provisioning and private credential retrieval have succeeded through the
separate guarded tools; no reusable demo/admin password is published. Credential
rotation and instructor clarification of configuration-table counts remain open.

## 12. Testing

```powershell
npm.cmd test
npm.cmd audit --omit=dev
git diff --check
```


Prior local evidence (December 9, 2026; retained, not a new dependency audit):

| Verification | Result |
| --- | --- |
| Automated tests | 124 total; 122 passed; 0 failed; 2 intentionally skipped |
| Focused offline security tests | 17 passed (included in the full test count) |
| Production dependency audit | 0 vulnerabilities reported at time of audit |
| Local health check | Server running; database connected |
| Git whitespace check | Passed |

The two skipped tests are opt-in, write-based fare REST integration and transaction rollback suites. Use a separately approved isolated test database before enabling them. The security tests simulate database locking, rollback and provider failures; they are not evidence of real hosted concurrency, load or TLS testing.

Manual local and operator-supplied live evidence includes authentication, stored
map rendering, calculation, fare saving/reading/deletion, settings updates and
restoration, and historical fare preservation. The public mobile workflow passed
before the final redesign. Latest-theme viewport/performance tests and expanded
authorization checks remain pending; see the final review for their exact scope.


### Captured current test result and coverage assessment

Latest December 11 result: **165 tests, 163 passed, 0 failed, 2 intentionally
skipped**. The site-wide theme focused frontend regression reported **47 passed**;
`git diff --check` passed. These runs used offline doubles/fixtures, not live
database writes. This documentation-only finalization does not rerun the suite.
Separately, **11/11 essential live Postman tests passed**, as reported by the operator.

The prior npm test run after the trusted local RSA authentication fix remains in [docs/test-results.txt](docs/test-results.txt): **136 tests, 134 passed, 0 failed, 2 intentionally skipped** on December 10, 2026. The [12 offline authentication tests](tests/databaseAuthentication.test.js) use temporary generated keys, configuration-only subprocesses and simulated read failures; they do not connect to MySQL. Earlier counts below/above remain historical evidence.

After comparison integration, the regular npm test suite ran once: **136 tests, 134 passed, 0 failed, 2 intentionally skipped**. Actual output is preserved separately in [docs/comparison-integration-tests.txt](docs/comparison-integration-tests.txt). Comparison assertion labels are absent, confirming that their intentional failures do not enter normal discovery. RUN_FARE_API_INTEGRATION=0 and DB_SERVER_PUBLIC_KEY_PATH is cleared for the run; npm test does not load .env. No live providers or existing-database writes were used. See the [integration verification report](docs/comparison-integration-review.md) for reproduction, source integrity and remaining browser checks.

| Requirement | Existing test evidence | Remaining limit |
| --- | --- | --- |
| Positive/negative/boundary business logic | [fareService.test.js](tests/fareService.test.js): regular/student/senior/PWD, minimum, zero/fractional/negative/nonfinite distances, updated settings and decimal strings | No measured coverage percentage is claimed. |
| Resolved/rejected Promises | [nominatimService.test.js](tests/nominatimService.test.js), [osrmService.test.js](tests/osrmService.test.js), [phase2Frontend.test.js](tests/phase2Frontend.test.js): success, timeout, rejection and queue recovery | Health-check Promise and fs callback branches are working code but not exhaustively isolated tests. |
| HTTP statuses and JSON | [securityDeployment.test.js](tests/securityDeployment.test.js): ephemeral loopback Express checks, 200/400/401/403/404 and response assertions | Not a complete black-box HTTP contract suite for every endpoint; other tests use controller/SQL doubles. |
| Mocked external services | Provider fetchFn fixtures for empty/malformed/no-route/network/timeout outcomes; local loader success/failure | No live-provider or availability certification. |
| Offline reliability | Simulated DB locks/rollback, bounded queues/cache, local directory keyboard/selection cases | Real database concurrency/load, exhaustive proxy checks and latest-theme screen-reader/viewport testing remain manual; separate operator evidence verifies cloud TLS. |
| Write integration | fareApi.integration.test.js and fareRollback.integration.test.js intentionally opt-in and skipped | Require separately approved Member 2 isolated DB; never enable on the current database. |

The automated suite itself is not Postman evidence. The separate operator-run
11/11 essential production Postman checks provide that live evidence; they do not
constitute exhaustive endpoint or authorization coverage. Existing manual UI
screenshots are preserved. No new tests were manufactured for this documentation.

## 13. Deployment

The system is deployed on Render at [https://trike-cs08.onrender.com](https://trike-cs08.onrender.com)
with TiDB Cloud Starter and verified database TLS. The custom Node.js/Express REST
API serves the frontend and API from the same origin and integrates Nominatim/OSRM.
Essential live Postman checks, sample-role logins, migrated route-map rendering
and supported CRUD demonstrations passed. Commit `bcf55e9` contains the latest
locally approved premium theme; its deployment has not been confirmed.

Operating safeguards and separately approved future deployments:

- Retain the existing host/database, review costs/provider terms, and use one nonoverlapping application process/replica. Disable autoscaling and overlapping rollouts until shared state is implemented.
- Preserve the existing cloud schema, records and active settings. Do not reprovision or run the development seed against production; dedicated cloud tools require their explicit guards and confirmation.
- Rotate the restricted TiDB application password, previously exposed administrator password and JWT signing secret through the private operator procedure in the final review. Rotation is outstanding, not completed by sample provisioning or a bcrypt format audit.
- Configure `NODE_ENV=production`, the host's `PORT`, `DEPLOYMENT_MODE=single-process`, verified database TLS when applicable, and appropriate proxy settings. Never disable certificate validation to bypass errors.
- Start using `npm start`, which supports injected environment variables without requiring a physical `.env` file.
- Verify HTTPS, proxy behavior, client IP handling, database connectivity, access control, logging, backups and live calculator/history behavior on the intended host.

Retain the [security-deployment review](docs/security-deployment-review.md) as
historical technical guidance and use the [final review](docs/final-system-review.md)
for current evidence and remaining actions.

Nominatim and OSRM requests are explicit, backend-mediated, paced and cached. Public routing services have no guaranteed production availability and may reject traffic. The local queues, rate limits, cooldowns and duplicate guard reset on process restart and are not shared across replicas. Use provider-approved alternatives for broader use, and verify applicable policies for the configured URLs before deployment.

Provider references: [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/), [OSRM API policy](https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy), [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/). Map data attribution: OpenStreetMap contributors; Leaflet renders the interactive maps.


Remaining work: credential rotation, complete live ownership/role/invalid-input
verification beyond the essential checks, formal latest-theme viewport/performance
testing, separately authorized theme deployment, and instructor acceptance of
technology/script differences and the fare-settings count interpretation.
Required prestart changes npm start behavior; review section 9 before host changes.

## 14. AI Slop vs. engineered comparison

**Provenance:** the baseline was generated on **December 10, 2026, after the engineered implementation already existed**. It is not the original historical prototype. The operator reports a separate Codex conversation using Low thinking level. The [exact original prompt](ai-slop/original-prompt.txt), [unchanged baseline sources and integrity record](ai-slop/INTEGRATION.md), and [historical technical findings](ai-slop/comparison/recorded/findings.md) are preserved. The instructor's full comparison rubric was unavailable; no instructor approval or controlled historical experiment is claimed.

| Criterion | AI baseline | Engineered TRIKE | Evidence and limits |
| --- | --- | --- | --- |
| 1. Code structure | Three frontend files; reusable CommonJS-compatible calculateFare alongside DOM handling | Frontend modules and Express routes, middleware, controllers, services and MySQL persistence | Source inspection; baseline deliberately has smaller scope. |
| 2. Readability | Short named function and JSDoc; CSS and HTML are densely formatted | Named modules/functions, contributor headers and separated responsibilities | Source inspection; no quantified readability study. |
| 3. Validation | Positive finite numeric distance, category allowlist, required place text; hardcoded rates | Non-negative finite distance, configurable settings validation, API validators and local suggestions | 80 shared inputs and 43 extended settings cases; zero-distance contracts differ. |
| 4. Error handling | Function throws, browser catch and visible alert; missing final-overflow guard | Validated finite output, frontend states, safe API errors, provider timeouts/backoff | Offline cases and source inspection; actual provider availability was not retested. |
| 5. Security | Local calculation without accounts, server or database; displays input with textContent | Bcrypt/JWT, role/ownership checks, parameterized SQL, security headers and safe DOM construction | Source inspection and existing offline security coverage; no penetration-test verdict, and absent baseline authentication is unsupported scope rather than a broken login. |
| 6. Accessibility | Labels, native controls, fieldset, live result region and error alert | Labeled forms, focus styling, keyboard combobox, navigation and status handling | Source inspection only for comparison; no new screen-reader, contrast or accessibility certification. |
| 7. Responsiveness | CSS grid/media queries with stacked small-screen layout | Responsive calculator/map and role-aware navigation | Three screenshot pairs and CSS inspection; different zoom/scroll states, not a complete device matrix. |
| 8. Performance | In-browser calculation without network dependencies | Backend provider caches, pacing and bounded queues; local directory filtering while typing | Architecture/source observations only; no timings, throughput or performance ranking. |
| 9. Tests | Shared function tested by the retrospective harness; settings unsupported | Same shared cases, 43 extended capability cases and 15 unchanged existing service tests | Actual TAP/JSON evidence below; reference mismatches remain failures. |
| 10. Documentation | Original short README explains local use and fixed rules | 16-section academic README, architecture, API/security and test documentation | Direct artifact inspection; pending deployment/rubric items remain disclosed. |

### Actual comparison results

| Scope / declared reference | Baseline | Engineered |
| --- | --- | --- |
| Final-only decimal half-up reference, 80 shared cases | **73 passed, 7 failed** | **68 passed, 12 failed** |
| Alternative staged-rounding diagnostic, same 80 observations | **66 matched, 14 differed** | **75 matched, 5 differed** |
| Extended configurable settings capabilities | **43 unsupported skips** | **43 passed, 0 failed** |
| Existing unchanged engineered fare-service tests | Not applicable | **15 passed, 0 failed** |

Neither reference is an instructor-approved rounding policy, and these counts are **not an overall system quality ranking**. The raw comparative TAP has 248 tests, 185 passes, 20 failures and 43 skips: 19 failed shared leaf assertions plus one failed parent container. The staged diagnostic is not an additional executed assertion suite. See [case results](ai-slop/comparison/recorded/case-results.md), [raw observations](ai-slop/comparison/recorded/results.json), [historical comparative TAP](ai-slop/comparison/recorded/common-and-extended.tap) and [historical service TAP](ai-slop/comparison/recorded/existing-engineered.tap).

The baseline rounds only the final total; TRIKE rounds monetary stages. At 1.751 km with an eligible discount, the declared final-only reference gives PHP 15.00 and staged rounding PHP 15.01. Zero distance is deliberately rejected by the baseline but accepted at the minimum fare by TRIKE; the four baseline zero failures are contract differences. Both use binary floating-point: at 1.003 km both return PHP 15.01 instead of the decimal-reference PHP 15.02. A fixed Number.EPSILON cannot repair every magnitude. At the deliberately extreme 10^306 km, baseline final multiplication overflows to Infinity while TRIKE rejects the nonfinite calculation; both reject Number.MAX_VALUE. Neither establishes a practical maximum route distance. No fare algorithm was changed.

### Matching screenshot pairs

These six historical screenshots were visually reviewed before publication and contain public calculator/place information, without visible credentials or private account data. Desktop captures differ in zoom/scroll state; the baseline desktop image already shows a result. They are evidence illustrations, not matched viewport benchmarks. Map imagery: OpenStreetMap contributors; mapping library: Leaflet. Screenshot amounts are historical estimates, not current authoritative rates.

| View | AI baseline | Engineered TRIKE |
| --- | --- | --- |
| Desktop | ![Baseline desktop calculator](public/assets/comparison/01_ai_baseline_desktop.png) | ![Engineered desktop calculator and map](public/assets/comparison/04_engineered_desktop.png) |
| Mobile | ![Baseline stacked mobile calculator](public/assets/comparison/02_ai_baseline_mobile.png) | ![Engineered mobile calculator and navigation](public/assets/comparison/05_engineered_mobile.png) |
| Completed calculation workflow | ![Baseline completed manually entered distance calculation](public/assets/comparison/03_ai_baseline_calculation.png) | ![Engineered completed route calculation and fare breakdown](public/assets/comparison/06_engineered_calculation.png) |

The workflow pair compares a manual-distance baseline estimate with the engineered route-derived estimate. These are retrospective baseline/engineered captures, not chronological before-and-after development evidence. The engineered screenshot shows a preview, not a saved payment or completed trip.

### Portable, isolated reproduction

```powershell
node ai-slop/comparison/run.cjs
```

The command resolves paths relative to the harness and repository, checks all four original SHA256 hashes before/after, and creates a separate timestamped directory under ai-slop/comparison/runs/. It returns **exit 1** for genuine comparison failures; inspect its TAP and JSON rather than treating nonzero status as a successful quality score. [Integration and reproduction notes](ai-slop/INTEGRATION.md) explain the CommonJS boundary and recorded-source filename change. Original evidence in comparison/recorded/ is never overwritten.

Normal npm test remains independent: runnable comparison files have non-discovered names, and the historical test source is archived with a .txt suffix and unchanged bytes. Only reviewed images and static summaries are served from public/; no runnable baseline, harness or raw logs are public. No database, live providers or dependencies are required by the isolated comparison. Browser accessibility, controlled performance, deployment and real-provider accuracy remain unverified by this harness.

## 15. AI usage disclosure

AI assistance was used for architecture planning, scaffolding, implementation support, debugging, documentation, test development and security review. The team is responsible for reviewing the generated work, verifying functionality, documenting limitations and explaining the implementation during the presentation. Test evidence and Git commits distinguish verified work from proposed or pending tasks.

This update used AI for source-contract inspection, architecture markup/CSS and compliance documentation. The team remains responsible for final verification; no evidence or instructor acceptance is fabricated.

## 16. Contributors

The table distinguishes original team responsibility assignments from recorded implementation work. Actual code contributions are recorded in Git history and pull requests; the team should confirm final individual attribution before submission.

| Member | Responsibility and recorded work | GitHub |
| --- | --- | --- |
| Member 1 - Jesse | Backend core, MySQL, authentication and admin API; subsequent frontend integration and security work recorded on the frontend branch | [@JesseZero2](https://github.com/JesseZero2) |
| Member 2 - John Nicole | Fare calculation, external API integration, fare history APIs and testing | [@adolfojohn29-blip](https://github.com/adolfojohn29-blip) |
| Member 3 - Jake | Repository owner; repository setup, frontend UI, Leaflet map, architecture and documentation (original assignment; actual individual implementation contributions require team confirmation) | [@JakeBernal](https://github.com/JakeBernal) |

### Development records

- [Member 2 backend development documentation](docs/member2-development.md)
- [Member 2 testing evidence](docs/screenshots/member2/) - recorded member-stage result: 54/54 passed
- [Frontend evidence](docs/screenshots/frontend/)
- [Security and deployment review](docs/security-deployment-review.md)
- [Repository pull requests](https://github.com/JakeBernal/cs08-tricycle-fare-tracking/pulls) (Member 1 and Member 2 backend merges were reported as PR #1 and #2; frontend PR pending)
- [Frontend development branch](https://github.com/JakeBernal/cs08-tricycle-fare-tracking/tree/feat/responsive-frontend)

Frontend milestones: `aba3546` responsive UI/authentication; `f2a85ad` map and fare calculator; `fd88167` passenger/admin interfaces; `c139eae` public informational pages; `8147c00` security and deployment readiness.

Final milestones: `40a7173` secure cloud sample seeder and verified OSRM route
migration; `bcf55e9` premium animated homepage and site-wide TRIKE theme.

---

TRIKE is an academic route-based fare estimation and history system, not an official transport fare authority or live GPS tracking service.

Eight frontend commits are locally visible through checkpoint dc97f83: aba3546, f2a85ad, fd88167, c139eae, 8147c00, bb20542, fd1857f and dc97f83. The supplied baseline reports them pushed; this task did not independently fetch remote status or commit/push/merge/deploy.
