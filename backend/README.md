# Pathfinder demo backend API

This README is the integration contract for the separate frontend and the person running the demo backend. It describes the API that is implemented in `backend/app.py`.

## What the backend does

The API accepts a route request, downloads the satellite and terrain rasters from Copernicus, runs the route planner, and saves the resulting GeoJSON. Acquisition and planning run in a background worker so the HTTP request can return immediately.

## Run locally

Run these commands from the repository root:

```powershell
py -m pip install -r backend/requirements.txt
py -m uvicorn backend.app:app --reload
```

The local API base URL is `http://127.0.0.1:8000`.

- Interactive API schema: `http://127.0.0.1:8000/docs`
- Liveness check: `GET http://127.0.0.1:8000/api/health`

Set `CDSE_CLIENT_ID` and `CDSE_CLIENT_SECRET` in the repository-root `.env.local` file before submitting jobs. Copy the variable names from the root `.env.example`. The acquisition package reads those credentials when a job starts.

## Frontend connection settings

The frontend should store the API base URL in its own environment/configuration, for example:

```text
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Use the equivalent variable format for your frontend framework. Do not hard-code the production URL in components.

The backend allows browser origins from `http://localhost:3000` and `http://localhost:5173` by default. Set `BACKEND_ALLOWED_ORIGINS` on the backend to a comma-separated list of the frontend's exact origins, including scheme and port where relevant:

```text
BACKEND_ALLOWED_ORIGINS=http://localhost:3000,https://demo.example.com
```

Restart the backend after changing this setting. The API accepts `GET` and `POST` requests with `Content-Type` and `Authorization` headers. The current demo API does not require an Authorization header or implement user authentication.

## End-to-end request flow

1. Frontend sends a JSON request to `POST /api/jobs`.
2. Backend responds with HTTP `202 Accepted` and a `job_id`.
3. Frontend polls `GET /api/jobs/{job_id}` until `status` becomes `completed` or `failed`.
4. On `completed`, frontend fetches `GET /api/jobs/{job_id}/result` and displays the returned GeoJSON LineString.
5. On `failed`, frontend displays the `error` field and does not request the result.

The first response can say `queued` or `running`; the worker may start before the response is sent. Poll every few seconds and stop polling as soon as the job is completed or failed.

## Submit a route job

### `POST /api/jobs`

Request header: `Content-Type: application/json`

```json
{
  "bbox": [24.90, 45.80, 25.10, 46.00],
  "start": [24.94, 45.84],
  "end": [25.06, 45.96],
  "from_date": "2026-06-01",
  "to_date": "2026-09-01",
  "resolution": 20,
  "cloud_cover": 30,
  "strategy": "astar",
  "max_slope_degrees": 10,
  "slope_cost_weight": 3,
  "impassable_scl_classes": [6]
}
```

Coordinates are WGS84 longitude/latitude in decimal degrees. `bbox` order is **west, south, east, north**. Both endpoints must lie inside the bounding box.

| Field | Type | Required | Default | Meaning / validation |
|---|---|---:|---:|---|
| `bbox` | 4 numbers | Yes | — | `[west, south, east, north]`; valid WGS84 bounds with west < east and south < north. |
| `start` | 2 numbers | Yes | — | `[longitude, latitude]` for the route start; must be inside `bbox`. |
| `end` | 2 numbers | Yes | — | `[longitude, latitude]` for the route end; must be inside `bbox`. |
| `from_date` | `YYYY-MM-DD` | No | 90 days ago | Start of Sentinel imagery window. |
| `to_date` | `YYYY-MM-DD` | No | Today | End of imagery window; cannot precede `from_date`. |
| `resolution` | number | No | `20` | Raster pixel size in metres; must be > 0 and <= 1000. CDSE also limits each output dimension to 2500 pixels. |
| `cloud_cover` | number | No | `30` | Maximum Sentinel-2 cloud cover percentage, from 0 to 100. |
| `strategy` | string | No | `"astar"` | Registered route search strategy. Currently `astar`. |
| `max_slope_degrees` | number | No | `10` | Hard maximum local terrain slope; must be > 0 and < 90. |
| `slope_cost_weight` | number | No | `3` | Additional relative cost for steeper traversable cells; must be >= 0. |
| `impassable_scl_classes` | integer array | No | `[6]` | Sentinel-2 scene classes to block; each value must be from 0 through 11. Class 6 is water. |

### Accepted response: HTTP `202`

```json
{
  "job_id": "4e8f3a5e3a9d4fd88f20f929305b9532",
  "status": "queued",
  "message": "Job queued.",
  "result_url": null,
  "summary": null,
  "error": null
}
```

Because the worker starts immediately, `status` or `message` can already have advanced to `running` by the time this response arrives. Save `job_id`; use it for all subsequent requests.

## Poll a job

### `GET /api/jobs/{job_id}`

All responses below have HTTP `200`. The fields are always present; values are `null` until they apply.

Queued or running:

```json
{
  "job_id": "4e8f3a5e3a9d4fd88f20f929305b9532",
  "status": "running",
  "message": "Planning route.",
  "result_url": null,
  "summary": null,
  "error": null
}
```

Completed:

```json
{
  "job_id": "4e8f3a5e3a9d4fd88f20f929305b9532",
  "status": "completed",
  "message": "Route planning completed.",
  "result_url": "/api/jobs/4e8f3a5e3a9d4fd88f20f929305b9532/result",
  "summary": {
    "strategy": "astar",
    "length_m": 18432.6,
    "weighted_cost": 20511.43
  },
  "error": null
}
```

