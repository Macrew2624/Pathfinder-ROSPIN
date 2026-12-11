Pathfinder-ROSPIN

Satellite-powered road planning platform that uses metaheuristic optimization to identify suitable routes for new roads.

Pathfinder-ROSPIN acquires satellite and elevation data, then plans a candidate route across the selected area. It includes a Vue web frontend, a FastAPI backend, a data acquisition package, and a route planner.

Project layout
text
backend/          FastAPI job API and backend setup guide
data/             Downloaded satellite rasters only
data_acquisition/ CDSE data download code and acquisition guide
frontend/         Vue + Vite web application and frontend setup guide
route_planning/   Terrain cost surface, route strategies, inputs, and guide
config.py         Shared project paths and planning defaults
requirements.txt  Python dependencies used by the project


The frontend talks to the backend over HTTP. The backend runs acquisition and route planning as a background job and returns a GeoJSON route. The current planner provides one A* candidate; the frontend's additional optimizer options are demo controls when mock mode is enabled.

Run the application
1. Configure Copernicus credentials

Copy .env.example to .env.local in the repository root and fill in the CDSE OAuth client ID and secret. Keep .env.local private; Git ignores it.

Live data acquisition requires access to the Sentinel Hub Process API. Pathfinder requests the Copernicus DEM GLO-90 product.

2. Start the backend

From the repository root, install the Python dependencies and start FastAPI:

bash
py -m pip install -r backend/requirements.txt
py -m uvicorn backend.app:app --reload


The API listens at http://localhost:8000. Check http://localhost:8000/docs for the interactive API documentation.

3. Start the frontend

In a second terminal:

bash
cd frontend
npm install
npm run dev


Open the local URL printed by Vite (usually http://localhost:5173).

The frontend uses the live backend by default. To change the API URL or switch to the simulated demo, copy frontend/.env.example to frontend/.env.local and set VITE_API_BASE_URL or VITE_USE_MOCK_API=true.

Run individual components
Data acquisition

The data_acquisition/ package downloads Sentinel-1, Sentinel-2, and Copernicus DEM rasters for an area of interest.

DataAcquisition.obtain_data() is the reusable method; the command-line parser gathers the same values from terminal arguments and calls it.

Call it from Python:

python
from data_acquisition.obtain_data import DataAcquisition

acquisition = DataAcquisition()
files = acquisition.obtain_data(
    bbox=(24.90, 45.80, 25.10, 46.00),
    start=(24.94, 45.84),
    end=(25.06, 45.96),
    from_date="2026-06-01",
    to_date="2026-09-01",
    output="data",
)
print(files["sentinel2"])


The returned dictionary contains Path values for sentinel2, sentinel1, dem, and road_endpoints.

You can also pass client_id and client_secret to DataAcquisition(...) directly, for example when the application manages secrets outside a local env file.

See the Data acquisition guide for details.

Route planning

The route_planning/ package builds a terrain cost surface from the acquired DEM and Sentinel-2 rasters, then runs a selectable route-search strategy.

The initial strategy is A* via pyastar2d. Its defaults block water (Sentinel-2 SCL class 6), invalid pixels, and terrain above a 10-degree local slope.

See the Route planning guide for details.

Backend

See the Backend API guide for request formats, job lifecycle, runtime settings, and API responses.

Frontend

See the Frontend guide for frontend configuration and standalone development commands.

Run tests

From the repository root, run the synthetic backend tests:

bash
py -B -m unittest discover -s tests -p test_route_planning.py -v


Check that the frontend's example AOIs are valid from the frontend/ folder:

bash
npm.cmd test


The tests use synthetic route rasters and do not download data or require CDSE credentials. They validate example inputs and route-planner behavior under water and slope barriers; they do not certify a route through each real AOI.

Python modules and CLI commands should be run from the repository root so config.py and the shared project dependencies resolve correctly.

Keep satellite rasters in data/, endpoint GeoJSON in route_planning/input/, and planned routes in route_planning/output/ or the backend's configured job directory.