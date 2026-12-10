<!-- CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js -->
<!-- Contributor: JesseZero2 | Date: December 11, 2026 -->
# Lingayen location directory: sources and review

Reviewed December 11, 2026. This is a local suggestion directory, not an authoritative registry or a guarantee of successful geocoding.

## Attribution and data licence

**© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).**
The OpenStreetMap-derived directory data is available under the
[Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
These data terms apply to the OSM-derived directory independently of the repository's software licence.
Each of the 332 OSM-derived entries has an individual node, way or relation URL in sourceUrl.
Names reproduce the OSM name tag exactly, including spelling errors; existing familiar names and useful OSM alternative names remain aliases.

The original directory referenced the [PSA PSGC barangay list](https://psa.gov.ph/classification/psgc/barangays/0105522000)
and [Lingayen's tourist information](https://www.lingayen.gov.ph/tourism/tourist-spots/).
All 32 barangays remain. Aliwekwek, Dulag, Lasip, Sabangan, Talogtog and Wawa retain their original PSA references and original review dates because no corresponding named OSM place object was returned. This does not imply those barangays do not exist or are absent from every OSM representation.
The remaining 26 barangays now reference their mapped OSM place objects.

## Collection and geographic filtering

Bulk extraction used the public VK Maps Overpass service, reached via
https://maps.mail.ru/osm/tools/overpass/api/interpreter (current documented endpoint:
https://maps.vk.com/osm/tools/overpass/api/).
The main extraction returned 759 named objects with OSM data timestamp **2026-12-10T23:03:51Z**.
A separate narrow query returned the Casa Real and Urduja House buildings.
No Nominatim bulk download or remote autocomplete was performed.

An exact-name OSM administrative-relation query returned no Lingayen boundary; a regional administrative-relation query also returned neighbouring municipalities but no Lingayen relation. Geographic filtering therefore used the Lingayen feature from
[geoBoundaries gbOpen PHL ADM3](https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/PHL/ADM3/geoBoundaries-PHL-ADM3_simplified.geojson),
shapeID 30758251B53919355677172. Its metadata credits **NAMRIA, PSA and OCHA Philippines**,
represents 2020 boundaries and specifies **Creative Commons Attribution 3.0 Intergovernmental Organisations (CC BY 3.0 IGO)**:
[original source](https://data.humdata.org/dataset/philippines-administrative-levels-0-to-3), [boundary metadata](https://www.geoboundaries.org/api/current/gbOpen/PHL/ADM3/).
The polygon was used only during research and is not bundled into the application.
It is a geographic screening aid, not a legal boundary determination; simplification and coastline changes can affect edge cases.

The extraction bounding box, derived from that polygon, was south 15.934396405,
west 120.142296082, north 16.049036533, east 120.291445046. The main Overpass query was:

```overpass
[out:json][timeout:90];
nwr["name"][~"^(amenity|shop|office|tourism|leisure|place|historic|aeroway|public_transport|natural)$"~"."]
(15.934396405,120.142296082,16.049036533,120.291445046);
out tags center geom;
```

The additional building query used the same bounding box with:
`nwr["name"~"^(Casa Real|Sison Auditorium|Urduja Palace|Urduja House)$"]`.
The response supplied bounds rather than centres for ways/relations; filtering used each node's mapped point or the midpoint of an object's supplied bounds, checked inside the polygon and outside any holes.
These derived screening points were never stored as directory coordinates.

The review excluded roads, unnamed features, generic waiting sheds/toilets, proposed offices,
a named private residence, nearby towns, and redundant representations of destinations.
Normalized names, IDs, queries and OSM URLs are unique. Repeated chain names are represented once;
this is not a complete branch directory. Some separately named offices within a government complex remain useful destinations.
No exact OSM names were fabricated or silently respelled.

## Changes and category counts

**42 → 338 entries: 297 additions, 41 retained/updated, one removed.**
The 43 education additions comprise 29 elementary schools, four high schools,
two integrated schools, six other schools, one college and one university.
There are 254 other additions.

| Added category | Count |
| --- | ---: |
| Bank | 9 |
| Barangay Hall | 10 |
| Cafe and Food | 6 |
| Church | 11 |
| Clinic | 8 |
| College | 1 |
| Commercial | 79 |
| Community | 5 |
| Elementary School | 29 |
| Fast Food | 14 |
| Gas Station | 12 |
| Government | 34 |
| Health Store | 2 |
| High School | 4 |
| Hospital | 2 |
| Hotel and Resort | 13 |
| Integrated School | 2 |
| Market | 1 |
| Office | 4 |
| Park and Plaza | 2 |
| Pharmacy | 9 |
| Restaurant | 7 |
| School | 6 |
| Shopping | 3 |
| Sports | 7 |
| Supermarket | 4 |
| Tourism | 5 |
| Transport | 5 |
| University | 1 |
| Veterinary Clinic | 2 |

Existing names corrected to exact OSM names (old names remain aliases):

| Previous name | OSM name and source |
| --- | --- |
| Pangapisan North | [Pangapisan Norte](https://www.openstreetmap.org/node/4369884527) |
| Pangasinan Provincial Capitol Building | [Pangasinan Capitol Building](https://www.openstreetmap.org/way/132917614) |
| Lingayen Town Plaza | [Lingayen Plaza](https://www.openstreetmap.org/way/132917613) |
| Sison Auditorium | [Sison Aditorium](https://www.openstreetmap.org/node/8278871556) |
| Urduja Palace | [Urduja House](https://www.openstreetmap.org/way/866311952) |
| Epiphany of Our Lord Parish | [Epiphany of the Lord Co-Cathedral](https://www.openstreetmap.org/way/96372869) |

**Balangobong:** [node 9723028012](https://www.openstreetmap.org/node/9723028012)
is named Balangobong and tagged is_in:town=Lingayen. Its existing complete query succeeded,
so it was retained and marked verified. Removing Lingayen from the query returned Alaminos first,
which would be incorrect for this directory. No speculative search correction was made.

**Plaza:** the old query returned no match; the corrected query uses the exact
[Lingayen Plaza way](https://www.openstreetmap.org/way/132917613).

**Sison Aditorium:** this spelling is the actual OSM name tag, not a transcription error here.
The familiar Sison Auditorium remains an alias; this entry has not been geocoding-verified.

**Removed:** Lingayen Beach and Baywalk combined two features into a name not found in the OSM extraction.
The mapped Lingayen Beach relation (3283593) has a bounds midpoint outside the research polygon,
so it was not substituted without sufficient boundary evidence. Manual entry remains available.
This is a conservative data-screening exclusion, not a claim that Lingayen has no beach.

## Limited live checks

Six sequential Nominatim requests used the existing createNominatimService factory,
a descriptive project User-Agent, a 1.5-second minimum request interval and its existing cache.
No application provider protections were changed. The [public Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/)
requires identification, caching and at most one request per second; it prohibits client autocomplete and systematic place downloading.
Bulk research used Overpass instead.

Each query below ends with Pangasinan, Philippines; all except the deliberately shortened
Balangobong query also include Lingayen. Verification required the **first** result to identify the intended OSM object, matching the application's selection behavior.

| Query prefix | Actual result |
| --- | --- |
| Balangobong, Lingayen | Intended node 9723028012; verified |
| Balangobong | Alaminos first, Binalonan second, Lingayen third; rejected for this directory |
| Lingayen Town Plaza, Lingayen | No results; existing service returned 404 |
| Lingayen Plaza, Lingayen | Intended way 132917613; verified |
| Pangasinan National High School, Lingayen | Intended way 164824184; verified |
| Pangasinan State University, Lingayen | Intended way 164824188; verified |

Two read-only OSRM tests used createOSRMService with the actual Nominatim coordinates:

| Route | Distance | Duration | Geometry |
| --- | ---: | ---: | --- |
| Balangobong → Lingayen Plaza | 6.429 km | 472 seconds | LineString, 181 points |
| Pangasinan National High School → Lingayen Plaza | 1.766 km | 202 seconds | LineString, 41 points |

Both passed the existing service's route validation. These are road-driving estimates, not certified tricycle routes.
The tests called service factories directly and never used a database or saved a fare.
No backend issue requiring a rewrite was identified. An exact mapped name can still fail Nominatim search.

Only Balangobong, Lingayen Plaza, Pangasinan National High School and Pangasinan State University
have geocodingVerified=true. **334 entries remain unverified**, including all other schools.
OSM and geocoder indexes can differ or change; verification is evidence from this review, not a permanent guarantee.

## Automated verification and manual checks

- Existing validateLocations passed for all 338 entries within the unchanged 500-entry limit.
- Compared all 332 OSM source URLs and exact names against the extracted objects: zero mismatches and zero duplicate OSM URLs.
- Focused directory tests: **15 passed, 0 failed**, including all 43 education entries rendered and selected through the existing autocomplete component using its DOM test harness.
- node --check tests/localLocations.test.js: passed.
- npm.cmd test (the Windows invocation of npm test): **145 tests, 143 passed, 0 failed, 2 intentionally skipped**.
  RUN_FARE_API_INTEGRATION was explicitly set to 0. The database integration tests stayed disabled;
  applicable application tests stub database methods and do not load the actual .env.
  Bare npm test was initially blocked by PowerShell's npm.ps1 execution policy; npm.cmd required no policy change.
- git diff --check: passed; final diff reviewed.
- No real browser layout inspection or deployed-site verification was performed. The local component tests are not a substitute for those checks.

Manual browser steps at http://localhost:3003/calculator.html with the designated server running:

1. Hard-refresh; type Pangasinan National High School, Balangobong Elementary School, and Pangasinan State University.
   Confirm each exact name appears; use Down then Enter and check the complete Lingayen search text.
2. Type Lingayen Town Plaza and Pangapisan North. Confirm they find Lingayen Plaza and Pangapisan Norte.
   Also check the old names Sison Auditorium, Urduja Palace and Epiphany of Our Lord Parish.
3. Edit a selection and Reset. Enter an unlisted Philippine destination manually; ensure suggestions do not prevent manual input.
4. In Network tools, confirm one /data/lingayen-locations.json request and no provider/calculation requests while typing.
   Block the JSON and reload to check the existing manual-entry fallback.
5. At 360, 390, 768 and 1440 pixels, check suggestion visibility, keyboard focus and overflow.
6. Optionally calculate one of the two tested routes once and inspect the endpoints and DEMO fare/map.
   Do not save a test fare. Results can change with provider data and current database fare settings.

No commit, push, merge, deployment, .env edit, database write, provider rewrite or configuration change is part of this update.
Suggested commit message: feat: expand Lingayen directory with reviewed OSM locations
