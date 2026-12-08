
# Member 2 - Backend Development Documentation

## Contributor Information

- Full Name: John Nicole Adolfo
- Section: IV - BSIT - A
- Course: ELEC 3 - Node.js
- Instructor: Carl Gustaf Patrik B. Ferrer
- Case Study: CS-08 Tricycle Fare Tracking System
- GitHub: adolfojohn29-blip
- Branch: feat/fare-osrm-tests
- Date: December 8, 2026

## 1. Responsibilities

Member 2 is responsible for fare calculation,
external API integration, route and fare history
endpoints, and automated backend testing.

## 2. Completed Features

- Isolated local development environment
- Configurable DEMO fare calculation
- Student, senior citizen, and PWD discounts
- Minimum fare validation
- Nominatim location geocoding
- Geocoding cache and request pacing
- OSRM road distance and duration calculation
- GeoJSON route geometry
- Route calculation REST API
- Protected route history
- Fare history retrieval
- Secure server-side fare saving
- Authorized fare deletion
- Passenger ownership filtering
- Administrator authorization
- MySQL transaction commit and rollback
- Database and file activity logging
- External API error handling
- Automated unit and integration testing

## 3. Implemented API Endpoints

| Method | Endpoint | Authentication |
| --- | --- | --- |
| POST | /api/routes/calculate | Public |
| GET | /api/routes | Required |
| GET | /api/fares | Required |
| GET | /api/fares/:id | Owner or admin |
| POST | /api/fares | Required |
| DELETE | /api/fares/:id | Owner or admin |

Passengers can only access and delete their own
fare records. Administrators can access and delete
fare records belonging to other users.

## 4. Frontend Integration Guide

### Calculate a Route

POST /api/routes/calculate

Example JSON request:

```json
{
    "origin": "SM City Rosales",
    "destination": "Rosales Municipal Hall",
    "discount_type": "student"
}
```

The response contains the route information,
GeoJSON geometry, distance, duration,
fare settings ID, and estimated fare breakdown.

This endpoint calculates a fare without saving it.

### Save a Fare

POST /api/fares

Use the same request body as the route calculation
endpoint and include the authentication header:

Authorization: Bearer TOKEN

The backend recalculates the route and fare using
the active database fare settings.

Client-submitted fare amounts, distances,
and user IDs are not trusted.

Successful saving returns HTTP 201 with:

- fare_id
- route_id
- fare_setting_id
- route
- fare

### Retrieve Fare History

GET /api/fares

Returns the total number of returned records
and the fares array.

The current implementation returns up to 100
records, ordered by descending fare ID.

### Retrieve a Specific Fare

GET /api/fares/:id

Returns the selected fare and associated
route information when authorized.

### Delete a Fare

DELETE /api/fares/:id

Returns HTTP 200 when the deletion succeeds.

The fare calculation is deleted while the
associated route history and audit logs
are preserved.

## 5. Security Implementation

- JWT authentication
- Role-based authorization
- Passenger ownership filtering
- Parameterized MySQL queries
- Server-side fare calculation
- Input and record ID validation
- Database transaction protection
- Safe external API error responses
- Private environment variables excluded from Git
- Runtime logs and node_modules excluded from Git

Unauthorized access to another passenger's
fare record returns HTTP 404 to avoid exposing
private record existence.

## 6. Transaction Management

Fare saving uses a single MySQL transaction
for the following operations:

1. Insert route history.
2. Insert fare calculation.
3. Insert database activity log.
4. Commit all database changes.

If an error occurs before the transaction is
committed, the application performs a rollback.

The database connection is released after
the operation.

File activity logging is published through
EventEmitter after a successful database commit.

## 7. Automated Testing

Final verified test results:

| Test Category | Passed |
| --- | ---: |
| Fare calculation | 15 |
| Nominatim geocoding | 10 |
| OSRM routing | 12 |
| REST API integration | 8 |
| Transaction rollback | 1 |
| Error handling | 8 |
| Total | 54 |

Failed: 0

Skipped: 0

Cancelled: 0

