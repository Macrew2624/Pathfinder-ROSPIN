import type {
  JobProgressResponse,
  MissionRequestPayload,
  MissionResultResponse,
} from '@/types/mission'
import { generateMockMissionResult } from '@/mocks/fagarasDemo'

interface MockJobRecord {
  id: string
  payload: MissionRequestPayload
  createdAt: number
  result: MissionResultResponse | null
}

const MAX_STORED_JOBS = 5
const SIM_DURATION_MS = 5200

const jobs = new Map<string, MockJobRecord>()
let jobCounter = 0

function pruneOldJobs() {
  while (jobs.size >= MAX_STORED_JOBS) {
    const oldestKey = jobs.keys().next().value
    if (!oldestKey) break
    jobs.delete(oldestKey)
  }
}

export const mockMissionApi = {
  async createJob(payload: MissionRequestPayload): Promise<{ job_id: string }> {
    await new Promise((r) => setTimeout(r, 250))
    pruneOldJobs()

    jobCounter += 1
    const jobId = `mock-${Date.now().toString(36)}-${jobCounter}`
    jobs.set(jobId, {
      id: jobId,
      payload,
      createdAt: Date.now(),
      result: null,
    })
    return { job_id: jobId }
  },

  async getJobStatus(jobId: string): Promise<JobProgressResponse> {
    const record = jobs.get(jobId)
    if (!record) {
      return {
        job_id: jobId,
        status: 'failed',
        progress: 0,
        step_label: 'Job not found',
        error: 'The requested simulation job does not exist.',
      }
    }

    const elapsedMs = Date.now() - record.createdAt
    const pct = Math.min(100, Math.round((elapsedMs / SIM_DURATION_MS) * 100))

    if (pct < 10) {
      return {
        job_id: jobId,
        status: 'queued',
        progress: Math.max(5, pct),
        step_label: 'Job queued — initializing Copernicus data pipeline...',
      }
    }
    if (pct < 38) {
      return {
        job_id: jobId,
        status: 'fetching_satellite',
        progress: pct,
        step_label: 'Acquiring Sentinel-2 L2A, Sentinel-1 GRD & Copernicus DEM from CDSE...',
      }
    }
    if (pct < 64) {
      return {
        job_id: jobId,
        status: 'computing_cost',
        progress: pct,
        step_label: 'Computing NDVI, slope gradients & multi-criteria cost matrix...',
      }
    }
    if (pct < 100) {
      return {
        job_id: jobId,
        status: 'optimizing',
        progress: pct,
        step_label: `Running ${record.payload.algorithm.toUpperCase()} metaheuristic route optimization...`,
      }
    }

    return {
      job_id: jobId,
      status: 'completed',
      progress: 100,
      step_label: 'Optimal corridors ready.',
    }
  },

  async getJobResults(jobId: string): Promise<MissionResultResponse> {
    const record = jobs.get(jobId)
    if (!record) throw new Error('Mock job not found')
    if (!record.result) {
      record.result = generateMockMissionResult(jobId, record.payload)
    }
    return record.result
  },
}