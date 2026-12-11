import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { MissionResultResponse, PresetScenario } from '@/types/mission'

const { mockPresets, createJobMock, getJobStatusMock, getJobResultsMock } = vi.hoisted(() => ({
  mockPresets: [
    {
      id: 'fagaras-default',
      name: 'Făgăraș Foothills',
      region: 'Brașov',
      description: 'Default corridor',
      bbox: [24.9, 45.8, 25.1, 46.0],
      start: [24.94, 45.84],
      end: [25.06, 45.96],
      resolution: 20,
      cloudCover: 30,
    },
    {
      id: 'cluj-hills',
      name: 'Cluj Hills',
      region: 'Cluj',
      description: 'Secondary corridor',
      bbox: [23.4, 46.7, 23.7, 46.9],
      start: [23.45, 46.74],
      end: [23.65, 46.86],
      resolution: 30,
      cloudCover: 20,
    },
  ] as PresetScenario[],
  createJobMock: vi.fn(),
  getJobStatusMock: vi.fn(),
  getJobResultsMock: vi.fn(),
}))

vi.mock('@/mocks/fagarasDemo', () => ({
  PRESET_SCENARIOS: mockPresets,
}))

vi.mock('@/services/api', () => ({
  missionApi: {
    createJob: createJobMock,
    getJobStatus: getJobStatusMock,
    getJobResults: getJobResultsMock,
  },
}))

import { useMapStore } from './useMapStore'
import { useMissionStore } from './useMissionStore'

function makeMissionResults(): MissionResultResponse {
  return {
    job_id: 'job-123',
    endpoints_geojson: {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: [
          [24.94, 45.84],
          [25.06, 45.96],
        ],
      },
    },
    routes: [
      {
        id: 'route-optimal',
        name: 'Optimal Route',
        tag: 'Optimal',
        color: '#06b6d4',
        geojson: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [
              [24.94, 45.84],
              [25.06, 45.96],
            ],
          },
        },
        metrics: {
          length_km: 14.2,
          straight_line_km: 16.2,
          elevation_gain_m: 310,
          max_slope_deg: 6.2,
          avg_slope_deg: 2.1,
          cost_score: 0.4,
          forest_overlap_pct: 12,
        },
        profile: [],
      },
      {
        id: 'route-alt',
        name: 'Alternative Route',
        tag: 'Low Slope',
        color: '#10b981',
        geojson: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [
              [24.94, 45.84],
              [25.06, 45.96],
            ],
          },
        },
        metrics: {
          length_km: 15.1,
          straight_line_km: 16.2,
          elevation_gain_m: 260,
          max_slope_deg: 4.5,
          avg_slope_deg: 1.8,
          cost_score: 0.48,
          forest_overlap_pct: 18,
        },
        profile: [],
      },
    ],
    convergence: [{ iteration: 1, best_cost: 0.8, avg_cost: 1.1 }],
    layers: [
      {
        key: 'sentinel2_rgb',
        label: 'Sentinel-2 RGB',
        sensor: 'S2',
        description: 'True color',
        url: 'https://example.com/rgb.png',
        bounds: [
          [24.9, 46.0],
          [25.1, 46.0],
          [25.1, 45.8],
          [24.9, 45.8],
        ],
        legendColors: ['#000', '#fff'],
        legendLabels: ['0', '1'],
      },
      {
        key: 'cost_surface',
        label: 'Cost Surface',
        sensor: 'Composite',
        description: 'Cost map',
        url: 'https://example.com/cost.png',
        bounds: [
          [24.9, 46.0],
          [25.1, 46.0],
          [25.1, 45.8],
          [24.9, 45.8],
        ],
        legendColors: ['#10b981', '#f43f5e'],
        legendLabels: ['Low', 'High'],
      },
    ],
  }
}

