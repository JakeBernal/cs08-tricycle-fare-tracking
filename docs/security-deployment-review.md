<!-- CS-08 | ELEC 3 - Node.js | JesseZero2 | December 9, 2026 -->
# TRIKE security and deployment review

Review date: December 9, 2026. This is a source review with offline tests, not a
penetration test or certification. No deployment, credential rotation, database
writes, seeds, live provider requests, or screenshot changes were performed.
Actual environment values were not inspected. Existing API URLs, response bodies,
fare calculations, ownership behavior, and historical records are preserved.

## Findings and implemented fixes

| Priority | Confirmed finding | Change |
| --- | --- | --- |
| High | Login/registration had no abuse limits and could exhaust bcrypt workers. | Bounded process-local IP, normalized-account, application-wide, and concurrent-controller limits; 429 responses carry Retry-After. Unknown users perform a dummy bcrypt comparison. |
| High | A correctly signed JWT without exp was accepted. | Require integer iat/exp, valid positive safe user ID, nonfuture issuance, expiration after issuance, HS256, and at most 24 hours lifetime. Signing TTL must use explicit units from 1s to 24h. |
| High | Published seeded identities could authenticate in a public installation. | In production, registration, login, and protected authentication reject the reserved example.invalid domain used by the seed. Startup requires explicit credential-review acknowledgement. No account records are changed. |
| High | UI settings version checks raced with another administrator's update. | Updated UI sends optional If-Match: "VERSION". Within the transaction, updates first lock the same oldest retained settings row, then lock/read active state and reject stale versions with 409 before any write. GET/PUT include ETag. |
| High | Rollback failures could return uncertain connections to the pool. | Fare creation, deletion, and settings updates discard a connection after failed rollback. Settings notifications occur after commit and cannot turn a committed update into an apparent failure. |
| High | Reloads, concurrent requests, or other clients could bypass UI duplicate-save protection. | Server-side per-owner, normalized origin/destination/category guard covers in-flight and subsequent equivalent saves for ten minutes after completion. Optional Idempotency-Key is validated and cannot be reused for another retained submission. Duplicates return 409, not a fabricated successful save. |
| High | Malformed JSON parser errors could echo submitted content. | Public parser-error messages are fixed strings; unexpected 5xx errors remain sanitized. |
| Readiness | Cloud startup required a physical .env and bound only to loopback. | npm start tolerates a missing .env, uses injected environment variables, honors PORT, defaults to 0.0.0.0 in production, and supports SIGTERM/SIGINT shutdown. |
| Readiness | Connection waiting was unbounded; remote MySQL TLS was not configurable. | Pool remains at 10 connections with at most 50 queued acquisitions. DB_SSL=true enables certificate and hostname verification, with optional DB_SSL_CA. |
| Readiness | Provider throttling did not pause subsequent uncached requests. | Nominatim and OSRM honor 429/503 cooldown signals and Retry-After (60-second minimum, one-hour maximum), without automatic retries. Queued uncached calls during cooldown fail safely. |
| Readiness | Browser hardening and private API cache protection were absent. | Add CSP, nosniff, frame denial, permissions policy, tile-compatible referrer policy, no-store API responses, and HSTS on secure production requests. |
| Readiness | Production activity file appends assume durable writable storage. | Production writes supplemental JSON activity to stdout for host collection. Transactional activity_logs in MySQL remain the authoritative activity records. Development file logging remains intact. |

### Existing protections verified

- Passwords are bcrypt hashes at cost 10. Registration enforces 8 characters and
  at most 72 UTF-8 bytes; name and email lengths are validated. Public registration
  always selects passenger, ignoring a submitted role.
- Authentication re-reads the account from MySQL on every protected request; a
  role asserted in the JWT or browser storage does not grant administrator access.
  Unknown database roles and missing accounts are denied.
- Passenger profiles check account ownership. Fare detail/list/deletion and route
  history use bound owner IDs. Administrators retain existing cross-account access.
- Dynamic SQL clauses are selected by server-side role checks; user values use
  placeholders. Fare amounts are computed on the server, never accepted from the
  client. Route, fare, and activity writes share a transaction.
- User text uses textContent/safe DOM construction. Leaflet attribution HTML is
  generated from DOM properties; its URLs must be HTTPS. Leaflet remains pinned
  with SRI. The CSP intentionally permits inline styles for Leaflet, not inline
  scripts; its external script/style allowance is limited to the existing CDN.
- Express serves only the absolute ESM-resolved public directory, with dotfiles
  denied. No repository-root static mount exists. Offline HTTP checks deny .env,
  .git, source, package metadata, and logs. Only .env.example is tracked among
  environment files. This review did not read secret values or scan Git history.
