# REPORT — What I Learned & What Works

## Summary

Built a SmartFarm REST API with Node.js/Express meeting all undergrad requirements plus the graduate extras: advanced filtering + pagination on `/api/readings` and centralized error middleware with requestId + timing.

## What I Learned

- Designing **RESTful** routes with clean separation (`/api/sensors`, nested `/api/sensors/:id/readings`, and global `/api/readings`).
- **Joi** validation patterns for schemas and returning **400**s with meaningful messages.
- Implementing **middleware**: request-lifecycle logging and a **centralized error handler** to standardize errors and capture duration.
- Building **filtering** and **pagination** that clamp/validate parameters and return consistent metadata.
- Producing **evidence** via curl/Postman and writing reproducible docs.

## Challenges & Fixes

- Early in development, invalid JSON bodies or malformed sensor fields (e.g., wrong type/status) produced Express’s default HTML error pages instead of JSON. Worse, bad input sometimes caused the server to throw uncaught exceptions, especially when PUT/POST payloads were missing fields.

- Fix:
  Introduced centralized error-handling middleware to intercept all errors.
  Ensured each validation error from Joi is converted into {status, message} with a 400 response code.
- Readings rely on the existence of their parent sensor. Initially, creating a reading for a deleted or non-existent sensor silently passed because there was no parent validation.

- Fix: Implemented a reusable middleware findSensorOr404 that:
  Validates sensor existence, Short-circuits the request with a 404, Standardizes error messaging
- Handling out-of-range pages was tricky:
  If page > totalPages, should that be an error or empty results?
  If limit is huge, should the server clamp or reject it?

- Fix:
  Out-of-range page → empty results + correct metadata (NOT an error)
  Invalid limits (<1 or >100) → 400 with clear message
- Using both res.on("finish") and console logs in route handlers caused duplicate logs for some routes.

- Fix: Centralized all logging into one global middleware before routes. Removed stray logs from handlers.
- **Date handling**: used `Date.parse()` and rejected invalid `from`/`to`.
- **min/max validation**: blocked `minValue > maxValue`.
- **Out-of-range pages**: return empty `results` with valid metadata (not an error).

## What Works / Incomplete

- All endpoints, validation, logging, centralized error handling **work**.
- Screenshots are included in PDF with proper documentation.

## Design Choices

- Keep **in-memory arrays** but include `type` on readings (derived from sensor) to simplify type filtering in `/api/readings`.
- Minimal dependencies for portability.
