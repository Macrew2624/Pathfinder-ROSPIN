import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MissionRequestPayload, RouteCandidate } from '@/types/mission'
import { downloadGeoJSON, downloadGPX, downloadReportJSON } from './exportFormats'

function makeRoute(overrides: Partial<RouteCandidate> = {}): RouteCandidate {
  return {
    id: 'aco-optimal',
    name: 'Optimal & Fast <Corridor> "A" \'1\'',
    tag: 'Optimal',
    color: '#06b6d4',
    geojson: {
      type: 'Feature',
      properties: { source: 'aco' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [24.94, 45.84],
          [25.06, 45.96],
        ],
      },
    },
    metrics: {
      length_km: 14.21,
      straight_line_km: 16.26,
      elevation_gain_m: 312,
      max_slope_deg: 6.4,
      avg_slope_deg: 2.3,
      cost_score: 0.42,
      forest_overlap_pct: 12.5,
    },
    profile: [
      {
        dist_m: 0,
        elevation_m: 512.34,
        slope_deg: 1.2,
        land_cover: 'Grassland',
        coord: [24.9412345, 45.8412345],
      },
      {
        dist_m: 14210,
        elevation_m: 745.67,
        slope_deg: 4.8,
        land_cover: 'Forest',
        coord: [25.06, 45.96],
      },
    ],
    ...overrides,
  }
}

function makeRequest(): MissionRequestPayload {
  return {
    bbox: [24.9, 45.8, 25.1, 46.0],
    start: [24.94, 45.84],
    end: [25.06, 45.96],
    from_date: '2026-09-12',
    to_date: '2026-12-11',
    resolution: 10,
    cloud_cover: 30,
    algorithm: 'aco',
    weights: {
      slope: 0.4,
      vegetation: 0.25,
      water: 0.2,
      length: 0.15,
    },
  }
}

describe('exportFormats', () => {
  let capturedBlob: Blob | null
  let capturedDownload: string
  let createObjectURLSpy: ReturnType<typeof vi.spyOn>
  let revokeObjectURLSpy: ReturnType<typeof vi.spyOn>
  let clickSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.useFakeTimers()
    capturedBlob = null
    capturedDownload = ''

    createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation((obj) => {
      capturedBlob = obj as Blob
      return 'blob:pathfinder-test'
    })
    revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      capturedDownload = this.download
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('exports a GeoJSON FeatureCollection with merged route metadata and cleans up the object URL', async () => {
    const route = makeRoute({ id: 'route/1: bad!' })
    downloadGeoJSON(route)

    expect(createObjectURLSpy).toHaveBeenCalledTimes(1)
    expect(clickSpy).toHaveBeenCalledTimes(1)
    expect(capturedDownload).toBe('pathfinder-route_1__bad_.geojson')
    expect(document.body.querySelector('a')).toBeNull()
    expect(capturedBlob?.type).toBe('application/geo+json')

    const parsed = JSON.parse(await capturedBlob!.text())
    expect(parsed.type).toBe('FeatureCollection')
    expect(parsed.features).toHaveLength(1)
    expect(parsed.features[0].properties).toMatchObject({
      source: 'aco',
      name: route.name,
      length_km: 14.21,
      cost_score: 0.42,
    })

    vi.advanceTimersByTime(1000)
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:pathfinder-test')
  })

  it('exports valid GPX XML with escaped route name and formatted trackpoints', async () => {
    const route = makeRoute({ id: '' })
    downloadGPX(route)

    expect(capturedDownload).toBe('pathfinder-route.gpx')
    expect(capturedBlob?.type).toBe('application/gpx+xml')

    const xml = await capturedBlob!.text()
    expect(xml).toContain('<name>Optimal &amp; Fast &lt;Corridor&gt; &quot;A&quot; &apos;1&apos;</name>')
    expect(xml).toContain('<trkpt lat="45.841234" lon="24.941235"><ele>512.3</ele></trkpt>')
    expect(xml).toContain('<trkpt lat="45.960000" lon="25.060000"><ele>745.7</ele></trkpt>')
  })

  it('exports a JSON mission report containing timestamp, parameters, and selected route summary', async () => {
    vi.setSystemTime(new Date('2026-12-11T12:00:00.000Z'))

    const request = makeRequest()
    const route = makeRoute()
    downloadReportJSON(request, route)

    expect(capturedDownload).toBe('pathfinder-report-aco-optimal.json')
    expect(capturedBlob?.type).toBe('application/json')

    const report = JSON.parse(await capturedBlob!.text())
    expect(report).toEqual({
      generated_at: '2026-12-11T12:00:00.000Z',
      parameters: request,
      selected_route: {
        id: route.id,
        name: route.name,
        metrics: route.metrics,
      },
    })
  })
})