# Consolidated registration and verification usability correction

CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026

Continues `feature/passenger-verification` at `e5fdee6`. The existing uncommitted
Declaration and Agreement button implementation was preserved, included in
regression tests and included in the single deployment sequence below. It was not
reverted or replaced. The pre-existing unrelated untracked root file is untouched.
No commit, push, migration, hosted database write, grant, credential or deployment
operation was performed.

## Confirmed causes and corrections

1. **Tiny exact-image allowlist.** Both registration and later uploads call
   `createDatabasePrivateStore().prepare()`. Previously hosted staging checked the
   input SHA-256 only against `TRIKE_SYNTHETIC_IMAGE_SHA256` before image processing.
   Any different file, including a harmless fictional example, failed with
   `Cloud staging accepts only operator-provided synthetic fixture files.` This
   was a temporary privacy safeguard, not a passenger-registration requirement.
2. **No usable route to alternative approved files.** The forms told testers to
   use operator-provided files but provided no category-specific sample selection.
   There are now **18 reviewed fictional PNG samples**: six permitted types in
   navy, purple and magenta variants, with three fictional personas. Both initial
   registration and later draft/resubmission uploads offer Use selected sample
   and Download selected PNG. All remain subject to manual review.
3. **The privacy guard remains positive approval of content.** The original
   allowlist is retained. Verified staging also accepts the exact fingerprints
   of the shipped, reviewed sample library. A library sample must match the
   declared document type. A checkbox, watermark, filename or arbitrary image is
   not enough. Edited/recompressed samples and noncatalog images remain rejected.
   The trusted fingerprint manifest is server-side; public configuration contains
   only safe fictional sample descriptions/URLs, not private document metadata.
4. **Date validation differed in resubmission.** Registration accepted a PHT
   `YYYY-MM-DD` day while draft creation accepted only an instant. Supplied Student
   draft/resubmission dates now use the existing registration date normalizer,
   preserving released UTC clients and existing UTC database boundaries. The UI
   sends the selected day. Invalid/expired dates have the same specific messages.
5. **Upload choices could follow another form's category.** The verification
   workspace previously populated upload types from the new-application form,
   even when a different existing application was open. Upload choices now follow
   the application being viewed. Category/type changes clear stale sample choices;
   delayed downloads cannot replace a selection for another type.
6. **Temporary failures were poorly explained.** Staging quota exhaustion could
   be reported as a file-size problem, and processing contention during signup
   could become a generic internal error. Known safe messages now distinguish
   storage full, image processing busy, too-large images and uncertain verification
   writes. Rate-limit UI errors show the existing Retry-After interval. No limits
   were increased, no private server errors are exposed, and no failures are retried
   automatically.

The enrollment-date correction in `e5fdee6` remains intact: there is no enforced
synthetic semester date. A past date is rejected; today/future dates are valid
through the selected PHT day. School samples do not encode a mandatory enrollment
date. Enrollment dates and document consistency remain manual review matters;
samples demonstrate the workflow and prove no real entitlement.

## Restriction inventory

These are the current source policies. No secret/environment file or live Render
configuration was read. Optional operator modes are identified separately rather
than assumed active in the hosted service.

