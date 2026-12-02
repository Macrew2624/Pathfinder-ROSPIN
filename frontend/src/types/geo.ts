/** WGS84 [longitude, latitude] — matches data_acquisition/obtain_data.py */
export type LngLat = [lon: number, lat: number]

/** WGS84 [west, south, east, north] — matches data_acquisition/obtain_data.py */
export type BBox = [west: number, south: number, east: number, north: number]

/** MapLibre image source coordinates: [topLeft, topRight, bottomRight, bottomLeft] */
export type ImageBounds = [
  topLeft: LngLat,
  topRight: LngLat,
  bottomRight: LngLat,
  bottomLeft: LngLat,
]

export type RasterLayerKey =
  | 'sentinel2_rgb'
  | 'sentinel2_ndvi'
  | 'sentinel2_scl'
  | 'sentinel1_sar'
  | 'dem_elevation'
  | 'dem_slope'
  | 'cost_surface'

export interface OverlayImageLayer {
  key: RasterLayerKey
  label: string
  sensor: string
  description: string
  url: string
  bounds: ImageBounds
  visible: boolean
  opacity: number
  legendColors: string[]
  legendLabels: [minLabel: string, maxLabel: string]
}

export interface RasterFootprintEstimate {
  epsg: number
  utmZone: number
  widthPx: number
  heightPx: number
  areaKm2: number
  straightLineKm: number | null
  exceedsSoftLimit: boolean
  exceedsHardLimit: boolean
}