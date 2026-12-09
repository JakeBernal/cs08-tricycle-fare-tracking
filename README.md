# TRIKE | CS-08 Tricycle Fare Tracking System

A responsive web application for estimating tricycle fares from road-route distances, viewing interactive maps, and tracking saved fare calculations. Built with Node.js, Express.js, MySQL, and vanilla JavaScript.

![TRIKE home page](docs/screenshots/frontend/32_final_home_page.png)

| Academic information | Details |
| --- | --- |
| Case study | CS-08 - Tricycle Fare Calculator and Route API |
| Course | ELEC 3 - Node.js |
| School | Pangasinan State University |
| Instructor | Carl Gustaf Patrik B. Ferrer |
| Repository | [cs08-tricycle-fare-tracking](https://github.com/JakeBernal/cs08-tricycle-fare-tracking) |
| Development status | Local implementation and security review completed; final live regression and cloud deployment pending |
| Latest test evidence | December 9, 2026: 124 tests, 122 passed, 0 failed, 2 intentionally skipped |

> **Academic demonstration only.** Fare rules are administrator-configurable DEMO settings. They are not official LGU or LTFRB fare matrices. Road routes and travel durations are estimates, not certified tricycle routes. TRIKE does not track live vehicles, process payments, or verify discount eligibility.

## 1. Project overview

Commuters may have difficulty estimating travel distances and expected fares before taking a tricycle. TRIKE provides a transparent fare estimate using Philippine location search, road-network routing and database-backed fare rules. Guests can calculate an estimate without registering; passengers can save and manage personal fare records; administrators can review system records and maintain fare settings.

### Objectives

- Search Philippine locations using Nominatim and estimate road distance using OSRM.
- Display origin and destination markers and route geometry through Leaflet.
- Calculate itemized estimates with configurable base fare, included distance, per-kilometer charge, discounts and minimum fare.
- Persist users, fare-setting versions, routes, fare calculations and activity logs in MySQL.
- Implement a role-protected REST API and responsive web interface.
- Demonstrate Node.js programming concepts, external APIs, testing and collaborative Git development.

## 2. Features and user roles

| Guest | Passenger | Administrator |
| --- | --- | --- |
| Home, About, Architecture and Fare Rates | Public information and calculator | System-wide dashboard and statistics |
| Calculate a route and estimated fare | Register, log in and log out | Role-protected account access |
| View route map and fare breakdown | Personal dashboard and read-only profile | Read-only user directory |
| Register or log in | Save, search, filter, view and delete own fare records | Review fare and route histories across users |
| | View stored route maps | Update versioned fare rules and review activity logs |

Deleting a fare does not delete its associated route history. Existing fare records retain the amounts and settings version originally used, even after an administrator changes active rates. Administrator records and statistics are not payment or revenue records.

### Local calculator suggestions

Starting Point and Destination offer a limited local directory of **42 entries**
(32 barangays and 10 landmarks) from the supplied lingayen-locations.json,
copied without changing its data to public/data/lingayen-locations.json.
The original source metadata is retained.
The supplied dataset cites the [PSA PSGC barangay directory](https://psa.gov.ph/classification/psgc/barangays/0105522000)
and [Municipality of Lingayen tourist spots](https://www.lingayen.gov.ph/tourism/tourist-spots/).
Credit for the referenced place information belongs to those sources. The
sourceReviewedOn values are supplied metadata, not a claim of independent
re-verification by this frontend implementation.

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
- These are directory names, not GPS fixes or verified routing results. All
  supplied entries have geocodingVerified: false; the dataset has no coordinates.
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

## 3. Website pages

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

## 6. Database structure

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

## 7. Fare calculation

The backend uses the active fare-setting version rather than hardcoded frontend totals.

1. Additional distance = maximum of zero and (route distance - included distance).
2. Additional charge = additional distance x per-kilometer rate.
3. Subtotal = base fare + additional charge.
4. Discount amount = subtotal x selected discount rate.
5. Total estimate = maximum of minimum fare and (subtotal - discount amount).

Example DEMO configuration: base fare PHP 15.00, included distance 1 km, additional rate PHP 5.00/km, minimum fare PHP 15.00, and 20% discounts for student, senior citizen and PWD categories. These are demonstration values; the Fare Rates page retrieves the current settings dynamically.

For a 1.537 km route, the regular estimate is approximately PHP 17.68. A student discount can reduce that estimate to the PHP 15.00 minimum. The backend handles monetary rounding; displayed distance is rounded for presentation.

![Student fare estimate](docs/screenshots/frontend/07_student_discount.png)

## 8. REST API endpoints

All endpoints below are relative to the application origin. Protected endpoints require `Authorization: Bearer <token>`. The server checks identity, role and record ownership; client-side navigation is not an authorization boundary.

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Server and database health |
| GET | `/api/map/config` | Public | Approved public map configuration |
| POST | `/api/auth/register` | Public | Register a passenger |
| POST | `/api/auth/login` | Public | Authenticate and issue JWT |
| GET | `/api/users` | Admin | List registered users |
| GET | `/api/users/:id` | Self / Admin | View a user profile |
| POST | `/api/routes/calculate` | Public | Route and fare preview; does not save |
| GET | `/api/routes` | Authenticated | Own route records or all for admin |
| GET | `/api/fares` | Authenticated | Own fares or all for admin |
| GET | `/api/fares/:id` | Owner / Admin | View a stored fare breakdown |
| POST | `/api/fares` | Authenticated | Recalculate and save a fare |
| DELETE | `/api/fares/:id` | Owner / Admin | Delete a saved fare |
| GET | `/api/settings/fares` | Public | Active fare rules and version |
| PUT | `/api/settings/fares` | Admin | Create a new active settings version |
| GET | `/api/admin/dashboard` | Admin | Global statistics and recent activity |

Example preview request:

```json
{
  "origin": "Pangasinan Provincial Capitol, Lingayen",
  "destination": "Lingayen Airport, Pangasinan",
  "discount_type": "student"
}
```

Valid discount categories are `none`, `student`, `senior` and `pwd`. The frontend sends the active settings version in `If-Match` for administrator updates. A stale version receives HTTP 409. Fare saves have bounded server-side duplicate protection; an optional `Idempotency-Key` may be supplied. Errors include validation, authentication, authorization, missing records, conflicts, rate limiting and temporary provider failures.

## 9. Security and data integrity

- Bcrypt password hashing (cost 10), JWT expiration enforcement, and database-verified account roles.
- Bounded authentication abuse limits, concurrent authentication controls, and rate limits for route calculation/saving.
- Parameterized SQL, input validation, safe DOM rendering, Content Security Policy and other security headers.
- Private files excluded from static serving; API responses use no-store caching headers.
- Transactional fare writes and settings version changes, rollback handling, and stale-edit detection.
- Ten-minute, process-local duplicate-save guard. It is not durable idempotency and resets when the process restarts.
- Provider pacing, bounded caches/queues and backoff during upstream throttling.
- Production demo identity restrictions, configurable verified MySQL TLS, and stdout logging.

See the [security and deployment review](docs/security-deployment-review.md) for findings, implemented fixes, remaining limitations and operator instructions. This is a source review and offline test report, not a penetration test or security certification.

## 10. ELEC 3 Node.js concepts

The original course mapping is retained below as a guide for explaining the implementation. Exact module details should be checked against the source before the live defense; this table is not a certification of the instructor's full case-study requirements.

| Concept | Example in TRIKE |
| --- | --- |
| Variables, constants, operators, conditionals and data types | Fare calculations in `src/services/fareService.js` |
| Arrays, objects, loops and functions | Fare rules, response data, history filtering and local demo seeding |
| Array methods and callbacks | Nominatim result mapping, frontend history filtering and data summaries |
| Node.js callback API | Development activity logging in `src/utils/fileLogger.js` |
| Synchronous and asynchronous programming | Environment configuration and async service requests |
| Promises and async/await | MySQL queries, external API fetches and provider queues |
| Error handling | `try/catch/finally`, centralized error middleware and transaction rollback |
| ES Modules | `import` / `export`, with `"type": "module"` in `package.json` |
| npm package management | `package.json`, `package-lock.json`, `npm ci`, package scripts |
| Built-in modules | `node:fs`, `node:path`, `node:events`, `node:crypto` |
| Express middleware | Authentication, validation, rate limits, authorization and error handling |
| REST API | GET, POST, PUT and DELETE routes |
| Testing | Node.js test runner, assertions, offline mocks and integration tests |
| Git collaboration | Feature branches, commits, pull requests and code review |

**CommonJS vs. ES Modules:** CommonJS uses `require()` and `module.exports`; this application uses ES Modules with `import` and `export`. ES Module file paths can be resolved with `import.meta.url` and `fileURLToPath`. CommonJS is discussed for comparison, not claimed as the application's primary module format.

## 11. Local installation (Windows PowerShell)

Prerequisites: a maintained Node.js 22.x release at or above 22.13.0 (22.17.0 was used in development), MySQL 8, Git, and a configured local database. The production start flag `--env-file-if-exists` was introduced in Node.js 22.9.0; ESLint 10 requires at least 22.13.0 on the Node.js 22.x line. Other Node.js release lines have not been tested for this project.

References: [Node.js CLI documentation](https://nodejs.org/download/release/v22.17.0/docs/api/cli.html) and [ESLint 10 migration guide](https://eslint.org/docs/latest/use/migrate-to-10.0.0).

```powershell
git clone https://github.com/JakeBernal/cs08-tricycle-fare-tracking.git
cd cs08-tricycle-fare-tracking
```

During review, the complete frontend/security implementation is on `feat/responsive-frontend`. If that branch has not yet been merged, switch to it before installing/running the complete application:

```powershell
git switch feat/responsive-frontend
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
| `npm.cmd run dev` | `node --watch --env-file=.env src/server.js` | Local development with automatic restart |
| `npm.cmd start` | `node --env-file-if-exists=.env src/server.js` | Normal startup; supports injected production environment |
| `npm.cmd test` | `node --test` | Automated tests |
| `npm.cmd run db:check` | `node --env-file=.env src/db/healthCheck.js` | Local database health diagnostic |
| `npm.cmd run seed` | `node --env-file=.env src/db/seed.js` | Isolated development demo only; do not run on existing or production data |

For example, the running application's health endpoint can be checked from a second terminal:

```powershell
Invoke-RestMethod http://localhost:3003/api/health | ConvertTo-Json
```

## 12. Environment configuration

Use [`.env.example`](.env.example) as the authoritative list of variables and their examples. The following groups summarize the configuration without exposing credentials.

| Variables | Purpose |
| --- | --- |
| `NODE_ENV`, `PORT`, `HOST` | Runtime mode and network binding |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `DB_SSL`, `DB_SSL_CA` | Verified database TLS when needed |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Private signing secret and explicit expiry (1s to 24h) |
| `NOMINATIM_BASE_URL`, `NOMINATIM_USER_AGENT` | Geocoding endpoint and identification |
| `OSRM_BASE_URL`, `OSRM_USER_AGENT` | Routing endpoint and identification |
| `MAP_TILE_URL`, `MAP_TILE_ATTRIBUTION_TEXT`, `MAP_TILE_ATTRIBUTION_URL` | Public map tile configuration and attribution; no private credentials |
| `EXTERNAL_API_TIMEOUT_MS` | External service timeout |
| `TRUST_PROXY` | Verified hosting proxy addresses/CIDRs only |
| `DEMO_ACCOUNTS_REVIEWED`, `DEPLOYMENT_MODE` | Production operator acknowledgements after actual verification |

Use a fresh high-entropy JWT secret of at least 32 characters for production. Do not publish passwords, JWTs, database connection strings or private map credentials.

## 13. Testing and development evidence

```powershell
npm.cmd test
npm.cmd audit --omit=dev
git diff --check
```


Latest recorded local test run (December 9, 2026):

| Verification | Result |
| --- | --- |
| Automated tests | 124 total; 122 passed; 0 failed; 2 intentionally skipped |
| Focused offline security tests | 17 passed (included in the full test count) |
| Production dependency audit | 0 vulnerabilities reported at time of audit |
| Local health check | Server running; database connected |
| Git whitespace check | Passed |

The two skipped tests are opt-in, write-based fare REST integration and transaction rollback suites. Use a separately approved isolated test database before enabling them. The security tests simulate database locking, rollback and provider failures; they are not evidence of real hosted concurrency, load or TLS testing.

Manual local evidence includes authentication, map rendering, route calculation, fare saving and deletion, fare-setting updates/restoration, and historical fare preservation. The final post-security browser regression and deployment checks remain to be completed and recorded.

| Database health | [Database verification](docs/screenshots/frontend/43_database_health_check.png) |
| Node.js compatibility | [Engine verification](docs/screenshots/frontend/44_node_compatibility_verification.png) |
| Location autocomplete | [Local suggestions](docs/screenshots/frontend/45_location_autocomplete.png) |
| Manual location input | [Manual entry](docs/screenshots/frontend/46_autocomplete_manual_input.png) |
| Autocomplete route | [Route calculation](docs/screenshots/frontend/47_autocomplete_route_calculation.png) |
| Mobile calculator | [Mobile calculator](docs/screenshots/frontend/48_autocomplete_mobile.png) |
| Mobile map | [Mobile map](docs/screenshots/frontend/49_autocomplete_mobile_map.png) |
| Latest automated tests | [Test results](docs/screenshots/frontend/50_autocomplete_test_results.png) |

### Screenshots

52 frontend evidence files were counted on December 9, 2026. See the [complete frontend screenshots folder](docs/screenshots/frontend/).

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

Review screenshots for sensitive values or personal data before making them public.

## 14. Deployment readiness and provider limitations

No public cloud deployment is claimed as of December 9, 2026. The proposed deployment is one Node.js/Express process serving the frontend and API over an HTTPS hosting edge, connected to hosted MySQL.

Before deployment:

- Select a suitable host and database, confirm costs and provider terms, and use one nonoverlapping application process/replica. Disable autoscaling and overlapping rollouts until shared state is implemented.
- Provision a fresh database with the verified schema and initial fare configuration. Do not import development users or run the public demo seed in production.
- Create a secure administrator through an authorized procedure, review all enabled accounts, rotate exposed development credentials and create fresh production credentials. Set the production acknowledgements only after actual review.
- Configure `NODE_ENV=production`, the host's `PORT`, `DEPLOYMENT_MODE=single-process`, verified database TLS when applicable, and appropriate proxy settings. Never disable certificate validation to bypass errors.
- Start using `npm start`, which supports injected environment variables without requiring a physical `.env` file.
- Verify HTTPS, proxy behavior, client IP handling, database connectivity, access control, logging, backups and live calculator/history behavior on the intended host.

Read the full [security-deployment review](docs/security-deployment-review.md) before opening public access.

Nominatim and OSRM requests are explicit, backend-mediated, paced and cached. Public routing services have no guaranteed production availability and may reject traffic. The local queues, rate limits, cooldowns and duplicate guard reset on process restart and are not shared across replicas. Use provider-approved alternatives for broader use, and verify applicable policies for the configured URLs before deployment.

Provider references: [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/), [OSRM API policy](https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy), [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/). Map data attribution: OpenStreetMap contributors; Leaflet renders the interactive maps.

## 15. Prototype vs. engineered implementation

This comparison illustrates architectural improvements over a generic simple prototype; it does not claim that a separate benchmark or measured AI baseline was tested.

| Aspect | Simple prototype | TRIKE implementation |
| --- | --- | --- |
| Fare rules | Hardcoded values | Database-backed versioned settings |
| Maps | Unguarded external requests | Backend requests with pacing, caching, timeouts and backoff |
| Authentication | Basic login | Bcrypt, JWT, role and ownership verification |
| Persistence | Temporary client data | MySQL transactions and historical records |
| Error handling | Generic failures | Validation, sanitized errors and status codes |
| Testing | Manual checks | Automated tests plus local manual evidence |
| Deployment | Local-only configuration | Environment-based runtime and documented production safeguards |

## 16. AI usage disclosure

AI assistance was used for architecture planning, scaffolding, implementation support, debugging, documentation, test development and security review. The team is responsible for reviewing the generated work, verifying functionality, documenting limitations and explaining the implementation during the presentation. Test evidence and Git commits distinguish verified work from proposed or pending tasks.

## 17. Contributors and collaboration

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

---

TRIKE is an academic route-based fare estimation and history system, not an official transport fare authority or live GPS tracking service.