| Area and rule | Classification | Current treatment |
| --- | --- | --- |
| Valid name (trimmed, 1-100 characters, no control characters), email format/max 150, unique email | Permanent business requirement | Preserved; no Synthetic name prefix in normal mode |
| Password minimum 8 characters, maximum 72 UTF-8 bytes; bcrypt; no public admin signup | Necessary security control | Preserved; role always passenger regardless of submitted role |
| Declaration accepted as boolean true on the server | Permanent business requirement | Preserved for every category; missing/false/string values fail |
| Disabled-by-default submit button, checkbox gating, helper, processing lock and safe recovery | Necessary security control | Existing working change preserved; duplicate submission lock also covers image reading; keyboard/programmatic paths remain gated |
| Normal registration mode is default | Permanent business requirement | Valid ordinary names/emails remain supported independently of evidence safety |
| Optional `synthetic` registration mode with approved staging emails, Synthetic prefix and acknowledgement; optional `closed` mode | Temporary staging safeguard | Existing explicit operator opt-ins retained; not required by normal mode; no environment values changed |
| Blocking old `@example.invalid` demo identities in production-configured processes | Temporary staging safeguard | Existing prevention of seeded/demo-account access retained; not a general valid-email allowlist |
| Regular signup needs no image/application/approval | Permanent business requirement | Preserved; activates immediately |
| New Student/PWD/Senior signup includes one appropriate supporting document and starts with limited access | Permanent business requirement | Preserved transactionally; not applied to ordinary registration as a whole |
| Student: School ID or School Registration Form; current/future enrollment end day | Permanent business requirement | Both library types available; date-only/UTC compatibility; manual validity confirmation before approval |
| PWD: PWD ID; Senior: birth certificate, Senior ID or government ID showing DOB | Permanent business requirement | All four relevant library types available; no diagnosis/medical records collected |
| Synthetic-only collection on verified staging; local disposable test/development configurations only elsewhere | Temporary staging safeguard | Preserved; ordinary production cannot enable document collection merely by choosing normal registration |
| Exact original two-file exclusivity | Unnecessary or redundant restriction | Replaced by original approved inputs plus the larger reviewed fictional catalog; positive fingerprint validation remains |
| Accept only reviewed fictional inputs while real collection is unauthorized | Necessary security control | Original allowlist or trusted catalog content required; arbitrary watermarked photos are rejected |
| Synthetic acknowledgement on signup/upload | Temporary staging safeguard | Preserved in addition to content checks; acknowledgement alone never authorizes a file |
| Matching declared sample type and passenger category | Permanent business requirement | Enforced for catalog uploads; registration always requires an appropriate type; legacy original-image uploads may still omit the optional type header, with manual review remaining mandatory |
| One required registration image, at least one supporting image before submission/approval, max two per staging application | Permanent business requirement | Minimum preserved; staging cap retained as temporary resource protection |
| JPEG/PNG only; simple filename max 100; extension, MIME and magic bytes agree; no PDF/DOCX/SVG/executables | Necessary security control | Preserved; new library uses PNG; original approved JPEG inputs remain valid |
| Full decode/re-encode, one frame, metadata stripping, decode timeout and pixel/dimension checks | Necessary security control | Preserved; library inputs go through the same processing |
| Staging image max 512 KiB, 1024 by 1024, 1,048,576 pixels | Temporary staging safeguard | Preserved; library PNGs are 960 by 640, below all bounds |
| Registration JSON max 800 KiB for base64; other JSON max 100 KiB; raw uploads bounded | Necessary security control | Preserved; no larger payloads permitted |
| Five registration attempts/IP/hour; login 30/IP/15 min and 15/account/15 min; auth global 120/min; eight concurrent auth handlers | Necessary security control | Preserved; errors explain wait time using existing headers |
| Verification writes 30/account/min, one staging upload/image-processing slot | Necessary security control | Preserved; busy messages are actionable; no added rendering endpoint or public CPU workload |
| 200 private payloads, 100 MiB total, two files/application | Temporary staging safeguard | Preserved with locked quota accounting; storage-full failures roll back and do not get mislabeled as image-size failures |
| Seven-day private payload retention; expired reads denied; cleanup at startup/while awake/before protected requests | Temporary staging safeguard | Preserved; physical cleanup may lag while Render Free sleeps, but expired reads still fail |
| Account/profile/activation/application/BLOB/audit transaction, duplicate email prevention and rollback | Necessary security control | Preserved; no partially registered applicant on upload/audit/quota failure |
| One open application; draft then submit; rejected/revoked/withdrawn attempts resubmit as linked records | Permanent business requirement | Preserved; old decisions remain; incomplete legacy drafts may omit dates but cannot be approved without valid Student dates |
| Application revision checks; serialized account/storage transactions; bounded pagination/identifiers | Necessary security control | Preserved; stale writes require refresh, not blind retry |
| Owner-only changes; designated active admin reviewer; no self-review; explicit approve/reject/revoke | Necessary security control | Preserved and checked server-side/in transactions; no automatic approval |
| Meaningful rejection/revocation reason, valid approval interval and enrollment/evidence bounds | Permanent business requirement | Preserved; approval cannot outlive Student enrollment or stated evidence expiry |
| Pending/rejected/expired/revoked special signup retains only verification/status/resubmission access | Permanent business requirement | Server activation middleware preserved; legacy Regular accounts are not retroactively locked |
| Private authenticated previews for owner/designated reviewer; no-store, audit, no public private-document URLs | Necessary security control | Preserved; public library images are wholly fictional assets, not submitted identity documents |
| JWT HS256/expiry, DB-authoritative role, TLS/target/grant/schema checks and private storage isolation | Necessary security control | Preserved; catalog availability is derived from verified staging, not client claims |
| Verified fare category from current approved DB record; no stacked/client-entitled discounts | Permanent business requirement | Preserved with existing formulas, percentages, rounding, minimum-fare order and history |
| PHT display and explicit UTC storage instants | Permanent business requirement | Preserved; no fabricated timestamps or historical backfill |
| Generic hash error, inconsistent resubmission date parser/type UI, quota-as-file-size error | Unnecessary or redundant restriction | Corrected as described above |