Failed:

```json
{
  "job_id": "4e8f3a5e3a9d4fd88f20f929305b9532",
  "status": "failed",
  "message": "Route planning failed.",
  "result_url": null,
  "summary": null,
  "error": "The start endpoint falls on an impassable or invalid cell. Move it to a traversable location or adjust the constraints."
}
```

`message` may change from acquiring data to planning. Treat `status` as authoritative. `completed` and `failed` are terminal states. On failure, show `error` to the user in an appropriate UI state.

## Fetch the result

### `GET /api/jobs/{job_id}/result`

Call only after the status is `completed`. The response is a GeoJSON Feature with a LineString geometry whose coordinates are `[longitude, latitude]` pairs:

```json
{
  "type": "Feature",
  "properties": {
    "strategy": "astar",
    "length_m": 18432.6,
    "weighted_cost": 20511.43,
    "elevation_gain_m": 428.7,
    "max_slope_deg": 8.2,
    "avg_slope_deg": 2.4,
    "profile": [
      {
        "dist_m": 0,
        "elevation_m": 612.4,
        "slope_deg": 0,
        "land_cover": "Vegetation",
        "coord": [24.94, 45.84]
      }
    ],
    "max_slope_degrees": 10,
    "slope_cost_weight": 3,
    "impassable_scl_classes": [6]
  },
  "geometry": {
    "type": "LineString",
    "coordinates": [[24.94, 45.84], [24.95, 45.85]]
  }
}
```

The coordinate array above is abbreviated. The actual result contains the full path. The returned `result_url` is relative to the API base URL; construct the full URL from the configured base URL.

The `profile` array contains a DEM elevation sample for each route cell, with cumulative distance, segment slope, SCL-derived land-cover label, and WGS84 coordinate. The frontend uses these samples for the elevation chart and the elevation/slope summary metrics.

## HTTP errors

Errors returned directly by an endpoint use FastAPI's standard JSON format, for example `{"detail":"Job not found."}`.

| HTTP status | Meaning | Frontend behavior |
|---:|---|---|
| `202` | Job accepted. | Save `job_id` and start polling. |
| `200` | Status, result, or health request succeeded. | Read the returned JSON. |
| `404` | Unknown job ID, or a completed job's result file is missing. | Show an unavailable-job message. |
| `409` | Result requested before the job completed. | Poll status; fetch result only after `completed`. |
| `422` | Invalid request fields, coordinates, dates, strategy, or planning constraints. | Show the returned `detail`; let the user correct the input. |

A planning/acquisition failure is not an HTTP error from the polling endpoint: polling still returns HTTP `200`, with `status: "failed"` and an `error` field. A result request after a failed job returns HTTP `409` because there is no completed result.

## Minimal frontend example

This browser-side example shows the integration sequence. Replace `API_BASE_URL` with the frontend's configured value.

```javascript
const API_BASE_URL = "http://127.0.0.1:8000";

async function submitAndWaitForRoute(requestBody) {
  const submitResponse = await fetch(`${API_BASE_URL}/api/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestBody),
  });
  if (!submitResponse.ok) {
    throw new Error((await submitResponse.json()).detail ?? "Could not submit route job");
  }

  const job = await submitResponse.json();
  while (true) {
    const statusResponse = await fetch(`${API_BASE_URL}/api/jobs/${job.job_id}`);
    if (!statusResponse.ok) {
      throw new Error((await statusResponse.json()).detail ?? "Could not read job status");
    }

    const current = await statusResponse.json();
    if (current.status === "failed") {
      throw new Error(current.error ?? "Route planning failed");
    }
    if (current.status === "completed") {
      const resultResponse = await fetch(new URL(current.result_url, API_BASE_URL));
      if (!resultResponse.ok) {
        throw new Error("Could not fetch route result");
      }
      return { summary: current.summary, geojson: await resultResponse.json() };
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}
```

In the UI, expose queued/running state while the loop polls, show the error on failure, and pass the returned GeoJSON to the map component on success. A production frontend should also stop polling when the user leaves/cancels the screen.

## Backend runtime configuration

| Environment variable | Default | Purpose |
|---|---|---|
| `BACKEND_ALLOWED_ORIGINS` | `http://localhost:3000,http://localhost:5173` | Comma-separated browser origins allowed by CORS. |
| `BACKEND_JOB_DIR` | `backend/jobs` | Directory for each job's rasters and result GeoJSON. |
| `BACKEND_MAX_WORKERS` | `1` | Number of route jobs processed at once in this process. Values below 1 are treated as 1. |
| `CDSE_CLIENT_ID` | — | Copernicus OAuth client ID, loaded from root `.env.local`. |
| `CDSE_CLIENT_SECRET` | — | Copernicus OAuth client secret, loaded from root `.env.local`. |

## Demo runtime limits

- Job records exist only in process memory. Restarting the backend clears all job IDs and statuses; files remain on disk.
- Jobs run in a local thread pool. Use one backend process for this demo; multiple processes do not share job state.
- There is no job cancellation, retention cleanup, authentication, or durable queue in this demo.
- Each job's downloaded rasters and route GeoJSON are stored under `backend/jobs/{job_id}/` by default. Ensure the configured disk has room for raster files.
- Keep this API on a trusted development/demo network. It is not configured as a public production service.
