import { distance, point } from '@turf/turf'
import type { BBox, LngLat } from '@/types/geo'
import { estimateRasterFootprint } from './utmEstimator'

export interface ValidationResult {
  isValid: boolean
  errors: Record<string, string>
  warnings: string[]
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MIN_ENDPOINT_DISTANCE_M = 50

function isValidCalendarDate(isoDate: string): boolean {
  if (!ISO_DATE_RE.test(isoDate)) return false
  const parsed = new Date(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return false
  return parsed.toISOString().slice(0, 10) === isoDate
}

export function validateMissionInputs(params: {
  bbox: BBox | null
  start: LngLat | null
  end: LngLat | null
  fromDate: string
  toDate: string
  resolution: number
  cloudCover: number
}): ValidationResult {
  const errors: Record<string, string> = {}
  const warnings: string[] = []
  const { bbox, start, end, fromDate, toDate, resolution, cloudCover } = params

  if (!bbox) {
    errors.bbox = 'Draw or set an Area of Interest (BBOX).'
  } else {
    const [west, south, east, north] = bbox
    if (!(-180 <= west && west < east && east <= 180 && -90 <= south && south < north && north <= 90)) {
      errors.bbox = 'BBOX must follow valid WGS84 order: west < east, south < north.'
    }
  }

  if (!start) {
    errors.start = 'Place a Start point (A) inside the BBOX.'
  } else if (bbox) {
    const [west, south, east, north] = bbox
    const [lon, lat] = start
    if (!(west <= lon && lon <= east && south <= lat && lat <= north)) {
      errors.start = 'Start point (A) must lie inside the BBOX.'
    }
  }

  if (!end) {
    errors.end = 'Place an End point (B) inside the BBOX.'
  } else if (bbox) {
    const [west, south, east, north] = bbox
    const [lon, lat] = end
    if (!(west <= lon && lon <= east && south <= lat && lat <= north)) {
      errors.end = 'End point (B) must lie inside the BBOX.'
    }
  }

  if (start && end && !errors.start && !errors.end) {
    const distMeters = distance(point(start), point(end), { units: 'meters' })
    if (distMeters < MIN_ENDPOINT_DISTANCE_M) {
      errors.end = `Start (A) and End (B) must be at least ${MIN_ENDPOINT_DISTANCE_M} m apart.`
    }
  }

  if (!isValidCalendarDate(fromDate) || !isValidCalendarDate(toDate)) {
    errors.dates = 'Dates must be valid calendar dates in YYYY-MM-DD format.'
  } else if (fromDate > toDate) {
    errors.dates = 'Start date must not be after end date.'
  }

  if (!Number.isFinite(resolution) || resolution <= 0) {
    errors.resolution = 'Resolution must be greater than 0 m.'
  }

  if (!Number.isFinite(cloudCover) || cloudCover < 0 || cloudCover > 100) {
    errors.cloudCover = 'Cloud cover must be between 0% and 100%.'
  }

  if (bbox && !errors.bbox && !errors.resolution) {
    const estimate = estimateRasterFootprint(bbox, resolution, start, end)
    if (estimate?.exceedsHardLimit) {
      errors.resolution = `Raster (${estimate.widthPx}×${estimate.heightPx} px) exceeds Sentinel Hub 2500 px limit. Increase pixel size or shrink BBOX.`
    } else if (estimate?.exceedsSoftLimit) {
      warnings.push(
        `Large raster (${estimate.widthPx}×${estimate.heightPx} px) — CDSE fetch and optimization may take longer.`
      )
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    warnings,
  }
}