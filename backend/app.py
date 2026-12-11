from __future__ import annotations

import json
import os
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from threading import Lock
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from data_acquisition.obtain_data import DataAcquisition, validate_inputs
from route_planning.models import PlanningConfig
from route_planning.planner import plan_route, strategy_names


DEFAULT_JOB_DIR = Path(__file__).resolve().parent / "jobs"
JOB_DIR = Path(os.getenv("BACKEND_JOB_DIR", str(DEFAULT_JOB_DIR))).resolve()
MAX_WORKERS = max(1, int(os.getenv("BACKEND_MAX_WORKERS", "1")))

app = FastAPI(
    title="Pathfinder Route Planning API",
    description="Demo API for acquiring terrain data and planning a candidate route.",
    version="0.1.0",
    telemetry={"tracing": False, "metrics": False, "logs": False},
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "BACKEND_ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173"
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)

_executor = ThreadPoolExecutor(max_workers=MAX_WORKERS, thread_name_prefix="route-job")
_jobs: dict[str, dict[str, object]] = {}
_jobs_lock = Lock()
_futures: set[Future[None]] = set()


class RouteJobRequest(BaseModel):
    """Inputs for one AOI acquisition and route-planning job."""

    bbox: tuple[float, float, float, float] = Field(
        description="AOI as west, south, east, north in WGS84 degrees."
    )
    start: tuple[float, float] = Field(description="Route start as longitude, latitude.")
    end: tuple[float, float] = Field(description="Route end as longitude, latitude.")
    from_date: date = Field(default_factory=lambda: date.today() - timedelta(days=90))
    to_date: date = Field(default_factory=date.today)
    resolution: float = Field(default=20, gt=0, le=1000)
    cloud_cover: float = Field(default=30, ge=0, le=100)
    strategy: str = "astar"
    max_slope_degrees: float = Field(default=10, gt=0, lt=90)
    slope_cost_weight: float = Field(default=3, ge=0)
    impassable_scl_classes: list[int] = Field(default_factory=lambda: [6])


def _job_snapshot(job_id: str) -> dict[str, object]:
    with _jobs_lock:
        job = _jobs.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="Job not found.")
        return dict(job)


def _set_job(job_id: str, **updates: object) -> None:
    with _jobs_lock:
        _jobs[job_id].update(updates)


def _run_job(job_id: str, request: RouteJobRequest) -> None:
    job_dir = JOB_DIR / job_id
    data_dir = job_dir / "data"
    output_path = job_dir / "planned_route.geojson"
    try:
        job_dir.mkdir(parents=True, exist_ok=True)
        _set_job(job_id, status="running", message="Acquiring satellite and terrain data.")
        paths = DataAcquisition().obtain_data(
            bbox=request.bbox,
            start=request.start,
            end=request.end,
            from_date=request.from_date.isoformat(),
            to_date=request.to_date.isoformat(),
            resolution=request.resolution,
            cloud_cover=request.cloud_cover,
            output=data_dir,
            endpoints_output=job_dir / "road_endpoints.geojson",
        )

        _set_job(job_id, message="Planning route.")
        config = PlanningConfig(
            max_slope_degrees=request.max_slope_degrees,
            slope_cost_weight=request.slope_cost_weight,
            impassable_scl_classes=frozenset(request.impassable_scl_classes),
        )
        result = plan_route(
            dem_path=paths["dem"],
            sentinel2_path=paths["sentinel2"],
            endpoints_path=paths["road_endpoints"],
            output_path=output_path,
            strategy_name=request.strategy,
            config=config,
        )
        _set_job(
            job_id,
            status="completed",
            message="Route planning completed.",
            result_url=f"/api/jobs/{job_id}/result",
            summary={
                "strategy": result.strategy,
                "length_m": round(result.length_m, 2),
                "weighted_cost": round(result.weighted_cost, 2),
            },
        )
    except Exception as exc:
        _set_job(job_id, status="failed", message="Route planning failed.", error=str(exc))


def _discard_future(future: Future[None]) -> None:
    with _jobs_lock:
        _futures.discard(future)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/jobs", status_code=202)
def create_job(request: RouteJobRequest) -> dict[str, object]:
    """Queue acquisition and planning, returning a job ID immediately."""
    if request.strategy not in strategy_names():
        raise HTTPException(
            status_code=422,
            detail=f"Unknown strategy. Available strategies: {', '.join(strategy_names())}.",
        )
    try:
        validate_inputs(
            request.bbox,
            request.start,
            request.end,
            request.from_date.isoformat(),
            request.to_date.isoformat(),
            request.resolution,
            request.cloud_cover,
        )
        config = PlanningConfig(
            max_slope_degrees=request.max_slope_degrees,
            slope_cost_weight=request.slope_cost_weight,
            impassable_scl_classes=frozenset(request.impassable_scl_classes),
        )
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    job_id = uuid4().hex
    with _jobs_lock:
        _jobs[job_id] = {
            "job_id": job_id,
            "status": "queued",
            "message": "Job queued.",
            "result_url": None,
            "summary": None,
            "error": None,
        }
        future = _executor.submit(_run_job, job_id, request)
        _futures.add(future)
        future.add_done_callback(_discard_future)
    return _job_snapshot(job_id)


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str) -> dict[str, object]:
    return _job_snapshot(job_id)


@app.get("/api/jobs/{job_id}/result")
def get_job_result(job_id: str) -> dict[str, object]:
    job = _job_snapshot(job_id)
    if job["status"] != "completed":
        raise HTTPException(status_code=409, detail="The route result is not ready.")
    result_path = JOB_DIR / job_id / "planned_route.geojson"
    if not result_path.is_file():
        raise HTTPException(status_code=404, detail="Route result file not found.")
    return json.loads(result_path.read_text(encoding="utf-8"))


@app.on_event("shutdown")
def shutdown_executor() -> None:
    _executor.shutdown(wait=False, cancel_futures=True)
