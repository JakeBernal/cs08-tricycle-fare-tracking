# TRIKE CS-08 V2 — functional and runtime review

CS-08 | ELEC 3 - Node.js | JesseZero2 | December 16, 2026

Branch: `feature/passenger-verification`. Local review, including the approved fare correction.

## Evidence and limits

- **Passed:** `npm test`: 361 reported, 359 passed, 0 failed, 2 skipped. The 355 existing passes remain, with four additional tests in `tests/v2RuntimeReview.test.js`. Focused run: 155/155. `node --check` passed on the 26 changed/new JavaScript files. `git diff --check` passed.
- **Passed:** One-off headless Chrome walkthrough of all ten HTML pages, using `tests/helpers/portalHarness.js`, the real Express application, JWT middleware, `verifiedRuntimePool` and in-memory SQL/TLS/provider fixtures. All 33 explicit API method/path pairs returned the success codes below. The health probe was called directly from the browser. The other 32 were observed through page interactions. No uncaught page exceptions; 809 verified connection checkouts, 809 releases. No missing local HTML links/assets or duplicate IDs in the static check.
- **Fixed:** Rows marked **F** passed after a correction in this combined change. **P** means passed locally. These results cover specific tested scenarios, not every possible input.
- **Requires hosted verification:** Every row needs its hosted dependencies checked as applicable. **H1** = actual Render environment, TLS, TiDB account, grants, schema, SQL and latency; **H2** = synthetic evidence, storage, reviewer and access lifecycle; **H3** = Leaflet CDN, tiles, provider matching/availability and road geometry; **H4** = operator-approved staging writes and persistence across reloads. No live database writes or public provider searches were made.
- **Unable to verify here:** the original hosted 500's cause, Render logs/configuration, billing controls, actual TiDB execution and contention, live provider results, physical mobile devices, and the two Member 2-only integration tests. Chrome blocked external resources; map fallback was exercised, not live rendering. No instructor sign-off is implied.

## Endpoint and frontend matrix

All paths below are relative to `/api`. `:id` identifies the resource immediately preceding it.

| # | Method and path | Consumer / contract exercised | Local | Hosted |
|---:|---|---|---|---|
| 1 | `GET /health` | Render probe; no UI dependency, direct browser check | P 200 | H1 |
| 2 | `GET /map/config` | `map.js` public tile configuration, unavailable-library fallback | P 200 | H1 H3 |
| 3 | `POST /auth/register` | `register.js` four categories, consent, sample attachment, login redirect | P 201 | H1 H2 H4 |
| 4 | `POST /auth/login` | `login.js` passenger/admin landing, limited activation | F 200 | H1 H2 |
| 5 | `GET /users` | `admin.js` owner labels for fares/routes, administrator only | P 200 | H1 |
| 6 | `GET /users/:id` | `auth.js` session verification, profile and activation | F 200 | H1 H2 |
| 7 | `GET /settings/fares` | `fare-rates.js`, `calculator.js`, `admin-settings.js` numeric rules, version and timestamps | F 200 | H1 |
| 8 | `PUT /settings/fares` | `admin-settings.js` review, cancel, confirm, `If-Match`, version and audit | F 200 | H1 H4 |
| 9 | `POST /routes/calculate` | `calculator.js` guest/verified preview, automatic discount and provider errors | F 200 | H1 H3 |
| 10 | `GET /routes` | `passenger-data.js`, `admin.js` owned/global route history and retained route | P 200 | H1 H3 H4 |
| 11 | `POST /fares` | `calculator.js` locked eligibility recheck, recalculation, snapshot, duplicate protection | F 201 | H1 H3 H4 |
| 12 | `GET /fares` | `passenger-data.js`, `admin.js` dashboard, history, global list | P 200 | H1 H4 |
| 13 | `GET /fares/:id` | `history.js`, `admin.js` stored breakdown and ownership | P 200 | H1 H4 |
| 14 | `DELETE /fares/:id` | `history.js` cancel/confirm, route retained | P 200 | H1 H4 |
| 15 | `GET /eligibility/config` | `register.js`, `eligibility.js`, `admin-eligibility.js` categories, limits and sample catalog | P 200 | H1 H2 |
| 16 | `GET /eligibility/me` | `eligibility.js` effective category and dashboard access | F 200 | H1 H2 |
| 17 | `GET /eligibility/applications` | `eligibility.js` passenger application history and paging | P 200 | H1 H2 |
| 18 | `GET /eligibility/applications/:id` | `eligibility.js` application, documents and audit events | P 200 | H1 H2 |
| 19 | `POST /eligibility/applications` | `eligibility.js` draft and linked resubmission | P 201 | H1 H2 H4 |
| 20 | `POST /eligibility/applications/:id/documents` | `eligibility.js` + `api.js` binary upload, type and revision | P 201 | H1 H2 H4 |
| 21 | `DELETE /eligibility/applications/:id/documents/:documentId` | `eligibility.js` draft removal, private content no longer available | P 200 | H1 H2 H4 |
| 22 | `POST /eligibility/applications/:id/submit` | `eligibility.js` current draft, evidence and revision checks | P 200 | H1 H2 H4 |
| 23 | `POST /eligibility/applications/:id/withdraw` | `eligibility.js` passenger cancellation/confirmation | P 200 | H1 H2 H4 |
| 24 | `GET /eligibility/documents/:id/content` | `eligibility-ui.js` owner/reviewer private preview, fullscreen, no-store and Blob cleanup | F 200 | H1 H2 |
| 25 | `GET /admin/dashboard` | `admin.js` administrator gate, recent fare PHT and activity | F 200 | H1 |
| 26 | `GET /admin/summary` | `admin-portal.js` counts, category chart, recent activity | F 200 | H1 |
| 27 | `GET /admin/accounts` | `admin-portal.js` filters, paging and consistent activation | F 200 | H1 H2 |
| 28 | `GET /admin/accounts/:id` | `admin-portal.js` details, prior decisions, delayed-response isolation | F 200 | H1 H2 |
| 29 | `GET /admin/activities` | `admin-portal.js` merged events, search, action and PHT dates | P 200 | H1 |
| 30 | `GET /admin/eligibility/applications` | `admin-eligibility.js` reviewer filters, counts, current evidence types | F 200 | H1 H2 |
| 31 | `GET /admin/eligibility/applications/:id` | `admin-eligibility.js` applicant, validity, history and documents | P 200 | H1 H2 |
| 32 | `POST /admin/eligibility/applications/:id/decision` | `admin-eligibility.js` rejection/reason, checklist, PHT validity, approval and replacement | F 200 | H1 H2 H4 |
| 33 | `POST /admin/eligibility/applications/:id/revoke` | `admin-eligibility.js` current or recovered approval, limited access restored | F 200 | H1 H2 H4 |

