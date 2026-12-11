import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MissionRequestPayload } from '@/types/mission'

const { mockCreateJob, mockGetJobStatus, mockGetJobResults } = vi.hoisted(() => ({
  mockCreateJob: vi.fn(),
  mockGetJobStatus: vi.fn(),
  mockGetJobResults: vi.fn(),
}))

vi.mock('./mockApi', () => ({
  mockMissionApi: {
    createJob: mockCreateJob,
    getJobStatus: mockGetJobStatus,
    getJobResults: mockGetJobResults,
  },
}))

function makePayload(): MissionRequestPayload {
  return {
    bbox: [24.9, 45.8, 25.1, 46.0],
    start: [24.94, 45.84],
    end: [25.06, 45.96],
    from_date: '2026-09-12',
    to_date: '2026-12-11',
    resolution: 20,
    cloud_cover: 30,
    algorithm: 'aco',
    weights: {
      slope: 40,
      vegetation: 25,
      water: 20,
      length: 15,
    },
  }
}

describe('api service', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.resetModules()
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    mockCreateJob.mockReset()
    mockGetJobStatus.mockReset()
    mockGetJobResults.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('delegates to mockMissionApi and reports mock health when mock mode is enabled', async () => {
    vi.stubEnv('VITE_USE_MOCK_API', 'true')
    const api = await import('./api')

    mockCreateJob.mockResolvedValueOnce({ job_id: 'mock-1' })
    mockGetJobStatus.mockResolvedValueOnce({
      job_id: 'mock-1',
      status: 'queued',
      progress: 10,
      step_label: 'Queued',
    })
    mockGetJobResults.mockResolvedValueOnce({
      job_id: 'mock-1',
      endpoints_geojson: {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [] },
      },
      routes: [],
      convergence: [],
      layers: [],
    })

    expect(api.IS_MOCK_MODE).toBe(true)
    expect(await api.checkBackendHealth()).toBe('mock')
    expect(await api.missionApi.createJob(makePayload())).toEqual({ job_id: 'mock-1' })
    expect(await api.missionApi.getJobStatus('mock-1')).toMatchObject({ status: 'queued' })
    expect(await api.missionApi.getJobResults('mock-1')).toMatchObject({ job_id: 'mock-1' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('checks real backend health for online, non-ok, and network-error responses', async () => {
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.pathfinder.test/')
    const api = await import('./api')

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }))
    expect(await api.checkBackendHealth()).toBe('online')
    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://api.pathfinder.test/api/health',
      expect.objectContaining({ method: 'GET' })
    )

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }))
    expect(await api.checkBackendHealth()).toBe('offline')

    fetchMock.mockRejectedValueOnce(new Error('ECONNREFUSED'))
    expect(await api.checkBackendHealth()).toBe('offline')
  })

  it('sends POST /api/jobs, encodes job IDs, and resolves relative layer URLs in real mode', async () => {
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.pathfinder.test/')
    const api = await import('./api')
    const payload = makePayload()

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ job_id: 'job/42' }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            job_id: 'job/42',
            status: 'completed',
            progress: 100,
            step_label: 'Done',
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            job_id: 'job/42',
            endpoints_geojson: {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: [] },
            },
            layers: [
              {
                key: 'cost_surface',
                label: 'Cost',
                sensor: 'Composite',
                description: 'Cost map',
                url: '/static/cost.png',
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
                key: 'sentinel2_rgb',
                label: 'RGB',
                sensor: 'S2',
                description: 'RGB',
                url: 'static/rgb.png',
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
                key: 'dem_elevation',
                label: 'DEM',
                sensor: 'DEM',
                description: 'Elevation',
                url: 'https://cdn.example.com/dem.png',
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
                key: 'dem_slope',
                label: 'Slope',
                sensor: 'DEM',
                description: 'Slope',
                url: 'data:image/png;base64,AAA',
                bounds: [
                  [24.9, 46.0],
                  [25.1, 46.0],
                  [25.1, 45.8],
                  [24.9, 45.8],
                ],
                legendColors: ['#000', '#fff'],
                legendLabels: ['0', '1'],
              },
            ],
          }),
          { status: 200 }
        )
      )

    const created = await api.missionApi.createJob(payload)
    expect(created).toEqual({ job_id: 'job/42' })

    const [createUrl, createInit] = fetchMock.mock.calls[0]!
    expect(createUrl).toBe('https://api.pathfinder.test/api/jobs')
    expect(createInit.method).toBe('POST')
    expect((createInit.headers as Headers).get('Content-Type')).toBe('application/json')
    expect((createInit.headers as Headers).get('Accept')).toBe('application/json')

    await api.missionApi.getJobStatus('job/42')
    expect(fetchMock.mock.calls[1]![0]).toBe('https://api.pathfinder.test/api/jobs/job%2F42')

    const results = await api.missionApi.getJobResults('job/42')
    expect(fetchMock.mock.calls[2]![0]).toBe(
      'https://api.pathfinder.test/api/jobs/job%2F42/results'
    )
    expect(results.routes).toEqual([])
    expect(results.convergence).toEqual([])
    expect(results.layers.map((l) => l.url)).toEqual([
      'https://api.pathfinder.test/static/cost.png',
      'https://api.pathfinder.test/static/rgb.png',
      'https://cdn.example.com/dem.png',
      'data:image/png;base64,AAA',
    ])
  })

  it('extracts string, FastAPI validation array, plain text, and statusText error details', async () => {
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const api = await import('./api')

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: 'Invalid BBOX' }), { status: 400 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            detail: [
              { loc: ['body', 'resolution'], msg: 'must be > 0' },
              { msg: 'missing field' },
            ],
          }),
          { status: 422 }
        )
      )
      .mockResolvedValueOnce(new Response('Upstream gateway error', { status: 502 }))
      .mockResolvedValueOnce(new Response('', { status: 500, statusText: 'Internal Server Error' }))

    await expect(api.missionApi.getJobStatus('j1')).rejects.toThrow('API 400: Invalid BBOX')
    await expect(api.missionApi.getJobStatus('j2')).rejects.toThrow(
      'API 422: body.resolution: must be > 0; missing field'
    )
    await expect(api.missionApi.getJobStatus('j3')).rejects.toThrow(
      'API 502: Upstream gateway error'
    )
    await expect(api.missionApi.getJobStatus('j4')).rejects.toThrow(
      'API 500: Internal Server Error'
    )
  })

  it('aborts and throws a timeout error when a backend request exceeds the timeout', async () => {
    vi.useFakeTimers()
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const api = await import('./api')

    fetchMock.mockImplementationOnce(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'))
          })
        })
    )

    const request = api.missionApi.getJobStatus('slow-job')
    const assertion = expect(request).rejects.toThrow('Request timed out after 15s.')
    await vi.advanceTimersByTimeAsync(15_000)
    await assertion
  })

  it('searches locations via Nominatim, filters invalid coordinates, and handles errors safely', async () => {
    const api = await import('./api')

    expect(await api.searchLocation(' a ')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          { display_name: 'Făgăraș, Brașov', lon: '24.9736', lat: '45.8446' },
          { display_name: 'Corrupt Entry', lon: 'not-a-number', lat: '45.8' },
        ]),
        { status: 200 }
      )
    )

    const results = await api.searchLocation('  Făgăraș ')
    expect(results).toEqual([{ display_name: 'Făgăraș, Brașov', lon: 24.9736, lat: 45.8446 }])
    expect(fetchMock.mock.calls[0]![0]).toContain('q=F%C4%83g%C4%83ra%C8%99')

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 429 }))
    expect(await api.searchLocation('Brașov')).toEqual([])

    fetchMock.mockRejectedValueOnce(new Error('Offline'))
    expect(await api.searchLocation('Cluj')).toEqual([])
  })
})