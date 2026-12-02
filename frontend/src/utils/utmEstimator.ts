import { area, bboxPolygon, distance, point } from '@turf/turf'
import type { BBox, ImageBounds, LngLat, RasterFootprintEstimate } from '@/types/geo'

function getBboxDimensionsMeters(bbox: BBox): {
  widthMeters: number
  heightMeters: number
  centerLon: number
  centerLat: number
} {
  const [west, south, east, north] = bbox
  const centerLon = (west + east) / 2
  const centerLat = (south + north) / 2

  const widthMeters = distance(
    point([west, centerLat]),
    point([east, centerLat]),
    { units: 'meters' }
  )
  const heightMeters = distance(
    point([centerLon, south]),
    point([centerLon, north]),
    { units: 'meters' }
  )

  return { widthMeters, heightMeters, centerLon, centerLat }
}

/**
 * Estimates UTM EPSG, output raster dimensions (px) and area,
 * mirroring the logic inside data_acquisition/obtain_data.py.
 */
export function estimateRasterFootprint(
  bbox: BBox | null,
  resolution: number,
  start: LngLat | null = null,
  end: LngLat | null = null
): RasterFootprintEstimate | null {
  if (!bbox || !Number.isFinite(resolution) || resolution <= 0) return null
  const [west, south, east, north] = bbox
  if (!(west < east && south < north)) return null

  const { widthMeters, heightMeters, centerLon, centerLat } = getBboxDimensionsMeters(bbox)
  const utmZone = Math.max(1, Math.min(60, Math.floor((centerLon + 180) / 6) + 1))
  const epsg = (centerLat >= 0 ? 32600 : 32700) + utmZone

  const widthPx = Math.max(1, Math.round(widthMeters / resolution))
  const heightPx = Math.max(1, Math.round(heightMeters / resolution))
  const areaKm2 = area(bboxPolygon(bbox)) / 1_000_000

  const straightLineKm =
    start && end
      ? distance(point(start), point(end), { units: 'kilometers' })
      : null

  return {
    epsg,
    utmZone,
    widthPx,
    heightPx,
    areaKm2,
    straightLineKm,
    exceedsSoftLimit: widthPx > 2000 || heightPx > 2000,
    exceedsHardLimit: widthPx > 2500 || heightPx > 2500,
  }
}

/** Auto-generates a padded WGS84 BBOX enclosing start and end points. */
export function computeAutoBbox(
  start: LngLat,
  end: LngLat,
  paddingFactor = 0.28
): BBox {
  const minLon = Math.min(start[0], end[0])
  const maxLon = Math.max(start[0], end[0])
  const minLat = Math.min(start[1], end[1])
  const maxLat = Math.max(start[1], end[1])

  const dLon = Math.max(maxLon - minLon, 0.04) * paddingFactor
  const dLat = Math.max(maxLat - minLat, 0.03) * paddingFactor

  return [
    Number(Math.max(-180, minLon - dLon).toFixed(5)),
    Number(Math.max(-90, minLat - dLat).toFixed(5)),
    Number(Math.min(180, maxLon + dLon).toFixed(5)),
    Number(Math.min(90, maxLat + dLat).toFixed(5)),
  ]
}

/** Converts [west, south, east, north] to MapLibre ImageSource corner array. */
export function bboxToImageBounds(bbox: BBox): ImageBounds {
  const [west, south, east, north] = bbox
  return [
    [west, north],
    [east, north],
    [east, south],
    [west, south],
  ]
}

/** Computes the smallest clean pixel size (m) keeping the raster safely under Sentinel Hub limits. */
export function computeRecommendedResolution(bbox: BBox, targetMaxPx = 1950): number {
  const { widthMeters, heightMeters } = getBboxDimensionsMeters(bbox)
  const maxDim = Math.max(widthMeters, heightMeters)
  const rawRes = maxDim / targetMaxPx

  if (rawRes <= 10) return 10
  if (rawRes <= 20) return 20
  if (rawRes <= 30) return 30
  if (rawRes <= 50) return 50
  return Math.ceil(rawRes / 10) * 10
}