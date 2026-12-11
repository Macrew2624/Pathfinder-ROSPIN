import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MissionRequestPayload, MissionResultResponse } from '@/types/mission'

const { generateMockMissionResultMock } = vi.hoisted(() => ({
  generateMockMissionResultMock: vi.fn(),
}))

vi.mock('@/mocks/fagarasDemo', () => ({
  generateMockMissionResult: generateMockMissionResultMock,
}))

function makePayload(algorithm: MissionRequestPayload['algorithm'] = 'aco'): MissionRequestPayload {
  return {
    bbox: [24.9, 45.8, 25.1, 46.0],
    start: [24.94, 45.84],
    end: [25.06, 45.96],
    from_date: '2026-09-12',
    to_date: '2026-12-11',
    resolution: 20,
    cloud_cover: 30,
    algorithm,
    weights: {
      slope: 40,
      vegetation: 25,
      water: 20,
      length: 15,
    },
  }
}

function makeFakeResult(jobId: string): MissionResultResponse {
  return {
    job_id: jobId,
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
    routes: [],
    convergence: [],
    layers: [],
  }
}

describe('mockMissionApi', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-11T12:00:00.000Z'))
    vi.resetModules()
    generateMockMissionResultMock.mockReset()
    generateMockMissionResultMock.mockImplementation((jobId: string) => makeFakeResult(jobId))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('progresses a simulated job through all pipeline stages until completion', async () => {
    const { mockMissionApi } = await import('./mockApi')

    const createPromise = mockMissionApi.createJob(makePayload('pso'))
    await vi.advanceTimersByTimeAsync(250)
    const { job_id } = await createPromise

    expect(job_id).toMatch(/^mock-/)

    const queued = await mockMissionApi.getJobStatus(job_id)
    expect(queued.status).toBe('queued')
    expect(queued.progress).toBe(5)

    vi.advanceTimersByTime(1000)
    const fetching = await mockMissionApi.getJobStatus(job_id)
    expect(fetching.status).toBe('fetching_satellite')

    vi.advanceTimersByTime(1500)
    const computing = await mockMissionApi.getJobStatus(job_id)
    expect(computing.status).toBe('computing_cost')

    vi.advanceTimersByTime(1500)
    const optimizing = await mockMissionApi.getJobStatus(job_id)
    expect(optimizing.status).toBe('optimizing')
    expect(optimizing.step_label).toContain('PSO')

    vi.advanceTimersByTime(1500)
    const completed = await mockMissionApi.getJobStatus(job_id)
    expect(completed).toEqual({
      job_id,
      status: 'completed',
      progress: 100,
      step_label: 'Optimal corridors ready.',
    })
  })

  it('returns a failed status and rejects results for unknown job IDs', async () => {
    const { mockMissionApi } = await import('./mockApi')

    const status = await mockMissionApi.getJobStatus('missing-job')
    expect(status.status).toBe('failed')
    expect(status.error).toContain('does not exist')

    await expect(mockMissionApi.getJobResults('missing-job')).rejects.toThrow('Mock job not found')
  })

  it('caches generated mission results per job ID', async () => {
    const { mockMissionApi } = await import('./mockApi')

    const createPromise = mockMissionApi.createJob(makePayload())
    await vi.advanceTimersByTimeAsync(250)
    const { job_id } = await createPromise

    const first = await mockMissionApi.getJobResults(job_id)
    const second = await mockMissionApi.getJobResults(job_id)

    expect(first).toBe(second)
    expect(generateMockMissionResultMock).toHaveBeenCalledTimes(1)
  })

  it('prunes the oldest stored job when exceeding the maximum job cache size', async () => {
    const { mockMissionApi } = await import('./mockApi')
    const createdIds: string[] = []

    for (let i = 0; i < 6; i += 1) {
      const createPromise = mockMissionApi.createJob(makePayload())
      await vi.advanceTimersByTimeAsync(250)
      const { job_id } = await createPromise
      createdIds.push(job_id)
    }

    const evicted = await mockMissionApi.getJobStatus(createdIds[0]!)
    const newest = await mockMissionApi.getJobStatus(createdIds[5]!)

    expect(evicted.status).toBe('failed')
    expect(newest.status).toBe('queued')
  })
})