describe('useMissionStore', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-11T12:00:00.000Z'))
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('initializes from the default preset with a 90-day date window and valid payload', () => {
    const store = useMissionStore()

    expect(store.activePresetId).toBe('fagaras-default')
    expect(store.bbox).toEqual([24.9, 45.8, 25.1, 46.0])
    expect(store.fromDate).toBe('2026-09-12')
    expect(store.toDate).toBe('2026-12-11')
    expect(store.validation.isValid).toBe(true)
    expect(store.requestPayload).toMatchObject({
      algorithm: 'aco',
      resolution: 20,
      cloud_cover: 30,
      weights: { slope: 40, vegetation: 25, water: 20, length: 15 },
    })
  })

  it('updates parameters cleanly via applyPreset, date window, autoFrameBbox, autoFitResolution, and resetWeights', () => {
    const missionStore = useMissionStore()
    const mapStore = useMapStore()

    mapStore.isDrawerOpen = true
    missionStore.applyPreset('unknown-id')
    expect(missionStore.activePresetId).toBe('fagaras-default')

    missionStore.applyPreset('cluj-hills')
    expect(missionStore.activePresetId).toBe('cluj-hills')
    expect(missionStore.bbox).toEqual([23.4, 46.7, 23.7, 46.9])
    expect(missionStore.resolution).toBe(30)
    expect(mapStore.isDrawerOpen).toBe(false)
    expect(mapStore.flyToTarget?.bbox).toEqual([23.4, 46.7, 23.7, 46.9])

    missionStore.setDateWindowDays(30)
    expect(missionStore.fromDate).toBe('2026-11-11')
    expect(missionStore.toDate).toBe('2026-12-11')

    missionStore.autoFrameBbox()
    expect(missionStore.bbox).not.toEqual([23.4, 46.7, 23.7, 46.9])
    expect(mapStore.flyToTarget?.bbox).toEqual(missionStore.bbox)

    missionStore.bbox = [24.9, 45.8, 25.1, 46.0]
    missionStore.resolution = 250
    missionStore.autoFitResolution()
    expect(missionStore.resolution).toBe(20)

    missionStore.weights = { slope: 10, vegetation: 10, water: 10, length: 70 }
    missionStore.resetWeights()
    expect(missionStore.weights).toEqual({ slope: 40, vegetation: 25, water: 20, length: 15 })
  })

  it('does not start a mission when inputs are invalid', async () => {
    const store = useMissionStore()
    store.bbox = null

    await store.runMission()

    expect(createJobMock).not.toHaveBeenCalled()
    expect(store.jobStatus).toBe('idle')
  })

  it('runs a full mission lifecycle, polls until completion, updates map layers, and selects routes', async () => {
    const missionStore = useMissionStore()
    const mapStore = useMapStore()
    const missionResults = makeMissionResults()

    mapStore.interactionMode = 'draw_bbox'
    createJobMock.mockResolvedValueOnce({ job_id: 'job-123' })
    getJobStatusMock
      .mockResolvedValueOnce({
        job_id: 'job-123',
        status: 'fetching_satellite',
        progress: 35,
        step_label: 'Fetching Sentinel imagery...',
      })
      .mockResolvedValueOnce({
        job_id: 'job-123',
        status: 'completed',
        progress: 100,
        step_label: 'Done',
      })
    getJobResultsMock.mockResolvedValueOnce(missionResults)

    await missionStore.runMission()

    expect(mapStore.interactionMode).toBe('pan')
    expect(missionStore.jobId).toBe('job-123')
    expect(missionStore.jobStatus).toBe('fetching_satellite')
    expect(missionStore.isRunning).toBe(true)

    await vi.advanceTimersByTimeAsync(900)

    expect(getJobResultsMock).toHaveBeenCalledWith('job-123')
    expect(missionStore.jobStatus).toBe('completed')
    expect(missionStore.isRunning).toBe(false)
    expect(missionStore.selectedRouteId).toBe('route-optimal')
    expect(missionStore.activeRoute?.id).toBe('route-optimal')
    expect(mapStore.layers).toHaveLength(2)
    expect(mapStore.isDrawerOpen).toBe(true)

    missionStore.selectRoute('route-alt')
    expect(missionStore.activeRoute?.id).toBe('route-alt')

    missionStore.selectRoute('non-existent')
    expect(missionStore.activeRoute?.id).toBe('route-optimal')
  })

  it('handles backend failed status and createJob errors cleanly', async () => {
    const store = useMissionStore()

    createJobMock.mockRejectedValueOnce(new Error('Backend unreachable'))
    await store.runMission()

    expect(store.jobStatus).toBe('failed')
    expect(store.errorMessage).toBe('Backend unreachable')

    createJobMock.mockResolvedValueOnce({ job_id: 'job-fail' })
    getJobStatusMock.mockResolvedValueOnce({
      job_id: 'job-fail',
      status: 'failed',
      progress: 50,
      step_label: 'Failed',
      error: 'CDSE quota exceeded',
    })

    await store.runMission()

    expect(store.jobStatus).toBe('failed')
    expect(store.errorMessage).toBe('CDSE quota exceeded')
  })

  it('retries transient poll errors and fails after three consecutive polling errors', async () => {
    const store = useMissionStore()

    createJobMock.mockResolvedValueOnce({ job_id: 'job-retry' })
    getJobStatusMock
      .mockRejectedValueOnce(new Error('Network blip 1'))
      .mockRejectedValueOnce(new Error('Network blip 2'))
      .mockResolvedValueOnce({
        job_id: 'job-retry',
        status: 'optimizing',
        progress: 70,
        step_label: 'Running ACO...',
      })
      .mockRejectedValueOnce(new Error('Drop 1'))
      .mockRejectedValueOnce(new Error('Drop 2'))
      .mockRejectedValueOnce(new Error('Connection lost'))

    await store.runMission()
    expect(store.jobStatus).toBe('queued')

    await vi.advanceTimersByTimeAsync(1200)
    await vi.advanceTimersByTimeAsync(1200)
    expect(store.jobStatus).toBe('optimizing')

    await vi.advanceTimersByTimeAsync(900)
    await vi.advanceTimersByTimeAsync(1200)
    await vi.advanceTimersByTimeAsync(1200)

    expect(store.jobStatus).toBe('failed')
    expect(store.errorMessage).toBe('Connection lost')
  })

  it('cancels an in-flight mission and ignores stale async resolutions', async () => {
    const store = useMissionStore()
    let resolveCreateJob!: (value: { job_id: string }) => void

    createJobMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCreateJob = resolve
        })
    )

    const runPromise = store.runMission()
    expect(store.isRunning).toBe(true)

    store.cancelMission()
    expect(store.jobStatus).toBe('idle')
    expect(store.isRunning).toBe(false)

    resolveCreateJob({ job_id: 'stale-job' })
    await runPromise

    expect(store.jobId).toBeNull()
    expect(getJobStatusMock).not.toHaveBeenCalled()
  })
})