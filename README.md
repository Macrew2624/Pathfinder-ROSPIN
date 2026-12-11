# Pathfinder-ROSPIN

Pathfinder-ROSPIN acquires satellite and elevation data, then plans a candidate
route across the selected area. It includes a Vue web frontend, a FastAPI
backend, a data acquisition package, and a route planner.

## Project layout

```text
backend/          FastAPI job API and backend setup guide
data/             Downloaded satellite rasters only
data_acquisition/ CDSE data download code and acquisition guide
frontend/         Vue + Vite web application and frontend setup guide
route_planning/   Terrain cost surface, route strategies, inputs, and guide
config.py         Shared project paths and planning defaults
requirements.txt  Python dependencies used by the project
```

The frontend talks to the backend over HTTP. The backend runs acquisition and
route planning as a background job and returns a GeoJSON route. The current
planner provides one A* candidate; the frontend's additional optimizer options
are demo controls when mock mode is enabled.

## Run the application

### 1. Configure Copernicus credentials

Copy `.env.example` to `.env.local` in the repository root and fill in the
CDSE OAuth client ID and secret. Keep `.env.local` private; Git ignores it.
Live data acquisition requires access to the Sentinel Hub Process API.
Pathfinder requests the Copernicus DEM GLO-90 product.

### 2. Start the backend

From the repository root, install the Python dependencies and start FastAPI:

```powershell
py -m pip install -r backend/requirements.txt
py -m uvicorn backend.app:app --reload
```

The API listens at `http://localhost:8000`. Check `http://localhost:8000/docs`
for the interactive API documentation.

### 3. Start the frontend

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`). The
frontend uses the live backend by default. To change the API URL or switch to
the simulated demo, copy `frontend/.env.example` to `frontend/.env.local` and
set `VITE_API_BASE_URL` or `VITE_USE_MOCK_API=true`.

## Run individual components

- [Data acquisition guide](data_acquisition/README.md): download Sentinel-1,
  Sentinel-2, and Copernicus DEM rasters for an area of interest.
- [Route planning guide](route_planning/README.md): plan and inspect a route
  using local rasters and tune the slope constraint and cost.
- [Backend API guide](backend/README.md): request format, job lifecycle,
  runtime settings, and API responses.
- [Frontend guide](frontend/README.md): frontend configuration and standalone
  development commands.

## Run tests

From the repository root, run the synthetic backend tests with:

```powershell
py -B -m unittest discover -s tests -p test_route_planning.py -v
```

Check that the frontend's example AOIs are valid from the `frontend/` folder:

```powershell
npm.cmd test
```

The tests use synthetic route rasters and do not download data or require CDSE
credentials. They validate example inputs and route-planner behavior under
water and slope barriers; they do not certify a route through each real AOI.

Python modules and CLI commands should be run from the repository root so
`config.py` and the shared project dependencies resolve correctly. Keep
satellite rasters in `data/`, endpoint GeoJSON in `route_planning/input/`, and
planned routes in `route_planning/output/` or the backend's configured job
directory.