## Workflow results

| Workflow | Local result and regression evidence |
|---|---|
| Registration and Declaration and Agreement | **P** Regular, Student, PWD, Senior; consent required in UI/API, password confirmation and byte limits, Student enrollment through the selected PHT date. All four registered through Chrome using fictional data. |
| Authentication and activation | **F** Missing eligibility profile plus an orphan approval previously gave a verification-required passenger access to history. Activation and admin reporting now follow the same profile requirement as fare eligibility. Legacy accounts keep their existing access. Invalid JWTs, incorrect roles and unauthorized evidence reads tested. |
| Evidence and review | **F** Chrome rejected fullscreen on a native dialog; fullscreen now targets its inner content. Removed draft evidence types no longer appear as current evidence in the queue. Historical events remain. Synthetic samples, binary validation, ownership, reviewer designation, integrity, retention, quotas and private/no-store headers covered. |
| Decisions and renewals | **F** Recovered approvals could grant access but fail revocation (409) and block replacement (503). Reviewer transactions now lock the unique approved row, including expired rows occupying the key. Tests cover rollback, stale revisions, rejection, withdrawal, resubmission, supersession and revocation. An expired approval end time is rejected by the form as well as the API. |
| Discounts, preview and saving | **F** Reproduced missing provider settings causing 500 despite working map configuration/rates. Staging defaults and sanitized operation diagnostics retained. Guest estimates, Regular and all three automatic categories, minimum fare, rounding, forged fields, revoked/expired eligibility, rollback and saved amounts covered. No fare formula changes. |
| Passenger history | **P** List, fare detail, route detail, cancellation, deletion, retained route and account isolation. Historical values survive later settings/eligibility changes. |
| Administrator sections | **F** All seven opened in Chrome: Overview, Registered users, Passenger verification, Saved fares, Route history, Fare settings, Activity logs. A delayed response for account A no longer overwrites account B after closing and reopening the dialog. |
| Time and runtime | **F** Staging returns date strings. Recent admin fares previously displayed “Time unavailable”; recent fares and settings now use timestamp epochs and ISO UTC. PHT rendering and date boundaries checked. Checked-out native connections retain transaction methods; wrapper calls use `execute` or `getConnection`. |

## Provider and deployment gates

