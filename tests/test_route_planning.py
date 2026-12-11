from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
from rasterio.io import MemoryFile
from rasterio.transform import from_origin

from data_acquisition.obtain_data import DEM_EVALSCRIPT, request_raster
from route_planning.cost_surface import build_cost_surface
from route_planning.models import PlanningConfig
from route_planning.strategies.astar import AStarStrategy


class RoutePlanningTests(unittest.TestCase):
    def _open_surfaces(self, elevation: np.ndarray, scl: np.ndarray):
        height, width = elevation.shape
        transform = from_origin(500_000, 5_000_000, 10, 10)
        dem_mem = MemoryFile()
        s2_mem = MemoryFile()
        dem = dem_mem.open(
            driver="GTiff", width=width, height=height, count=2,
            dtype="float32", crs="EPSG:32635", transform=transform,
        )
        sentinel2 = s2_mem.open(
            driver="GTiff", width=width, height=height, count=8,
            dtype="float32", crs="EPSG:32635", transform=transform,
        )
        dem.write(elevation.astype(np.float32), 1)
        dem.write(np.ones((height, width), dtype=np.float32), 2)
        sentinel2.write(scl.astype(np.float32), 7)
        sentinel2.write(np.ones((height, width), dtype=np.float32), 8)
        return dem_mem, s2_mem, dem, sentinel2

    def test_astar_returns_path_on_valid_flat_terrain(self):
        elevation = np.zeros((30, 30), dtype=np.float32)
        scl = np.full((30, 30), 4, dtype=np.float32)
        dem_mem, s2_mem, dem, sentinel2 = self._open_surfaces(elevation, scl)
        try:
            costs, _ = build_cost_surface(dem, sentinel2, PlanningConfig())
            path = AStarStrategy().find_path(costs, (2, 2), (27, 27))
            self.assertGreater(len(path), 0)
            np.testing.assert_array_equal(path[0], (2, 2))
            np.testing.assert_array_equal(path[-1], (27, 27))
        finally:
            dem.close()
            sentinel2.close()
            dem_mem.close()
            s2_mem.close()

    def test_water_barrier_disconnects_route_when_class_six_is_blocked(self):
        elevation = np.zeros((30, 30), dtype=np.float32)
        scl = np.full((30, 30), 4, dtype=np.float32)
        scl[:, 15] = 6
        dem_mem, s2_mem, dem, sentinel2 = self._open_surfaces(elevation, scl)
        try:
            costs, blocked = build_cost_surface(dem, sentinel2, PlanningConfig())
            self.assertTrue(blocked[:, 15].all())
            path = AStarStrategy().find_path(costs, (15, 5), (15, 25))
            self.assertEqual(len(path), 0)
        finally:
            dem.close()
            sentinel2.close()
            dem_mem.close()
            s2_mem.close()

    def test_slope_barrier_disconnects_route_above_limit(self):
        elevation = np.zeros((30, 30), dtype=np.float32)
        elevation[:, 15:] = 100
        scl = np.full((30, 30), 4, dtype=np.float32)
        dem_mem, s2_mem, dem, sentinel2 = self._open_surfaces(elevation, scl)
        try:
            costs, blocked = build_cost_surface(dem, sentinel2, PlanningConfig(max_slope_degrees=10))
            self.assertTrue(blocked[:, 14:16].all())
            path = AStarStrategy().find_path(costs, (15, 5), (15, 25))
            self.assertEqual(len(path), 0)
        finally:
            dem.close()
            sentinel2.close()
            dem_mem.close()
            s2_mem.close()

    def test_dem_request_uses_glo90_and_bilinear_resampling(self):
        class FakeResponse:
            ok = True
            content = b"synthetic geotiff"
            status_code = 200
            text = ""

            @staticmethod
            def raise_for_status():
                return None

        class FakeSession:
            request_body = None

            def post(self, *_args, **kwargs):
                self.request_body = kwargs["json"]
                return FakeResponse()

        session = FakeSession()
        with tempfile.TemporaryDirectory() as temp_dir, patch.dict(
            os.environ, {"PROCESS_URL": "https://example.test/process"}
        ):
            output_path = Path(temp_dir) / "dem.tif"
            request_raster(
                session,
                "token",
                [24.9, 45.8, 24.91, 45.81],
                90,
                "dem",
                DEM_EVALSCRIPT,
                output_path,
                "2026-01-01",
                "2026-01-02",
            )
            dem_request = session.request_body["input"]["data"][0]
            self.assertEqual(dem_request["dataFilter"]["demInstance"], "COPERNICUS_90")
            self.assertEqual(dem_request["processing"]["upsampling"], "BILINEAR")
            self.assertEqual(dem_request["processing"]["downsampling"], "BILINEAR")
            self.assertEqual(output_path.read_bytes(), FakeResponse.content)


if __name__ == "__main__":
    unittest.main()
