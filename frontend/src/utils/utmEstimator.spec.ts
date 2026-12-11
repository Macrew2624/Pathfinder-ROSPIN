import { describe, expect, it } from 'vitest'
import type { BBox, LngLat } from '@/types/geo'
import {
  bboxToImageBounds,
  computeAutoBbox,
  computeRecommendedResolution,
  estimateRasterFootprint,
} from './utmEstimator'

const FAGARAS_BBOX: BBox = [24.9, 45.8, 25.1, 46.0]
const START: LngLat = [24.94, 45.84]
const END: LngLat = [25.06, 45.96]

describe('estimateRasterFootprint', () => {
  it('returns null for missing bbox, invalid bbox order, or invalid resolution', () => {
    expect(estimateRasterFootprint(null, 10)).toBeNull()
    expect(estimateRasterFootprint(FAGARAS_BBOX, 0)).toBeNull()
    expect(estimateRasterFootprint(FAGARAS_BBOX, -10)).toBeNull()
    expect(estimateRasterFootprint(FAGARAS_BBOX, Number.NaN)).toBeNull()
    expect(estimateRasterFootprint(FAGARAS_BBOX, Number.POSITIVE_INFINITY)).toBeNull()
    expect(estimateRasterFootprint([25.1, 45.8, 24.9, 46.0], 10)).toBeNull()
    expect(estimateRasterFootprint([24.9, 46.0, 25.1, 45.8], 10)).toBeNull()
  })

  it('computes northern hemisphere UTM zone, EPSG, dimensions, area, and straight-line distance', () => {
    const result = estimateRasterFootprint(FAGARAS_BBOX, 10, START, END)

    expect(result).not.toBeNull()
    expect(result?.utmZone).toBe(35)
    expect(result?.epsg).toBe(32635)
    expect(result?.widthPx).toBeGreaterThan(1500)
    expect(result?.widthPx).toBeLessThan(1600)
    expect(result?.heightPx).toBeGreaterThan(2200)
    expect(result?.heightPx).toBeLessThan(2250)
    expect(result?.areaKm2).toBeGreaterThan(330)
    expect(result?.areaKm2).toBeLessThan(360)
    expect(result?.straightLineKm).toBeGreaterThan(15)
    expect(result?.straightLineKm).toBeLessThan(17)
    expect(result?.exceedsSoftLimit).toBe(true)
    expect(result?.exceedsHardLimit).toBe(false)
  })

  it('computes southern hemisphere EPSG code (327xx) and null distance when endpoints are omitted', () => {
    const sydneyBbox: BBox = [151.1, -33.9, 151.3, -33.8]
    const result = estimateRasterFootprint(sydneyBbox, 20)

    expect(result?.utmZone).toBe(56)
    expect(result?.epsg).toBe(32756)
    expect(result?.straightLineKm).toBeNull()
    expect(result?.exceedsSoftLimit).toBe(false)
    expect(result?.exceedsHardLimit).toBe(false)
  })

  it('flags hard limit when raster exceeds 2500 px on either axis', () => {
    const result = estimateRasterFootprint(FAGARAS_BBOX, 5)

    expect(result?.exceedsSoftLimit).toBe(true)
    expect(result?.exceedsHardLimit).toBe(true)
  })

  it('clamps UTM zone between 1 and 60 at antimeridian boundaries', () => {
    const westEdge = estimateRasterFootprint([-180, 10, -179.9, 10.1], 20)
    const eastEdge = estimateRasterFootprint([179.9, 10, 180, 10.1], 20)

    expect(westEdge?.utmZone).toBe(1)
    expect(westEdge?.epsg).toBe(32601)
    expect(eastEdge?.utmZone).toBe(60)
    expect(eastEdge?.epsg).toBe(32660)
  })
})

describe('computeAutoBbox', () => {
  it('encloses both points with default padding regardless of point order', () => {
    const forward = computeAutoBbox(START, END)
    const reversed = computeAutoBbox(END, START)

    expect(forward).toEqual(reversed)
    expect(forward).toEqual([24.9064, 45.8064, 25.0936, 45.9936])
  })

  it('applies minimum span padding for identical endpoints', () => {
    const bbox = computeAutoBbox([25, 46], [25, 46])

    expect(bbox[0]).toBeLessThan(25)
    expect(bbox[2]).toBeGreaterThan(25)
    expect(bbox[1]).toBeLessThan(46)
    expect(bbox[3]).toBeGreaterThan(46)
  })

  it('clamps coordinates to valid WGS84 limits', () => {
    const bbox = computeAutoBbox([-179.99, -89.99], [-179.95, -89.95])

    expect(bbox[0]).toBeGreaterThanOrEqual(-180)
    expect(bbox[1]).toBeGreaterThanOrEqual(-90)
  })
})

describe('bboxToImageBounds', () => {
  it('maps [west, south, east, north] to MapLibre clockwise corner order', () => {
    expect(bboxToImageBounds([24.9, 45.8, 25.1, 46.0])).toEqual([
      [24.9, 46.0],
      [25.1, 46.0],
      [25.1, 45.8],
      [24.9, 45.8],
    ])
  })
})

describe('computeRecommendedResolution', () => {
  it('selects clean stepped resolutions based on bounding box extent', () => {
    expect(computeRecommendedResolution([24.95, 45.85, 25.05, 45.95])).toBe(10)
    expect(computeRecommendedResolution([24.9, 45.8, 25.1, 46.0])).toBe(20)
    expect(computeRecommendedResolution([24.9, 45.7, 25.1, 46.1])).toBe(30)
    expect(computeRecommendedResolution([24.9, 45.5, 25.1, 46.2])).toBe(50)
    expect(computeRecommendedResolution([24.9, 44.0, 25.1, 46.0])).toBe(120)
  })
})