## Safeguard boundaries and limitations

- This is a **curated demonstration library**, not unrestricted fictional-image
  uploading. A real identity image cannot be reliably identified as fictional from
  a checkbox or watermark. The catalog plus original allowlist prevents arbitrary
  input content from reaching hosted private storage.
- All examples have prominent fictional/no-legal-validity notices, fixed fake
  personas, no official seals, signatures or real ID numbers. They cover all
  allowed types but do not authenticate a government/school record or establish
  real discount eligibility. Review/approval in staging is a simulated exercise.
- Selecting a sample does not check the acknowledgement, accept the declaration,
  submit an application or approve it. The reviewer remains responsible for the
  decision, consistency and validity checks. Use the sample's displayed fictional
  name when demonstrating a matching-name review, while normal names remain allowed.
- Use selected sample preserves exact bytes. Download is the fallback on browsers
  without file-list construction support. Editing/re-saving/recompressing a sample
  changes its fingerprint and requires choosing a fresh library PNG.
- The original allowlist environment variable remains required by the existing
  staging target policy and keeps old approved files compatible. The new catalog
  is shipped in code/assets, so no environment or grant changes are necessary.
- Generation is an offline maintenance script, not a server route. Assets are
  served statically; no new database operations, paid renderer, OCR or document
  authenticity claims are introduced. Future catalog changes require reviewing
  generated assets/fingerprints as code changes.
- No hosted TiDB/Render or live browser interactions were tested. Integration tests
  use actual Express and `verifiedRuntimePool` with the existing in-memory driver,
  migration-structure, TLS/target/grant fixtures. They do not claim actual hosted
  SQL execution. No completed live migration compatibility audit was repeated.

Before real identity collection: authorize the purpose and scope; review applicable
privacy obligations, notice/consent and data minimization; approve reviewer access,
training and decision/appeal procedures; verify encryption/access monitoring and
incident response; define operational retention/deletion including backups and
Render sleep behavior; test deletion and evidence-handling procedures; complete a
security/privacy review and operator approval. These safeguards have **not** been
certified or implemented merely by this demo change. Real-document collection
remains disabled.

## Verification

- Full `npm.cmd test`, `RUN_FARE_API_INTEGRATION=0`: **339 reported, 337 passed,
  2 intentionally skipped, 0 failed**.
- The five existing agreement-button regressions pass, including category changes,
  keyboard/programmatic submission gates, image/network processing duplicates,
  operator-closed mode and recovery after validation/network errors. Server-side
  false/missing declaration checks are included in the existing portal regressions.
- Five new tests cover all 18 fingerprints and image bounds; wrong types,
  acknowledgement bypasses, tampering/recompression/arbitrary images; sample
  picker/download/fallback and stale-download handling; Retry-After display;
  quota rollback and its message; all-category HTTP workflow described below.
- HTTP workflow: all four register/login; Regular has no application and no
  verified discount. Each special category appears in the admin queue, is rejected
  with readable reason, creates a linked resubmission, uploads a category-appropriate
  catalog sample, denies wrong-category upload, previews for owner/reviewer only,
  submits, is manually approved through the endpoint, activates and saves the
  DB-derived category discount despite client override attempts. Revocation then
  restores limited access. All administrator read endpoints still return 200.
- `node --check`: passed for all 17 changed/new JavaScript files.
- `git diff --check`: passed (normal Git LF/CRLF notices only).
- Visually inspected a generated School Registration Form PNG: fictional persona,
  prominent no-validity notices, readable layout. No desktop/mobile browser visual
  acceptance is claimed.

## Exact changed files, including the pre-existing agreement correction

Modified:

```text
public/css/admin.css
public/css/styles.css
public/dashboard.html
public/js/api.js
public/js/eligibility.js
public/js/register.js
public/register.html
src/config/eligibility.js
src/middleware/errorHandler.js
src/routes/eligibilityRoutes.js
src/services/databaseDocumentStorage.js
src/services/eligibilityService.js
src/services/registrationEvidence.js
tests/databaseDocumentStorage.test.js
tests/registrationEnrollment.test.js
```

New (the agreement regression file was already present locally):

