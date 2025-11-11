# GRAD.md — Graduate Tasks Details

## 10(a) Pagination + Advanced Filtering on `/api/readings`

**Parameters**

- `page` (int >=1, default 1) — validated; reject invalid
- `limit` (1..100, default 10) — validated; reject invalid
- `type` (temperature|humidity|moisture) — validated when present
- `minValue`, `maxValue` — numbers; enforce `minValue <= maxValue`
- `from`, `to` — ISO timestamps; reject bad formats

**Behavior**

- Filters are applied **before** pagination.
- Out-of-range `page` returns empty `results` but valid metadata.
- Unknown params are ignored; no crash.

**Response Shape**
Always returns:

```json
{
  "page": 1,
  "pageSize": 10,
  "totalItems": 0,
  "totalPages": 1,
  "hasNext": false,
  "hasPrev": false,
  "results": []
}
```

**Postman Results:**

- Basic paginated response (page=1, limit=10).
- Combined filters (e.g., `type=humidity&minValue=10`).
- Out-of-range page (page=999) → empty results + metadata.
- Invalid query → clear 400 JSON error.
- All screenshots included in PDF

## 10(b) Centralized Error Middleware + Timing

- Early middleware attaches `requestId` and `_startAt` timestamp.
- Global error handler returns JSON with: `timestamp`, `requestId`, `path`, `method`, `status`, `message`.
- Console logs include `durationMs`; stack only in `NODE_ENV=development`.
- Demonstration route `/api/fail` forwards error via `next(err)`.

**Postman Results:**

- 400 (validation) — invalid sensor payload.
- 404 — `GET /api/sensors/999`.
- 500 — `GET /api/fail`.
  For each: include the JSON body and the matching terminal log line (same `requestId`).
- All screenshots included in PDF

## How to Reproduce

```bash
npm install
node index.js
# try the curl commands in README.md
```
