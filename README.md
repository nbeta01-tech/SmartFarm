# SmartFarm REST API — Graduate Version

This is a complete implementation of the **SmartFarm** backend built with **Node.js** and **Express**, including:

- Sensors CRUD with **Joi** validation
- Nested **readings** routes
- Query parameter filtering
- **Graduate**: Advanced filtering + pagination on `/api/readings`
- **Graduate**: Centralized error-handling middleware with requestId + timing
- Global logging middleware (method, path, duration)

Tested with **Node.js v22.20.0**.

## 1) Setup

```bash
# from project root
npm install
npm run start  # or: node index.js
# optional dev mode auto-restart
npm run dev
```

Server starts on `PORT` env var or defaults to `3000`:

```bash
PORT=5000 node index.js
```

## 2) Quick Checks

```bash
# list sensors
curl -s http://localhost:3000/api/sensors | jq .

# create sensor
curl -s -X POST http://localhost:3000/api/sensors   -H "Content-Type: application/json"   -d '{"location":"Field C","type":"moisture","status":"active"}' | jq .

# readings for sensor 1
curl -s http://localhost:3000/api/sensors/1/readings | jq .

# invalid sensor (shows JSON 400 with error handler)
curl -s -X POST http://localhost:3000/api/sensors   -H "Content-Type: application/json"   -d '{"location":"x","type":"wrong","status":"on"}' | jq .

# global readings with filters + pagination
curl -s "http://localhost:3000/api/readings?type=temperature&minValue=20&limit=1&page=1" | jq .

# out-of-range page
curl -s "http://localhost:3000/api/readings?page=999&limit=10" | jq .

# trigger centralized 500
curl -s http://localhost:3000/api/fail | jq .
```

## 3) Endpoints

### Sensors

- `GET /api/sensors` — optional `?status=active|inactive`
- `GET /api/sensors/:id`
- `POST /api/sensors` — body `{location, type, status}`
- `PUT /api/sensors/:id` — body `{location, type, status}`
- `DELETE /api/sensors/:id` — cascades delete of that sensor's readings

### Readings (nested)

- `GET /api/sensors/:id/readings`
- `POST /api/sensors/:id/readings` — body `{timestamp (ISO), value (number)}`

### Global Readings (graduate)

- `GET /api/readings`
  - `page` (int >=1, default 1)
  - `limit` (1..100, default 10)
  - `type` (temperature|humidity|moisture)
  - `minValue`, `maxValue` (numbers; `minValue <= maxValue`)
  - `from`, `to` (ISO timestamps; inclusive)

Returns:

```json
{
  "page": 1,
  "pageSize": 10,
  "totalItems": 47,
  "totalPages": 5,
  "hasNext": true,
  "hasPrev": false,
  "results": []
}
```

## 4) Postman Guide (what to do)

1. **Create a new Collection** → _SmartFarm (Grad)_.
2. Add requests:
   - `GET http://localhost:3000/api/sensors`
   - `POST http://localhost:3000/api/sensors` → Body → raw → JSON:
     ```json
     { "location": "North Field", "type": "temperature", "status": "active" }
     ```
   - `GET http://localhost:3000/api/sensors/1/readings`
   - `POST http://localhost:3000/api/sensors/1/readings` → Body → raw → JSON:
     ```json
     { "timestamp": "2025-11-08T10:00:00Z", "value": 23.7 }
     ```
   - `GET http://localhost:3000/api/readings?type=humidity&minValue=10&maxValue=60&page=1&limit=2`
   - Invalid examples (to show 400/404/500):
     - `POST /api/sensors` with invalid body (bad `type`/`status`).
     - `GET /api/sensors/999` (404).
     - `GET /api/fail` (500).
3. **screenshots** showing:
   - All Screenshots included in the PDF
4. Export the collection: _… → Export → Collection v2.1_, save as `postman_collection.json`.

## 5) Notes

- Logs print `METHOD PATH STATUS - Xms (reqId=abc123)`.
- Centralized errors return JSON with `timestamp`, `requestId`, `path`, `method`, `status`, `message`.
- Production mode hides stack traces: `NODE_ENV=production node index.js`.