```text
docs/registration-verification-usability.md
public/js/demo-documents.js
scripts/generate-demo-documents.js
src/config/demoDocuments.json
src/services/demoDocuments.js
tests/demoDocuments.test.js
tests/demoDocumentsFrontend.test.js
tests/registrationAgreement.test.js
public/assets/demo-documents/birth_certificate-magenta.png
public/assets/demo-documents/birth_certificate-navy.png
public/assets/demo-documents/birth_certificate-purple.png
public/assets/demo-documents/government_dob_id-magenta.png
public/assets/demo-documents/government_dob_id-navy.png
public/assets/demo-documents/government_dob_id-purple.png
public/assets/demo-documents/pwd_id-magenta.png
public/assets/demo-documents/pwd_id-navy.png
public/assets/demo-documents/pwd_id-purple.png
public/assets/demo-documents/school_id-magenta.png
public/assets/demo-documents/school_id-navy.png
public/assets/demo-documents/school_id-purple.png
public/assets/demo-documents/school_registration-magenta.png
public/assets/demo-documents/school_registration-navy.png
public/assets/demo-documents/school_registration-purple.png
public/assets/demo-documents/senior_id-magenta.png
public/assets/demo-documents/senior_id-navy.png
public/assets/demo-documents/senior_id-purple.png
```

## One commit/deployment sequence, operator approval required

No migration, environment, credential, runtime privilege, dependency, service tier
or infrastructure change is needed. Keep the free V2 staging Render service,
zero-spend TiDB, migrations 0001-0004 and original production unchanged. The sample
assets and reviewed manifest are already generated; do not regenerate them during
Render startup/build. Pushing may trigger an existing auto-deploy and needs the
same operator approval as manual deployment.

After operator approval only:

```powershell
git status --short
git branch --show-current
git add -- public/css/admin.css public/css/styles.css public/dashboard.html public/register.html public/js/api.js public/js/eligibility.js public/js/register.js public/js/demo-documents.js public/assets/demo-documents
git add -- src/config/eligibility.js src/config/demoDocuments.json src/middleware/errorHandler.js src/routes/eligibilityRoutes.js src/services/databaseDocumentStorage.js src/services/demoDocuments.js src/services/eligibilityService.js src/services/registrationEvidence.js
git add -- tests/databaseDocumentStorage.test.js tests/registrationEnrollment.test.js tests/registrationAgreement.test.js tests/demoDocuments.test.js tests/demoDocumentsFrontend.test.js scripts/generate-demo-documents.js docs/registration-verification-usability.md
git diff --cached --check
git diff --cached --stat
git commit -m "fix: consolidate registration consent and safe demo verification usability"
git push origin HEAD:feature/passenger-verification
git rev-parse HEAD
```

Deploy that approved commit on the **existing V2 staging service only**. Retain:

```text
Build: npm ci --omit=dev
Start: node src/server.js
Health: /api/health
```

Do not run generators, migrations, seeds, resets, privilege updates or production
deployment commands. Do not stage the unrelated untracked root file.

## Operator browser acceptance after approved deployment

These signup/decision/save steps write records; they are operator instructions,
not actions taken against the hosted database in this implementation.

1. `/register.html`: Create account is disabled and gray with the declaration
   helper. Check/uncheck acceptance for all categories; test Enter/programmatic
   attempts, invalid fields, network errors and repeated clicks. Acceptance must
   never bypass operator-closed mode or server validation.
2. Regular: no document or approval; normal name/email; accept declaration,
   register/login, calculate/save with Regular eligibility.
3. Student/PWD/Senior: choose the appropriate document type, library variant and
   Use selected sample. Confirm the file field is populated; alternatively download
   and select the unchanged PNG. Acknowledge synthetic evidence and accept the
   declaration. Student chooses today/future enrollment day. Check all six document
   type options across the categories; invalid/past dates must give clear errors.
4. Test file/type/category changes and a delayed sample download; a previous type's
   file must not silently replace the current selection. Edited, arbitrary or
   wrong-type files must fail without a partial account/application.
5. As reviewer 103, confirm immediate queue entry with correct name/email/type,
   PHT submission time and pending status. Inspect private preview; test denied
   access from another passenger and undesignated admin.
6. Reject with a reason; owner reads it and creates a linked application. Student
   enrollment input is the same calendar-date policy; choose/upload a library file,
   submit and return to reviewer. Inspect history and manual checklist, approve
   within validity, and verify activation plus the approved category discount.
7. Confirm fare/history and admin tabs; revoke approval and check limited access
   returns without changing historical fares. Guest estimates remain public DEMO
   estimates. Review actual activity timestamps in PHT.
8. At 1440, 768, 390 and 360 px widths check sample picker, download fallback,
   checkbox/helper, navigation and private preview. Confirm no page-wide overflow,
   no private documents or credentials in public responses, and actionable error
   states. Retain all five-signups/IP/hour and other rate limits when testing.