- [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/): deliberate low-volume, user-triggered use only. Maximum one request/second across the app, identifying User-Agent, attribution, caching, no public autocomplete, bulk searches or personal data. Suggestions are local. `NOMINATIM_BASE_URL` defaults to `https://nominatim.openstreetmap.org` on synthetic staging.
- [OSRM demo policy](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) and [operator terms](https://fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/): reasonable non-commercial use, one routing request/second, attribution and map correction link. `OSRM_BASE_URL` defaults to `https://router.project-osrm.org` on synthetic staging. Routes are road estimates. **Resolve before public demo use:** the linked operator terms require a reachable website operator email. None was found in the public HTML; obtain an approved public project contact before publishing one. Confirm the actual configured provider and its terms.
- One process/instance only. Both requests used `CS08-Tricycle-Fare-Tracking/1.0` in a loopback HTTP check. Configure the identifying agent with approved operator contact information. Each provider made two requests for three calls including a repeat; observed gaps were 1,078 ms and 1,070 ms respectively (configured 1,100 ms start spacing). Default timeout: 8,000 ms per provider call. Tested timeout, throttle/backoff, malformed configuration and upstream failures. No automatic failover. Explicit provider settings take precedence.
- Original incident: match `ff86988e-0fa4-4b15-bb05-927c77771f55` to Render logs for 2026-12-16 12:44 UTC. Earlier logs may only report `api.request`/`UNKNOWN`. Do not infer the original cause from the offline reproduction. For new failures use `X-Request-ID`, allowlisted operation, error code, errno and SQL state only.

## One release sequence — operator approval required

Run only after review and explicit authorization. This is a single commit for the approved correction and final review. Start with an empty index on the named branch. Stop on any unexpected status, staged file, failed check or remote divergence. An unrelated pre-existing untracked file beginning `actional private document storage` remains untouched; review privately, do not stage indiscriminately.

```powershell
git status --short --branch
git diff --cached --stat
git diff --check
git add -- docs/staging-blob-storage.md docs/v2-runtime-review.md
git add -- public/admin.html public/css/admin.css public/js/admin-eligibility.js public/js/admin-portal.js public/js/eligibility-ui.js
git add -- src/config/mapConfig.js src/controllers/adminController.js src/controllers/fareController.js src/controllers/routeController.js src/controllers/settingsController.js
git add -- src/middleware/auth.js src/middleware/errorHandler.js src/utils/runtimeError.js
git add -- src/services/adminPortal.js src/services/approvalLookup.js src/services/eligibilityQueries.js src/services/eligibilityService.js src/services/nominatimService.js src/services/osrmService.js src/services/passengerActivation.js
git add -- tests/adminPortal.test.js tests/approvalRecovery.test.js tests/automaticDiscounts.test.js tests/fareRuntime.test.js tests/v2RuntimeReview.test.js tests/verificationReviewUi.test.js tests/helpers/eligibilityDatabase.js tests/helpers/verifiedRuntimeFixture.js
git diff --cached --check
git diff --cached --stat
git diff --cached
git commit -m "fix: stabilize V2 fare providers, verification recovery and admin runtime workflows"
git push origin feature/passenger-verification
git rev-parse HEAD
```

1. Before pushing, confirm manual deployment on the **existing V2 Render Free service**. Confirm the linked feature branch, one instance/process, `npm ci --omit=dev`, `node src/server.js`, `/api/health`, supported Node version and the existing TiDB zero-spend cap. Privately check the staging identity, TLS, marker, synthetic-only database storage and provider configuration against `docs/staging-blob-storage.md`. No migration, grants, credential changes, seed, reset, paid worker or keep-alive job.
2. After deployment approval, use **Manual Deploy → Deploy a specific commit** and select the reviewed SHA. Verify the served SHA and HTTP 200 from `/api/health`, `/api/map/config`, `/api/settings/fares` and `/api/eligibility/config`.
3. In a private browser, open `/calculator.html` as guest and then as an approved Senior. Calculate **Pangasinan School of Arts and Trades → Pangasinan State University, Lingayen**. Verify real matches, route geometry, attribution, category, rate, minimum adjustment and total. Test Regular, Student and PWD with approved test accounts. Check `/dashboard.html` and `/history.html` access for limited accounts.
4. With separate staging-write approval, repeat signup and the synthetic evidence lifecycle (preview reads also create audit events), rejection/resubmission, withdrawal, approval, expiry/revocation, one save and history comparison. Use only disposable staging records for an authorized deletion. Verify all seven `/admin.html` sections, filters, private preview, PHT, and versioned settings only if a settings write is authorized. Check for sanitized errors and confirm spend remains capped.
5. If smoke checks fail, stop rollout, retain the failing request ID and request operator approval to return the same service to the previous known-good SHA. Do not alter the database to recover the service.
