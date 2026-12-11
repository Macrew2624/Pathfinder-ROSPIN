import { describe, expect, it } from 'vitest'
import type { BBox, LngLat } from '@/types/geo'
import { validateMissionInputs } from './validation'

function makeValidParams() {
  return {
    bbox: [24.9, 45.8, 25.1, 46.0] as BBox,
    start: [24.94, 45.84] as LngLat,
    end: [25.06, 45.96] as LngLat,
    fromDate: '2026-09-12',
    toDate: '2026-12-11',
    resolution: 20,
    cloudCover: 30,
  }
}

describe('validateMissionInputs', () => {
  it('accepts valid parameters with no errors or warnings', () => {
    const result = validateMissionInputs(makeValidParams())

    expect(result.isValid).toBe(true)
    expect(result.errors).toEqual({})
    expect(result.warnings).toEqual([])
  })

  it('rejects missing or malformed BBOX values', () => {
    expect(validateMissionInputs({ ...makeValidParams(), bbox: null }).errors.bbox).toBeDefined()
    expect(
      validateMissionInputs({ ...makeValidParams(), bbox: [25.1, 45.8, 24.9, 46.0] }).errors.bbox
    ).toBeDefined()
    expect(
      validateMissionInputs({ ...makeValidParams(), bbox: [-181, 45.8, 25.1, 46.0] }).errors.bbox
    ).toBeDefined()
    expect(
      validateMissionInputs({ ...makeValidParams(), bbox: [24.9, 45.8, 25.1, 91] }).errors.bbox
    ).toBeDefined()
  })

  it('rejects missing endpoints or endpoints placed outside the BBOX', () => {
    const missingStart = validateMissionInputs({ ...makeValidParams(), start: null })
    const missingEnd = validateMissionInputs({ ...makeValidParams(), end: null })
    const startOutside = validateMissionInputs({ ...makeValidParams(), start: [24.8, 45.84] })
    const endOutside = validateMissionInputs({ ...makeValidParams(), end: [25.06, 46.05] })

    expect(missingStart.isValid).toBe(false)
    expect(missingStart.errors.start).toBeDefined()
    expect(missingEnd.errors.end).toBeDefined()
    expect(startOutside.errors.start).toBeDefined()
    expect(endOutside.errors.end).toBeDefined()
  })

  it('accepts endpoints lying directly on the BBOX boundary', () => {
    const result = validateMissionInputs({
      ...makeValidParams(),
      start: [24.9, 45.8],
      end: [25.1, 46.0],
    })

    expect(result.isValid).toBe(true)
  })

  it('rejects endpoints closer than 50 meters apart', () => {
    const tooClose = validateMissionInputs({
      ...makeValidParams(),
      start: [25.0, 45.9],
      end: [25.0, 45.9001],
    })
    const farEnough = validateMissionInputs({
      ...makeValidParams(),
      start: [25.0, 45.9],
      end: [25.0, 45.901],
    })

    expect(tooClose.isValid).toBe(false)
    expect(tooClose.errors.end).toContain('50 m')
    expect(farEnough.isValid).toBe(true)
  })

  it('validates calendar dates and date range order', () => {
    expect(
      validateMissionInputs({ ...makeValidParams(), fromDate: '2026-02-30' }).errors.dates
    ).toBeDefined()
    expect(
      validateMissionInputs({ ...makeValidParams(), toDate: '2025-02-29' }).errors.dates
    ).toBeDefined()
    expect(
      validateMissionInputs({ ...makeValidParams(), fromDate: '12/11/2026' }).errors.dates
    ).toBeDefined()
    expect(
      validateMissionInputs({
        ...makeValidParams(),
        fromDate: '2026-12-12',
        toDate: '2026-12-11',
      }).errors.dates
    ).toBeDefined()

    const sameDayLeapYear = validateMissionInputs({
      ...makeValidParams(),
      fromDate: '2024-02-29',
      toDate: '2024-02-29',
    })
    expect(sameDayLeapYear.isValid).toBe(true)
  })

  it('validates resolution and cloudCover bounds', () => {
    expect(
      validateMissionInputs({ ...makeValidParams(), resolution: 0 }).errors.resolution
    ).toBeDefined()
    expect(
      validateMissionInputs({ ...makeValidParams(), resolution: Number.NaN }).errors.resolution
    ).toBeDefined()
    expect(
      validateMissionInputs({ ...makeValidParams(), cloudCover: -1 }).errors.cloudCover
    ).toBeDefined()
    expect(
      validateMissionInputs({ ...makeValidParams(), cloudCover: 101 }).errors.cloudCover
    ).toBeDefined()
    expect(validateMissionInputs({ ...makeValidParams(), cloudCover: 0 }).isValid).toBe(true)
    expect(validateMissionInputs({ ...makeValidParams(), cloudCover: 100 }).isValid).toBe(true)
  })

  it('emits a soft-limit warning between 2001 and 2500 px and a hard error above 2500 px', () => {
    const soft = validateMissionInputs({ ...makeValidParams(), resolution: 10 })
    const hard = validateMissionInputs({ ...makeValidParams(), resolution: 5 })

    expect(soft.isValid).toBe(true)
    expect(soft.warnings).toHaveLength(1)
    expect(soft.warnings[0]).toContain('Large raster')

    expect(hard.isValid).toBe(false)
    expect(hard.errors.resolution).toContain('2500 px')
  })
})