- JWTs travel in explicit Bearer headers, not automatically attached auth cookies;
  no permissive cross-origin API policy was added.

## Limits, compatibility and remaining risks

### Authentication and credentials

Login limits count all attempts, including successful ones: 30 per IP per 15
minutes, 15 per normalized email per 15 minutes, and a shared authentication cap
of 120 per minute. Registration permits 5 attempts per IP per hour. At most eight
login/registration controllers run concurrently. A full limiter key store fails
closed rather than allocating indefinitely. A shared IP can hit these limits;
email-based limits can be abused to temporarily deny login to a known account.
Production still needs edge-level rate controls and monitoring.

Existing registration 409 responses disclose whether an email is registered.
This contract was preserved. Tokens have no per-session revocation store:
browser logout clears local storage but a copied token remains usable until
expiry, account denial, or server-side key rotation. Session storage reduces
persistence but does not protect tokens from an XSS vulnerability. MFA, recovery,
email verification, and password editing were not added.

DEMO_ACCOUNTS_REVIEWED=true is an operator attestation, not proof of fresh
credentials. Domain blocking protects the actual seeded namespace; it does not
identify renamed demo accounts or reused publicly known passwords on other
accounts. Before public access, review every enabled identity and replace all
known demo passwords through a separately authorized operator process. Preserve
historical fares and ownership IDs; do not delete seed users merely to clean up
history. Rotate previously exposed database credentials and JWT signing material
manually. Do not copy the development database or .env into a public deployment
without that review. No secrets were rotated by this audit.

### Settings and write integrity

Updated TRIKE UI requests are protected by a transaction-checked If-Match header.
Legacy clients omitting it remain supported and intentionally use serialized
last-write-wins behavior. Integrations should send the header to reject stale
edits. Historical settings are retained and historical fare values are never
recalculated. A missing or multiply active settings state is rejected; it is not
silently repaired.

The stable-row lock assumes that retained fare_settings rows are not deleted by
out-of-band writers. All affected tables must use InnoDB and have the existing
constraints/foreign keys. Verify their engines and backup/restore behavior before
hosting; no real database integration or concurrency load test was performed.
Connection loss during COMMIT still has an uncertain outcome; check records
before retrying. No application can infer that outcome from a disconnected
response alone.

The duplicate guard is bounded to 1,000 retained submissions and ten minutes
after completion; it stores hashes and request state, not JWTs or response bodies.
At capacity it rejects new saves with 503 rather than evicting protected entries.
It also blocks intentional identical saves during that window. Rejected 4xx
inputs release the guard; uncertain server failures retain it. Restarting the
process loses this state. This is **not durable exactly-once delivery**, and the
optional key does not replay an old success response. For uncertainty, inspect
history instead of repeatedly saving. Durable cross-restart idempotency needs a
separately approved persistent design/schema change.

### Provider and process assumptions

Existing geocoding/routing are explicit user-submitted operations. Nominatim
serializes application requests with at least 1,100 ms spacing, a ten-request
queue, and a bounded 24-hour result cache. OSRM uses a shared serialized queue
with at least 1,100 ms spacing, at most ten distinct pending requests, same-key
coalescing, and a bounded five-minute cache. Calculation/save admission additionally
permits 20 requests per IP per minute. Caches and queues are in memory.
No autocomplete, background searches, tile prefetch, bulk download, simulated
successful routes, or automatic upstream retries were introduced.

Run exactly one process, worker, replica, and nonoverlapping provider caller for
this application. Production requires DEPLOYMENT_MODE=single-process and rejects
obvious multi-worker environment configurations. That cannot detect multiple
containers/machines, a rolling-deployment overlap, or a different application
using the same providers. Disable horizontal autoscaling and overlapping rollouts
until shared rate limiting, shared duplicate protection, and provider-approved
capacity are implemented. Restarts lose caches, cooldowns and abuse counters.
No high-availability or high-traffic deployment is approved by these checks.

The approved limited academic use of public Nominatim remains subject to its
application-wide maximum of one request/second, identification, attribution,
moderate explicit user searches, caching, and provider-switching requirements.
The [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/)
also prohibits autocomplete and systematic searches. Use a meaningful application
User-Agent and operator contact information, never a generic HTTP-client identity.

