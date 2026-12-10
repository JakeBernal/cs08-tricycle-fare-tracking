# Phase 3: passenger dashboard and history

CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
Contributor: JesseZero2 | December 9, 2026

The dashboard verifies the account with the existing protected profile endpoint
before requesting saved records. Administrators are redirected to their existing
landing page; guests return to login. Passenger responses are checked for ownership
before rendering. No user ID is accepted from a URL, and fare-detail links only
request IDs already present in that passenger's loaded list. Backend authorization
and ownership checks remain the actual security boundary.

## Records and historical values

- `GET /api/users/:id`: verified greeting and read-only name, email, role, and
  account creation time in the dashboard's **View account details** disclosure.
- `GET /api/fares`: summary count, sum of saved estimate amounts, sum of the
  distances represented by fare records, up to five recent estimates, and history.
- `GET /api/fares/:id`: historical base fare, additional charge, subtotal,
  discount amount, minimum-fare-applied flag, and total. Decimal strings are
  normalized for display; absent fields remain **Not recorded**. Discount rate,
  minimum-fare amount, and the original rule snapshot are not returned/stored in
  these records. No current-settings request or fare recalculation is performed.
- `GET /api/routes`: stored route records, including routes whose fare has been
  deleted. Geometry may be an object or JSON string. Valid stored LineStrings
  are drawn with the existing Leaflet helper; unavailable/invalid geometry is
  explained without regenerating a route. Map initialization is deferred until
  a stored route is selected. Only map configuration and visible street tiles
  are loaded; no historical display calls geocoding or routing providers.
- `DELETE /api/fares/:id`: invoked only after an explicit native confirmation
  dialog with Cancel focused initially. It deletes the fare while retaining
  route history, matching the existing controller. Duplicate clicks are blocked.
  An uncertain outcome requires refreshing before retrying. Successful deletion
  refreshes both record lists and the loaded summary; refresh failures are reported.

Both list endpoints use `ORDER BY id DESC LIMIT 100`; their `total` is the loaded
array length, not a lifetime count. There is no pagination endpoint. All summaries
are labeled accordingly. Search, category filtering, and newest/oldest sorting
operate only on those loaded records. Fare and route windows are independent:
an associated route may fall outside the newest 100 routes, so an older loaded
fare may have no available map. A stored route is never reconstructed from its
place names.

Saved estimates are explicitly distinguished from payments and completed trips.
Dates with explicit timezone offsets are displayed using `Asia/Manila` and marked
PHT. Missing/ambiguous dates display **Time unavailable** instead of guessing the
server timezone. Existing database/driver timestamp behavior was not changed.

## Navigation and refresh

Passenger navigation links the dashboard (My account), calculator, and history.
Guest and administrator navigation retain their previous destinations. Successful
passenger saves provide **View History** linking to the loaded fare details.
Read-only profile information is on `dashboard.html#profile`.

After saves/deletions, a timestamp-only localStorage notification refreshes other
open passenger dashboard/history tabs. No names, routes, fares, or tokens are
stored in that notification. Each tab continues to load its own authorized records.
Returning to the dashboard also loads its current records normally.

## Offline verification

- `npm.cmd test` ran once at completion: **74 passed, 0 failed, 2 intentionally
  skipped** (76 tests total). Changed JavaScript syntax checks and
  `git diff --check` passed.
- Fifteen focused Node tests cover record ownership, malformed amounts, bounded
  loaded summaries, search/filter/sort, PHT dates, stored geometry, historical
  values, administrator/guest/mismatched account guards, and protected 401 behavior.
- One hundred mocked Chromium dashboard/history checks passed at 360, 390,
  768, and 1440px. These include stored Leaflet geometry, safe rendering of markup
  as text, profile disclosure, empty/error states, filters, confirmation/cancel,
  mocked deletion, retained routes, refreshed summaries, cross-tab notification,
  and 403/404 detail failures. The real Leaflet library used local mocked tiles.
- Fifty-nine mocked calculator regression checks passed, including the new
  post-save View History shortcut. The working calculator remains intact.
- Browser harnesses and API/tile fixtures are under `tests/browser/`. They are
  outside `public/`. To rerun, follow the temporary local Leaflet setup described
  in `phase2-frontend.md`, using the `phase3-check.html` / `phase3-mocks.js` fixtures
  and `_phase3-*` temporary filenames. Use a separate test browser profile because
  the fixture resets sessionStorage. Remove all temporary public fixture files
  afterward. No automated check used a live map provider or changed MySQL records.

## Manual browser verification

1. Open `http://localhost:3003/dashboard.html` using an existing passenger account.
   Check the verified greeting, loaded summaries, recent fares, and read-only
   profile disclosure. Use Refresh records to retry failures.
2. Open `http://localhost:3003/history.html`. Search an origin/destination, choose
   a discount filter, and switch newest/oldest order. View a fare's stored values;
   compare them with the existing record rather than today's settings. Check PHT.
3. Switch to **Route history** and view stored geometry. Confirm missing geometry
   produces an explanatory message. Resize to 360/390/768/1440px and check keyboard
   access, map resizing, and mobile cards.
4. Click Delete on an intentionally selected test record and choose Cancel first.
   Confirming **Delete Fare** performs a real deletion: do so only when the
   developer intends that write. Then check refreshed summaries and that its route
   remains in route history. A second open dashboard tab should refresh as well.
5. Open `http://localhost:3003/calculator.html`. A deliberately saved passenger
   estimate should offer View History. Guests still go to login; administrators
   retain the existing administrator landing page rather than passenger history.

All backend controllers, services, routes, schema, authentication utilities, and
JWT behavior are unchanged. No restart is required for these static frontend
changes if the Phase 2 server is already running. No profile editing, payments,
admin management, commits, or deployment were added. The requested trailing
whitespace on line 3 of `phase2-frontend.md` was removed.
