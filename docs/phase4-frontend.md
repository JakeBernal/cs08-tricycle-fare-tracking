# Phase 4: administrator dashboard and history navigation

CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
Contributor: JesseZero2 | December 9, 2026

## Passenger history refinement

Fare and route View buttons now retain their original trigger, highlight the
selected row, and scroll the populated details panel into view. Scrolling is
smooth normally and immediate when reduced motion is requested. Close details
restores the original View button's keyboard focus and saved scroll coordinates.
Filters, section switches, and record refreshes clear a stale selection.

The shared detail-navigation helper also serves administrator history. Leaflet
exposes a small resize method, called after a stored map becomes visible and on
the following animation frame. Historical amounts, request contracts, and stored
GeoJSON are unchanged. No geocoding/routing requests were added.

## Administrator authorization and APIs

The administrator page first verifies its own account with the existing
`GET /api/users/:id` session utility. Guests return to login; verified passengers
return to their dashboard. It then requires a successful, server-authorized
`GET /api/admin/dashboard` response before requesting global records. Backend
authorization remains the actual security boundary. A protected 403 hides the
administrator content; existing protected 401 session clearing is reused.

The dashboard uses only existing endpoints:

| Endpoint | Frontend use and scope |
| --- | --- |
| `GET /api/admin/dashboard` | Global registered-user, passenger, administrator, saved-estimate counts, and estimated fare sum; latest 50 recent fares and 50 activity logs |
| `GET /api/users` | Read-only registered accounts, with local name/email/ID search and role filtering; the existing API returns the full user list |
| `GET /api/fares` | Newest 100 saved estimates across accounts, with search/category/sort controls and actual account IDs/names |
| `GET /api/fares/:id` | Historical itemized amounts and original settings-version reference |
| `GET /api/routes` | Newest 100 stored route records, including retained routes after fare deletion |
| `GET /api/settings/fares` | Active rules and version, plus fresh-version checks before reviewing/submitting edits |
| `PUT /api/settings/fares` | Explicitly confirmed new active settings version, using only the seven existing numeric fields |
| `GET /api/map/config` | Existing public tile configuration, used only when opening available stored geometry |

Global dashboard statistics are not derived from the limited fare list. Record
searches and sorting operate only on loaded lists; the UI labels the 100-record
fare/route limits and 50-entry activity limit. The overview shows up to five of
the recent fare records. Saved estimates are not payments or completed trips.
All displayed timestamps reuse Philippine-time formatting.

Historical details reuse the existing currency, date, category, itemized-value,
and stored-geometry helpers. They never load current settings to recalculate a
fare. Discount-rate/minimum-fare amounts not stored directly in a fare row remain
unavailable. An associated route may be outside the newest 100 routes; missing or
invalid geometry is explained without regenerating it. Maps use the existing
pinned Leaflet files and visible OSM attribution.

## Fare settings changes

Validation matches the existing backend validator: finite nonnegative numbers;
money fields up to 99,999,999.99 with two decimals; included distance up to
99,999.999 with three decimals; discounts from zero to 100 with two decimals.
No new relationships or fare rules are imposed by the frontend.

Review changes checks the current version and presents each changed value in a
native confirmation dialog, with Cancel focused first. Confirm update checks the
version again, then submits a single authenticated PUT. The existing controller
deactivates prior settings and inserts a new row transactionally; old settings
rows and saved historical fare amounts remain intact. The returned active version
is displayed and dashboard statistics/activity are refreshed. Dashboard refresh
preserves unsaved edits; Reload settings asks before discarding them.

Duplicate submissions are blocked. An uncertain update outcome blocks further
updates until Reload settings succeeds; no automatic PUT retry is performed.
The existing API has no expected-version/conditional-update parameter, so the
read-before-write checks cannot guarantee atomic conflict detection between
simultaneous administrators. No new endpoint, lock, schema change, or server
behavior was introduced to address that limitation.

## Offline verification

- `npm.cmd test` ran once at completion: **87 passed, 0 failed, 2 intentionally
  skipped** (89 tests total). Changed JavaScript syntax checks and
  `git diff --check` passed.
- Thirteen focused Node tests cover settings payloads, parity with backend
  validation, immutable review snapshots, administrator record normalization,
  passenger ownership preservation, user filters, dashboard response validation,
  administrator/guest/passenger guards, detail navigation, and mutation scope.
- Fifty-two focused Chromium checks verify the requested passenger fare/route
  navigation changes at 390/1440px with normal and reduced motion: actual scroll
  and focus restoration, selected-row state, visible stored maps, resizing, and
  absence of new provider/current-settings requests. Completed earlier browser
  suites were not repeated.
- One hundred eighteen administrator browser checks passed at 360/390/768/1440px:
  authorization ordering, global versus loaded totals, responsive sections,
  safe rendering, search/role filters, historical values/maps, activity logs,
  settings validation and review/cancel, numeric authenticated payloads,
  duplicate prevention, version conflicts, uncertain outcomes, 403, missing
  settings, empty/partial failures, and preservation of unsaved drafts.
- Browser fixtures are under `tests/browser/phase4-*`, outside `public/`. To run
  them, temporarily copy each HTML/JS fixture to its corresponding
  `public/_phase4-*` filename, along with SRI-verified Leaflet 1.9.4 JS/CSS as
  `_phase4-leaflet.js` and `_phase4-leaflet.css`. Use a separate test browser
  profile: fixtures reset sessionStorage. Open `_phase4-history-ux.html` or
  `_phase4-admin-check.html`, or use Chromium headless with a 30-second virtual
  budget. Remove all temporary public fixtures afterward. All APIs and tiles
  are mocked; PUT only changes in-memory test data.

No automated test created users, updated real settings, changed/deleted real
records, or contacted live geocoding/routing/tile providers. Downloaded temporary
test library files matched the existing SRI hashes. No package was installed.

## Manual verification

1. Sign in using an existing administrator and open
   `http://localhost:3003/admin.html`. Compare global counts with the existing
   dashboard response, then inspect Registered users, role filtering, and search.
2. Review Saved fares and Route history across accounts. View historical values
   and available stored geometry; confirm current rates do not change the saved
   amounts. Check recent Activity logs and their Philippine timestamps.
3. In Fare settings, edit a value and choose Review changes, then Cancel first.
   Confirm update performs a real versioned database write: do so only when the
   developer intentionally wants to change the active DEMO rules. Verify the
   returned version, new activity, and unchanged earlier saved fare values.
4. With a passenger account, open `http://localhost:3003/history.html`. Scroll to
   a View button, activate it, check automatic details scrolling/selection, then
   Close details and verify focus and scroll return to that same button. Repeat
   with Route history and reduced-motion preference enabled.
5. Check 360/390/768/1440px layouts and keyboard navigation. A passenger visiting
   `/admin.html` must return to `/dashboard.html`; a guest must return to login.

Changes are static frontend files and tests/documentation; no server restart is
needed when the existing Phase 2 server is running. Existing screenshots and
unrelated uncommitted Phase 3 work were preserved. No user deletion, role editing,
payments, backend endpoint, deployment, or commit was added.