The [OSRM project's policy](https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy)
points to the current operator. The [operator's English policy](https://routing.openstreetmap.de/about.html)
states one request/second maximum, attribution, identification, no scraping/heavy
use, and a map-fix link. Its linked full German policy was access-denied during
this review; the operator must review it before public use. The default demo
endpoint is not a production SLA. Recheck which operator serves the chosen base
URL and its applicable policy. No live route or geocode requests were made.

[OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) requires
HTTPS, visible attribution, normal browser cache behavior, a valid Referer, and
no bulk/prefetch downloads. Existing Leaflet maps keep these behaviors. The new
strict-origin-when-cross-origin policy sends an origin Referer. Provider URLs
remain server-configurable; public tile configuration must never contain private
API credentials. Consider a suitable hosted/self-hosted provider for wider use;
no provider migration or paid service was provisioned.

## Deployment requirements and manual operator actions

1. Use a maintained supported Node.js release (the project environment is
   22.17.0; the optional env-file flag requires at least 22.9) and the existing
   lockfile. No packages were added. A separate dependency-advisory audit and
   patch review remain operator tasks; this review does not assert zero CVEs.
2. Provision/approve hosting separately. Set NODE_ENV=production explicitly.
   Supply PORT through the host; HOST defaults to 0.0.0.0 in production.
   npm start accepts injected variables without a .env file. See the
   [Node CLI documentation](https://nodejs.org/download/release/v22.17.0/docs/api/cli.html).
   Never run database seeds against a production installation.
3. Supply a fresh high-entropy JWT_SECRET (at least 32 characters), explicit-unit
   JWT_EXPIRES_IN from 1s to 24h, and server-only DB configuration. After actual
   credential/account review, set DEMO_ACCOUNTS_REVIEWED=true. After enforcing
   single-process hosting, set DEPLOYMENT_MODE=single-process. Do not set these
   acknowledgements simply to bypass a startup failure.
4. Set DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME for the approved MySQL service.
   Use a least-privilege account, private networking, InnoDB, verified backups,
   and DB_SSL=true for remote encrypted connections where supported. Supply the
   service CA through DB_SSL_CA if required; never disable certificate or
   hostname verification to work around a mismatch. The pool uses ten connections
   and a bounded waiting queue. Check service connection quotas and graceful
   shutdown behavior. No actual hosted connection was tested. See
   [MySQL2 SSL documentation](https://github.com/sidorares/node-mysql2/blob/master/website/docs/documentation/ssl.mdx).
5. Terminate HTTPS at the hosting edge and enforce HTTP-to-HTTPS there. Keep
   internal HTTP private. TRUST_PROXY defaults to false. Configure only the real
   proxy address/CIDR list after verifying that the edge strips untrusted
   forwarded headers. Blanket true and numeric hop-count settings are rejected.
   Verify req.secure/HSTS, rate-limit client IP handling, host routing, and
   certificate behavior on the intended host. No TLS deployment was tested.
6. Provide valid provider URLs and identifying User-Agents in server environment
   variables. Keep geocoding/routing on the backend. Maintain attribution and the
   map-fix link. Recheck current provider terms before opening public access.
7. Configure platform stdout collection, log access, retention, and rotation.
   Production supplemental file logging is disabled; cloud local disks may be
   ephemeral. MySQL activity logs need backups/retention too. There is no new
   upload/object-storage feature, so no durable binary assets should be written
   to the application's runtime filesystem.
8. Restart the designated local server when ready to verify these backend
   changes. Do not kill unrelated Node processes. Use existing accounts to check
   guest/passenger/admin boundaries and expiry. On a separately approved test
   database, verify two administrator settings confirmations against the same
   version produce one success and one 409; verify old fare amounts remain
   unchanged. Check repeated save 409 responses and history before any retry.
   Real write-based verification remains the operator's responsibility.

## Verification evidence

- Focused offline security suite: **17 passed, 0 failed** using
  `node --test tests/securityDeployment.test.js`.
- `node --check` passed for **24 changed/new JavaScript files**.
  `git diff --check` passed (only ordinary Windows LF/CRLF notices).
- Full `npm.cmd test` ran **once**: **111 total, 109 passed, 0 failed,
  2 intentionally skipped**. The existing write-based integration opt-in was
  not enabled.
- HTTP checks use an ephemeral loopback test app and a pool whose query,
  execute, and acquisition methods are replaced by fail-closed stubs.
  Transaction tests simulate rows, locks, commit, rollback and failures.
- Real DB concurrency, hosted MySQL/TLS, edge HTTPS/proxy settings, production
  credentials, dependency advisories, and live provider behavior remain unverified.
  Source safeguards are ready for operator review, not authorization to deploy.

## Changed files

- New: `src/config/security.js`, `src/middleware/rateLimit.js`,
  `src/middleware/saveProtection.js`, `src/utils/providerBackoff.js`,
  `tests/securityDeployment.test.js`, and this report.
- Runtime: `src/app.js`, `src/server.js`, `src/config/env.js`,
  `src/db/pool.js`, `package.json`, and `.env.example` (examples only).
- Authentication and APIs: `src/controllers/authController.js`,
  `src/middleware/auth.js`, `src/middleware/errorHandler.js`,
  `src/controllers/fareController.js`, `src/controllers/settingsController.js`,
  `src/routes/authRoutes.js`, `src/routes/fareRoutes.js`,
  `src/routes/routeRoutes.js`.
- Providers/logging: `src/services/nominatimService.js`,
  `src/services/osrmService.js`, `src/utils/providerQueue.js`,
  `src/utils/fileLogger.js`.
- Frontend request headers only: `public/js/api.js`,
  `public/js/admin-settings.js`, `public/js/calculator.js`.

No database schema, actual environment file, package dependency, HTML/CSS layout,
existing screenshot, or historical record was modified.

## December 10, 2026: trusted local MySQL RSA authentication fix

The operator reported PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED after a laptop/MySQL
restart and a successful diagnostic using an independently obtained trusted
server public key. These are operator-provided observations, not a new live
connection test. MySQL's caching_sha2_password cache can mask the full RSA
authentication path until restart. mysql2 3.26.1 disables unverified public-key
retrieval by default; see the [official advisory](https://github.com/sidorares/node-mysql2/security/advisories/GHSA-cc6q-ch5m-cffx).

Implemented changes:

- Optional DB_SERVER_PUBLIC_KEY_PATH is an absolute filesystem path. The new
  databaseAuthenticationOptions startup helper uses node:fs, node:path and
  node:crypto to read and validate a PEM RSA public key of at least 2048 bits.
  Private keys and other algorithms are rejected. mysql2 receives the normalized
  public PEM in serverPublicKey through the existing dbConfig/pool spread.
- The option is allowed only for NODE_ENV=development and explicit loopback
  hosts 127.0.0.1 or ::1. Hostnames, remote hosts and production/test modes cannot
  use it, including when TLS is also requested. It never enables
  allowPublicKeyRetrieval, which is now explicitly false in every configuration.
- Missing, unreadable or invalid configured files stop startup with a sanitized
  message without filesystem paths, PEM contents or underlying crypto errors.
  No silent fallback or network key discovery is introduced.
- Existing TLS configuration is unchanged: rejectUnauthorized and verifyIdentity
  remain true, and optional DB_SSL_CA escaped newlines are preserved. This fix
  does not add a new global TLS enforcement gate for configurations without a
  pinned key; deployment operators must still require DB_SSL=true remotely.

Operator actions and limitations:

1. In the private .env, manually add DB_SERVER_PUBLIC_KEY_PATH with the absolute
   path to the already trusted public key. Expand the Windows LOCALAPPDATA
   directory yourself; percent-variable expansion is not provided by Node's
   environment-file loader. Keep NODE_ENV=development and DB_HOST=127.0.0.1 for
   the confirmed local setup. Neither .env nor the operator's key was inspected.
2. Keep the file outside the repository/public directory with appropriate local
   filesystem permissions. A structurally valid key is not proof of trust: the
   operator must obtain it from the actual server, not an unauthenticated peer.
   A mismatched key fails authentication; no unverified replacement is fetched.
3. Restart only the designated Node application after the manual change and
   inspect http://localhost:3003/api/health (read-only). Repeat after the next
   normal computer/database restart. Do not seed or change MySQL accounts.
   Persistence against an actual restart remains an operator verification task.
4. RSA pinning protects authentication, not subsequent SQL traffic. Remote and
   production MySQL require verified TLS and omission of the local key option.
   No certificate verification is disabled. If the server rotates its RSA key,
   obtain the new trusted key out of band and restart the app after review.

Targeted verification (actual results):

- node --test tests/databaseAuthentication.test.js: **12 passed, 0 failed**.
  Temporary generated public keys cover valid SPKI input, IPv4/IPv6 loopback,
  missing/directory/unreadable files, malformed/oversized/private/non-RSA/weak
  keys, mode/host restrictions, startup options and unchanged verified TLS/CA.
- node --check passed for the new helper, src/config/env.js and the new test.
- Safe npm test ran once: **136 total, 134 passed, 0 failed, 2 intentionally
  skipped**. RUN_FARE_API_INTEGRATION=0 and DB_SERVER_PUBLIC_KEY_PATH was cleared
  for the test subprocess; no actual operator key, database or provider was used.
  Actual full output is [test-results.txt](test-results.txt). Existing skipped
  write-based suites remain opt-in and disabled.
- git diff --check passed. Earlier verification sections above are historical.

Task files: src/config/databaseAuthentication.js (new), src/config/env.js,
.env.example, tests/databaseAuthentication.test.js (new), README.md, this report,
and docs/test-results.txt. src/db/pool.js already spreads dbConfig and did not
need changes. Pending academic changes, dependencies, screenshots, database,
schema, accounts, authentication plugins and actual environment files are preserved.
