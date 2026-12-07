# Data acquisition

`obtain_data.py` requests clipped raster layers from the Copernicus Data Space
Ecosystem (CDSE) Sentinel Hub Process API. Raster outputs go to the selected
directory (the project `data/` folder by default). Endpoint GeoJSON is saved
separately at `route_planning/input/road_endpoints.geojson` by default, keeping
`data/` limited to satellite rasters.

The acquisition includes Sentinel-2 L2A imagery (B02, B03, B04, B08, B11,
B12, scene classification, and data mask), Sentinel-1 GRD (VV, VH, and data
mask), and Copernicus DEM GLO-90 (elevation and data mask). Satellite imagery
is mosaicked over the selected date range. Sentinel-2 uses a least-cloudy
mosaic and the selected maximum cloud-cover limit. The DEM is static.

## Credentials and dependencies

From the repository root, install project dependencies:

```powershell
py -m pip install -r requirements.txt
```

Copy the root `.env.example` to `.env.local` and enter your CDSE OAuth client
credentials. `.env.local` is ignored by Git. The CDSE account must have access
to the Sentinel Hub Process API.

## Download data

Coordinates use WGS84 longitude/latitude. Bounding box order is west, south,
east, north; both endpoints must lie inside it.

```powershell
py -m data_acquisition.obtain_data `
  --bbox 24.90 45.80 25.10 46.00 `
  --start 24.94 45.84 `
  --end 25.06 45.96 `
  --from-date 2026-06-01 `
  --to-date 2026-09-01 `
  --resolution 20 `
  --cloud-cover 30 `
  --output .\data
```

Defaults are a 90-day imagery window, 10 m output pixels, and 30% maximum
Sentinel-2 cloud cover. Each requested raster dimension is limited to 2,500
pixels. Reduce the bounding box or use a coarser resolution if the request
exceeds that limit.

The output directory contains:

- `sentinel2_l2a.tif`
- `sentinel1_grd.tif`
- `copernicus_dem_glo90.tif`

Endpoint coordinates are saved to `route_planning/input/road_endpoints.geojson`.
Use `--endpoints-output` to choose another location.

## Use from Python

`DataAcquisition.obtain_data()` accepts the same inputs as the CLI and returns
a dictionary of `Path` values keyed by `sentinel2`, `sentinel1`, `dem`, and
`road_endpoints`.

```python
from data_acquisition.obtain_data import DataAcquisition

files = DataAcquisition().obtain_data(
    bbox=(24.90, 45.80, 25.10, 46.00),
    start=(24.94, 45.84),
    end=(25.06, 45.96),
    from_date="2026-06-01",
    to_date="2026-09-01",
    resolution=20,
    output="data",
    endpoints_output="route_planning/input/road_endpoints.geojson",
)
print(files["sentinel2"])
```

Run the command from the repository root. You can pass `client_id`,
`client_secret`, or an alternate `env_file` to `DataAcquisition` when your
application supplies credentials through another mechanism.
