/**
 * SmartFarm REST API 
 * - Sensors CRUD with Joi validation
 * - Nested readings routes
 * - Global logging middleware (method, path, duration)
 * - Centralized error handler with requestId and timing
 * - /api/readings supports advanced filtering + pagination
 */

const express = require("express");
const Joi = require("joi");

const app = express();
app.use(express.json());

// --- Request ID + start time early (Grad task 10b: req ID + timing) ---
app.use((req, res, next) => {
  req.requestId = Math.random().toString(36).slice(2, 8);
  req._startAt = Date.now();
  next();
});

// --- Global logging middleware (method, path, duration) ---
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - start;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms (reqId=${req.requestId})`);
  });
  next();
});

// --- In-memory data stores (Technical Requirement #2) ---
let sensors = [
  { id: 1, location: "Field A", type: "temperature", status: "active" },
  { id: 2, location: "Field B", type: "humidity", status: "inactive" },
  { id: 3, location: "North Plot", type: "moisture", status: "active" },
];

let readings = [
  { id: 1, sensorId: 1, timestamp: "2025-11-01T10:00:00Z", value: 23.5, type: "temperature" },
  { id: 2, sensorId: 1, timestamp: "2025-11-01T11:00:00Z", value: 24.0, type: "temperature" },
  { id: 3, sensorId: 2, timestamp: "2025-11-02T09:15:00Z", value: 56.2, type: "humidity" },
  { id: 4, sensorId: 3, timestamp: "2025-11-03T14:45:00Z", value: 31.7, type: "moisture" },
];

// --- Validation schemas (Technical Requirement #4) ---
const sensorSchema = Joi.object({
  location: Joi.string().min(3).required(),
  type: Joi.string().valid("temperature", "humidity", "moisture").required(),
  status: Joi.string().valid("active", "inactive").required(),
});

const readingSchema = Joi.object({
  timestamp: Joi.string().isoDate().required(),
  value: Joi.number().required(),
}).required();

// --- Helpers ---
function nextSensorId() {
  return sensors.length ? Math.max(...sensors.map(s => s.id)) + 1 : 1;
}
function nextReadingId() {
  return readings.length ? Math.max(...readings.map(r => r.id)) + 1 : 1;
}
function findSensorOr404(req, res, next) {
  const id = Number(req.params.id);
  const sensor = sensors.find(s => s.id === id);
  if (!sensor) {
    const err = new Error(`Sensor with ID ${id} not found`);
    err.statusCode = 404;
    return next(err);
  }
  req.sensor = sensor;
  next();
}

// --- CRUD: Sensors (Technical Requirement #3) ---
app.get("/api/sensors", (req, res) => {
  const { status } = req.query;
  let result = sensors;
  if (status) {
    if (!["active", "inactive"].includes(status)) {
      return res.status(400).json({ error: "status must be 'active' or 'inactive'", requestId: req.requestId });
    }
    result = result.filter(s => s.status === status);
  }
  res.json(result);
});

app.get("/api/sensors/:id", findSensorOr404, (req, res) => {
  res.json(req.sensor);
});

app.post("/api/sensors", (req, res, next) => {
  const { error, value } = sensorSchema.validate(req.body);
  if (error) {
    const err = new Error(error.details[0].message);
    err.statusCode = 400;
    return next(err);
  }
  const sensor = { id: nextSensorId(), ...value };
  sensors.push(sensor);
  res.status(201).json(sensor);
});

app.put("/api/sensors/:id", findSensorOr404, (req, res, next) => {
  const { error, value } = sensorSchema.validate(req.body);
  if (error) {
    const err = new Error(error.details[0].message);
    err.statusCode = 400;
    return next(err);
  }
  Object.assign(req.sensor, value);
  res.json(req.sensor);
});

app.delete("/api/sensors/:id", findSensorOr404, (req, res) => {
  const id = req.sensor.id;
  sensors = sensors.filter(s => s.id !== id);
  readings = readings.filter(r => r.sensorId !== id); // cascading delete behavior
  res.status(204).send();
});

// --- Nested routes: readings for a sensor (Technical Requirement #5) ---
app.get("/api/sensors/:id/readings", findSensorOr404, (req, res) => {
  const id = req.sensor.id;
  const result = readings.filter(r => r.sensorId === id);
  res.json(result);
});

app.post("/api/sensors/:id/readings", findSensorOr404, (req, res, next) => {
  const { error, value } = readingSchema.validate(req.body);
  if (error) {
    const err = new Error("Invalid reading: " + error.details[0].message);
    err.statusCode = 400;
    return next(err);
  }
  const { timestamp, value: v } = value;
  const newReading = {
    id: nextReadingId(),
    sensorId: req.sensor.id,
    timestamp,
    value: v,
    // derive type from sensor for convenience/queries
    type: req.sensor.type,
  };
  readings.push(newReading);
  res.status(201).json(newReading);
});

// --- Global collection endpoint for readings with filtering + pagination (Grad 10a + Tech Req #6) ---
app.get("/api/readings", (req, res, next) => {
  try {
    const {
      page = "1",
      limit = "10",
      type,
      minValue,
      maxValue,
      from,
      to,
    } = req.query;

    // validate page/limit
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    if (isNaN(pageNum) || pageNum < 1) {
      const err = new Error("page must be an integer >= 1");
      err.statusCode = 400;
      throw err;
    }
    if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
      const err = new Error("limit must be between 1 and 100");
      err.statusCode = 400;
      throw err;
    }

    // type validation if present
    if (type && !["temperature", "humidity", "moisture"].includes(type)) {
      const err = new Error("Invalid type: must be one of temperature, humidity, moisture");
      err.statusCode = 400;
      throw err;
    }

    let results = readings.slice();

    // apply filters
    if (type) results = results.filter(r => r.type === type);

    if (minValue !== undefined) {
      const mv = Number(minValue);
      if (Number.isNaN(mv)) {
        const err = new Error("minValue must be a number");
        err.statusCode = 400;
        throw err;
      }
      results = results.filter(r => r.value >= mv);
    }

    if (maxValue !== undefined) {
      const xv = Number(maxValue);
      if (Number.isNaN(xv)) {
        const err = new Error("maxValue must be a number");
        err.statusCode = 400;
        throw err;
      }
      results = results.filter(r => r.value <= xv);
    }

    if (minValue !== undefined && maxValue !== undefined) {
      if (Number(minValue) > Number(maxValue)) {
        const err = new Error("minValue cannot exceed maxValue");
        err.statusCode = 400;
        throw err;
      }
    }

    if (from) {
      const fromTs = Date.parse(from);
      if (Number.isNaN(fromTs)) {
        const err = new Error("Invalid date format for 'from' parameter");
        err.statusCode = 400;
        throw err;
      }
      results = results.filter(r => Date.parse(r.timestamp) >= fromTs);
    }

    if (to) {
      const toTs = Date.parse(to);
      if (Number.isNaN(toTs)) {
        const err = new Error("Invalid date format for 'to' parameter");
        err.statusCode = 400;
        throw err;
      }
      results = results.filter(r => Date.parse(r.timestamp) <= toTs);
    }

    // pagination
    const totalItems = results.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limitNum));
    const start = (pageNum - 1) * limitNum;
    const end = start + limitNum;
    const pageSlice = start >= totalItems ? [] : results.slice(start, end);

    const payload = {
      page: pageNum,
      pageSize: limitNum,
      totalItems,
      totalPages,
      hasNext: pageNum < totalPages,
      hasPrev: pageNum > 1,
      results: pageSlice,
    };

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

// --- Simulated failure route to demonstrate centralized error handling (Grad 10b C3) ---
app.get("/api/fail", (req, res, next) => {
  const err = new Error("Simulated failure");
  err.statusCode = 500;
  next(err);
});

// --- Centralized error handler (Grad 10b) ---
app.use((err, req, res, next) => {
  const duration = Date.now() - (req._startAt || Date.now());
  const status = err.statusCode || 500;
  const payload = {
    timestamp: new Date().toISOString(),
    requestId: req.requestId,
    path: req.originalUrl,
    method: req.method,
    status: status,
    message: err.publicMessage || err.message || "Internal Server Error"
  };

  // Log with timing; include stack only in development
  const logObj = { ...payload, durationMs: duration };
  if (process.env.NODE_ENV === "development" && err.stack) {
    logObj.stack = err.stack;
  }
  console.error("ERROR", logObj);

  if (process.env.NODE_ENV === "development" && err.stack) {
    payload.stack = err.stack;
  }

  res.status(status).json(payload);
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Listening on ${port}...`));
