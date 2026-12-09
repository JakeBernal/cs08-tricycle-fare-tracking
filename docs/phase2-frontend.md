# Phase 2: calculator and route map

CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js  
Contributor: JesseZero2 | December 9, 2026

The public calculator uses `POST /api/routes/calculate` with only `origin`,
`destination`, and `discount_type` (`none`, `student`, `senior`, or `pwd`).
It displays the returned fare breakdown and GeoJSON. No browser fare rules or
direct browser geocoding/routing calls were added. Minimum adjustment is the
display-only difference between returned total and discounted amounts.

`GET /api/settings/fares` confirms active settings. A failed initial settings
request does not prevent the calculation endpoint from checking current settings.
`POST /api/fares` remains protected by the existing authentication middleware and
performs its own route/fare calculation and transaction. The saved response replaces
the preview, with visible amount and route changes. There is no history interface.

Input edits clear the estimate and map immediately; late responses are discarded.
Calculate and Save requests cannot overlap. Successful saves block another save
of the same input/discount/account combination while this page remains loaded.
An ambiguous network or server error blocks repeated saving and warns that the
outcome needs checking. This is a frontend safeguard, not backend idempotency:
refreshing, another tab, or a direct API client can still create duplicates.
There are no automatic calculation or save retries.

## Providers and limits

The developer explicitly chose Nominatim and OSRM for limited academic use.
Their public endpoints are best effort services, not production guarantees.

- [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/):
  at most one request per second across the application, identifiable requests,
  attribution, caching, and explicit user searches. The existing singleton uses
  a serial queue capped at ten pending requests, 1,100 ms start spacing, a 24-hour
  cache capped at 500 queries, and `NOMINATIM_USER_AGENT`. Repeated queries are
  resolved from cache inside the queue. No autocomplete or background searches
  were added. Its Philippines coverage is unchanged.
- [OSRM demo policy](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server):
  reasonable non-commercial use, at most one request per second, no uptime or
  freshness guarantees. The pre-existing service had no queue, pacing, cache,
  or in-flight coalescing. A wrapper now serializes requests with 1,100 ms start
  spacing, at most ten distinct pending routes, five-minute caching capped at
  100 routes, and coalescing for identical concurrent coordinates. Failure does
  not poison the queue. Identification uses `OSRM_USER_AGENT`, falling back to
  `NOMINATIM_USER_AGENT` or the academic application name. The original OSRM
  request, result shape, validations, and controller calculations remain intact.
- [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/):
  HTTPS tiles, visible attribution, browser Referer, normal browser HTTP caching,
  no prefetching/bulk/offline downloads. Leaflet loads only the visible map with
  zero offscreen tile buffer and updates after interaction. No cache-busting,
  service worker, custom tile proxy, or restrictive no-referrer policy is used.

These queues and caches are **process-local**. Use one application process for
the public demo providers. Multiple Railway replicas/workers would require a
shared limiter/cache or a suitably licensed/self-hosted provider before use.
No live provider or load testing was performed. Actual private environment
values were not read; the deployment operator must verify identification and
the configured providers' current policies before enabling live use.

## Public map configuration

`GET /api/map/config` exposes only a tile template, attribution text/link, zoom
limits, and initial view. Configure `MAP_TILE_URL`, `MAP_TILE_ATTRIBUTION_TEXT`,
and `MAP_TILE_ATTRIBUTION_URL` on the server; HTTPS URLs are required. These are
public values: never embed private API keys or credentials. Defaults use OSM.
Geocoding and routing remain switchable through `NOMINATIM_BASE_URL` and
`OSRM_BASE_URL` without browser edits; a different response format would need a
server adapter. Geoapify is not integrated and no key is required in this phase.

The initial view is approximately **16.02182, 120.23194**, verified against the
[UNT Library Lingayen location record](https://digital.library.unt.edu/explore/locations/p18801/).
This is an initial camera position, not a coverage restriction. OSRM road-driving
routes are explicitly labeled as estimates, not certified tricycle routes.

[Leaflet's official install guide](https://leafletjs.com/install.html) supplies
the pinned stable 1.9.4 files and SRI hashes. Both downloaded test library hashes
matched the HTML. The production page uses CDN scripts/styles with SRI and CORS;
missing CDN resources or tiles produce a visible fallback while fare calculation
remains usable. Provider outages never produce a simulated route.

## Verification and developer checks

- `node --test tests/phase2Frontend.test.js`: 14 focused offline checks covering
  response validation, saved differences, input/errors, provider queue behavior,
  OSRM coalescing, public config isolation, and Leaflet pins.
- `npm.cmd test` (run once at completion): 61 tests, 59 passed, zero failed,
  two intentionally skipped. The original 45 passing tests remain passing.
  JavaScript syntax checks and `git diff --check` passed.
- Chromium browser checks: 58 passed using real Leaflet 1.9.4 with mocked API
  responses and tile creation. Checked 360/390/768/1440 widths, panel ordering,
  visible pink geometry, markers, attribution sizing, stale response handling,
  reset, duplicate prevention, provider/network errors, saved response differences,
  bearer headers, expired-session redirects, ambiguous save outcomes, map-library failure, and guest redirect.
  These checks did not call live providers or write to MySQL.
- Browser fixtures are kept under `tests/browser/`, outside the served directory.
  To rerun, temporarily copy `phase2-check.html` to `public/_phase2-check.html`
  and `phase2-mocks.js` to `public/_phase2-mocks.js`. Supply the SRI-verified
  Leaflet 1.9.4 JS/CSS as `public/_phase2-leaflet.js` and
  `public/_phase2-leaflet.css`. Open `http://localhost:3003/_phase2-check.html` in
  a separate test tab/profile, or use Chromium headless with a 25-second virtual
  time budget. The final `#result` contains the checks. Remove all four temporary
  public files afterward. The harness clears sessionStorage in its test tab;
  use a separate profile to preserve any real login session.

For manual **live** verification by the developer:

1. Restart the designated `localhost:3003` server in its own terminal to load the
   new map-config route and OSRM guard. Do not terminate unrelated Node processes.
2. Open `http://localhost:3003/calculator.html`. Confirm the initial Lingayen view,
   OSM attribution, responsive navigation, and visible DEMO disclaimer.
3. Submit two specific public places, such as Lingayen Municipal Hall and
   Pangasinan Provincial Capitol, with town/province names. Check matched place
   names and geometry. Test discounts one at a time, with modest request volume.
4. Edit either location or the discount; verify old results clear. Reset the form.
   Test unavailable locations and offline mode without repeatedly hitting providers.
5. As a guest, Save opens `http://localhost:3003/login.html`. With an existing
   account, calculate again. Click Save only when intentionally creating a real
   record. Confirm the returned ID, updated breakdown, change notice, and disabled
   repeated-save control. No account creation or write test has been automated.

Existing backend authentication, database schema, and fare rules are unchanged.
No deployment, paid service, history interface, or admin management was added.