The REST API integration count includes
seven subtests and one parent test.

### Run Standard Tests

```powershell
npm test
```

Database integration tests are skipped by default.

### Run Complete Automated Tests

```powershell
$env:RUN_FARE_API_INTEGRATION = "1"

try {
    node --env-file=.env --test --test-concurrency=1
} finally {
    Remove-Item Env:RUN_FARE_API_INTEGRATION -ErrorAction SilentlyContinue
}
```

The database integration tests require the isolated
Member 2 development database and account.

External API responses are mocked during
automated integration testing.

The tests use actual HTTP requests and MySQL
transactions. Temporary route and fare records
are cleaned up, while test audit logs are retained.

## 8. Live Route Calculation Example

- Origin: SM City Rosales
- Destination: Rosales Municipal Hall
- Distance: 5.354 kilometers
- Duration: 528 seconds
- Discount: Student
- Estimated DEMO fare: PHP 29.42

This result was successfully verified through
live external API integration.

All fare values are estimates for academic
demonstration only and are not official fare rates.

## 9. Programming Concepts Applied

- JavaScript variables and constants
- Functions and return values
- Arrays and objects
- Conditional statements
- Arrow functions
- Array methods and callbacks
- Promises
- Asynchronous programming
- Async/await
- Try/catch/finally
- ES Modules
- Express middleware
- RESTful API operations
- EventEmitter
- Callback-based file logging
- Automated testing

## 10. Screenshot Evidence

| Evidence | Screenshot |
| --- | --- |
| Git environment | [View](screenshots/member2/01_git_environment.png) |
| Database connection | [View](screenshots/member2/02_database_connection.png) |
| Service tests | [View](screenshots/member2/03_service_tests.png) |
| Live route calculation | [View](screenshots/member2/04_route_calculation.png) |
| External API integration | [View](screenshots/member2/04a_external_api_integration.png) |
| Authentication protection | [View](screenshots/member2/05_fare_api_authentication.png) |
| Fare history authorization | [View](screenshots/member2/06_fare_history_authorization.png) |
| Transactional fare saving | [View](screenshots/member2/07_fare_save_transaction.png) |
| Authorized fare deletion | [View](screenshots/member2/08_fare_delete.png) |
| Transaction rollback | [View](screenshots/member2/09_transaction_rollback.png) |
| Initial automated test suite | [View](screenshots/member2/10_final_automated_tests.png) |
| Complete 54-test suite | [View](screenshots/member2/10a_complete_54_tests.png) |

## 11. GitHub Contribution History

| Commit | Contribution |
| --- | --- |
| 07cccc6 | Isolated database configuration |
| 533b621 | Fare calculation and unit tests |
| c602f34 | Nominatim integration |
| 5a5d1f8 | OSRM routing integration |
| 05cccdc | Route calculation and history APIs |
| 6681e3b | Protected fare history retrieval |
| 351aa90 | Backend testing screenshots |
| 05e0ad8 | Transactional fare saving |
| 3dafb85 | Authorized fare deletion |
| fbce5e1 | REST API and rollback tests |
| 940543f | External API error handling |
| 187914d | Source code contributor headers |

## 12. Known Limitations

- Live external API availability depends on
  internet connectivity and provider availability.
- External providers may experience timeouts.
- Fare values are configurable academic estimates.
- OSRM uses a driving routing profile rather than
  a dedicated tricycle routing profile.
- Fare settings may change between preview and saving.
- Discount eligibility is selected by the user
  and is not independently verified.
- Automated integration tests are restricted
  to the Member 2 development database.
- Full frontend integration requires team testing.
- Official instructor compliance review is pending.

## 13. AI Usage Disclosure

AI assistance was used for implementation guidance,
debugging, code review, test development,
and documentation.

The implementation was executed and tested
in the isolated Member 2 development environment.

## 14. Handover

The planned Member 2 backend features have been
implemented and tested.

The frontend developer can integrate the documented
API endpoints into the passenger dashboard,
interactive map, fare calculator, and history views.

Final pull request review, instructor compliance
checking, and full-system integration remain pending.
