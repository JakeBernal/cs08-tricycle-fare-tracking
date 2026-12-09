# AGENTS.md — CS-08 Tricycle Fare Tracking System

## 1. Project and authority
- Academic ELEC 3 (Node.js) case study. Working UI name: TRIKE. Contributor for this frontend branch: JesseZero2.
- Workspace: `C:\tricyclefare-frontend`. Expected branch: `feat/responsive-frontend`. Repository: `JakeBernal/cs08-tricycle-fare-tracking`.
- Member 1 and Member 2 backend contributions are already merged. Preserve their behavior and contributor credits.
- Official instructor guidelines take precedence over design preferences. If unavailable, identify the gap; do not invent requirements or claim compliance. Lingayen, Pangasinan is the proposed default map location, not a verified exclusive service area.
- Follow the current user-approved task. The roadmap below is not authorization to implement future phases.

## 2. Efficient execution
- Begin with `git status --short` and branch verification. Respect existing changes; never discard or overwrite unrelated work.
- Read only files relevant to the task and their direct dependencies. Consult `docs/member2-development.md`, README, relevant routes/controllers, and validators as needed. Actual source code is authoritative for API contracts.
- Avoid broad repository scans, reading node_modules or logs, repeated full-file output, redundant planning, and speculative features.
- For a small task, implement directly. For a complex task, use a short plan and execute only its approved scope.
- Prefer the smallest coherent change that satisfies acceptance criteria. Reuse existing utilities and patterns. Do not refactor unrelated code or regenerate working files.
- Run focused checks while editing; run the baseline regression suite once at the end of a code task. If a test fails, investigate relevant code and make targeted fixes; report unresolved blockers rather than looping blindly.
- Do not print entire implementations in the final response. Report changed files, actual checks, results, blockers, and exact manual test steps. Stop at the end of the requested task.

## 3. Architecture and backend contracts
- Node.js 22+, Express 5, ES Modules, MySQL, HTML5, CSS3, and vanilla JavaScript. Use existing dependencies. No new framework, package, or major architecture change without approval.
- Serve only `public/` through Express, using an absolute ESM-compatible filesystem path. Preserve API routing and error middleware. Use relative `/api/...` URLs so local and production share the same origin.
- Local app: `http://localhost:3003`. Existing local database: `cs08_fare_tracking`; MySQL account: `cs08_app`. Do not use Member 2's isolated database.
- Existing tables: `users`, `fare_settings`, `route_history`, `fare_calculations`, `activity_logs`. No schema changes, resets, seeding, or ad hoc writes without explicit approval.
- API inventory (verify exact request/response shapes in source):
  - `GET /api/health`
  - `POST /api/auth/register`, `POST /api/auth/login`
  - `GET /api/users`, `GET /api/users/:id`
  - `GET /api/settings/fares`, `PUT /api/settings/fares`
  - `GET /api/admin/dashboard`
  - `POST /api/routes/calculate`, `GET /api/routes`
  - `GET /api/fares`, `GET /api/fares/:id`, `POST /api/fares`, `DELETE /api/fares/:id`
- Public preview does not save fares. Saving requires authentication and server-side recalculation. Do not trust client-provided totals, distances, user IDs, or roles.
- Use existing Nominatim and OSRM services through backend APIs; use Leaflet and policy-compliant OpenStreetMap tiles for visualization. Preserve attribution. No public Nominatim autocomplete, excessive requests, or paid map APIs without approval. Do not misrepresent OSRM driving routes as certified tricycle routes.

## 4. UI and accessibility
- Design reference: user-provided navy/plum/pink mockup; illustrative only. Do not copy its sample fares, history, location labels, or unsupported controls as real data.
- Palette: navy `#1B3264`, purple `#50356D`, plum `#85376B`, pink `#B63770`, background `#FAF5F9`, white cards `#FFFFFF`.
- Use consistent shared CSS, semantic HTML, readable typography, accessible contrast, visible focus, labeled inputs, responsive navigation, and touch-friendly controls. Avoid unnecessary animation, heavy assets, and duplicate styles.
- Desktop: calculator and map side by side when implemented. Mobile: stack controls, map and fare summary; ensure no horizontal overflow at 360px and 390px. Check 768px and 1440px as well.
- Guests may calculate and browse public information. Registered roles are passenger and admin. One login form for both roles. Student, senior and PWD are discount types, not roles.
- Display actual API data and loading, empty, success, and failure states. No fake statistics, inactive links, unsupported features, or hardcoded fare rates. Clearly label DEMO fare estimates.
- Public registration sends `name`, `email`, `password`; confirm password is frontend-only. Match backend validation (name max 100 characters, email max 150, password min 8 characters/max 72 UTF-8 bytes). Registration returns user information, not a token; redirect to login.
- Login returns `token` and `user`. Use `sessionStorage` for the token and minimal session data in this academic implementation; never store passwords. Attach Bearer tokens to protected requests, clear session on 401, and enforce correct role navigation. Verify account with existing protected user API. Backend authorization remains the security boundary.
- Use `textContent` or safe DOM construction for untrusted data. No forgot-password, public admin registration, profile editing, user deletion, or live GPS feature unless explicitly approved and backed by an existing or newly approved API.

## 5. Security and change boundaries
- Never read or print `.env` values in agent output, screenshots, client code, documentation, or Git. Use `.env.example` to inspect configuration names. Do not change `.env`, secrets, or other project folders without permission.
- Keep credentials, tokens, node_modules, and runtime logs out of Git and the public directory. Do not expose the repository root. Existing exposed development credentials must be rotated before public deployment.
- Do not run destructive Git commands, commit, push, merge, deploy, create cloud resources, or purchase services without explicit approval.
- Do not terminate unrelated processes. Use only the designated local server; report if a restart is necessary.
- Do not create test users, save fares, change fare settings, or delete records in the existing database automatically. Ask for approval for any write-based test; prefer mocks or a separately approved test database.
- Preserve existing headers and credits. New source files should have the approved contributor/course/date header; use appropriate HTML/CSS/JS comment syntax. Do not invent missing personal details.

## 6. Verification and completion
- Baseline: `npm test` — 47 reported tests, 45 pass, 2 intentionally skipped, 0 fail before frontend changes. Do not enable `RUN_FARE_API_INTEGRATION` against Jesse's database; those tests are restricted to Member 2's isolated environment. Historical full suite: 54 passed in Member 2's environment.
- Run `node --check` on changed JavaScript where applicable, `git diff --check`, and `npm test` for code changes. For documentation-only changes, inspect the diff without unnecessary regression runs.
- Test relevant browser pages and API behavior when available; otherwise provide precise manual steps. Never claim browser, mobile, database, deployment, or test verification without evidence.
- Check authentication redirects, role access, loading and error states, responsive layout, and absence of sensitive data in client responses as relevant to the phase.
- Completion report (concise): implemented scope; files created/changed; commands and actual results; manual test URLs/steps; blockers or unverified items. No next-phase implementation.

## 7. Roadmap (reference only)
1. Shared design system, Express static serving, Home, Login, Register, session/logout and minimal passenger/admin landing pages.
2. Leaflet map, Lingayen demonstration view, calculator, real route geometry, fare breakdown and saving.
3. Passenger dashboard, profile, fare/route history and authorized deletion.
4. Admin dashboard, users, all fares/routes, fare settings and activity logs using existing contracts.
5. Fare Rates, About and Architecture pages; responsive and accessibility polish.
6. Full local integration, security review, evidence and documentation.
7. Approved deployment with fresh production secrets, HTTPS, hosted MySQL, demo data and public verification. Confirm instructor requirements and hosting cost first.
