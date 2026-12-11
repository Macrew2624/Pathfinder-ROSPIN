import type {
  ElevationSample,
  JobProgressResponse,
  MissionRequestPayload,
  MissionResultResponse,
} from '@/types/mission'
import { mockMissionApi } from './mockApi'

export const IS_MOCK_MODE = import.meta.env.VITE_USE_MOCK_API === 'true'
const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

const submittedPayloads = new Map<string, MissionRequestPayload>()

const DEFAULT_REQUEST_TIMEOUT_MS = 15_000
const HEALTH_TIMEOUT_MS = 3_000
const GEOCODE_TIMEOUT_MS = 6_000

export type BackendHealthStatus = 'mock' | 'online' | 'offline'

async function extractErrorDetail(response: Response): Promise<string> {
  const raw = await response.text().catch(() => '')
  if (!raw) return response.statusText || 'Unknown error'

  try {
    const parsed = JSON.parse(raw) as {
      detail?: string | Array<{ loc?: Array<string | number>; msg?: string }>
    }
    if (typeof parsed.detail === 'string') {
      return parsed.detail.slice(0, 300)
    }
    if (Array.isArray(parsed.detail)) {
      return parsed.detail
        .map((item) => {
          const loc = Array.isArray(item.loc) ? item.loc.join('.') : ''
          const msg = item.msg ?? 'Invalid value'
          return loc ? `${loc}: ${msg}` : msg
        })
        .join('; ')
        .slice(0, 300)
    }
  } catch {
    // Non-JSON response body; fall back to raw text
  }

  return raw.slice(0, 300)
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<T> {
  const { headers: initHeaders, signal: externalSignal, ...rest } = init
  const headers = new Headers(initHeaders)

  if (rest.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json')
  }

  const controller = new AbortController()
  const onExternalAbort = () => controller.abort()
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort()
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true })
    }
  }

  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers,
      signal: controller.signal,
    })

    if (!response.ok) {
      const detail = await extractErrorDetail(response)
      throw new Error(`API ${response.status}: ${detail}`)
    }

    return (await response.json()) as T
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s.`)
    }
    throw err
  } finally {
    window.clearTimeout(timeoutId)
    externalSignal?.removeEventListener('abort', onExternalAbort)
  }
}

export async function checkBackendHealth(): Promise<BackendHealthStatus> {
  if (IS_MOCK_MODE) return 'mock'
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS)
  try {
    const res = await fetch(`${API_BASE}/api/health`, {
      method: 'GET',
      signal: controller.signal,
    })
    return res.ok ? 'online' : 'offline'
  } catch {
    return 'offline'
  } finally {
    window.clearTimeout(timeoutId)
  }
}

export const missionApi = {
  async createJob(payload: MissionRequestPayload): Promise<{ job_id: string }> {
    if (IS_MOCK_MODE) return mockMissionApi.createJob(payload)
    // The current backend implements A* with terrain slope costs. Keep the
    // frontend's richer demo controls out of the backend contract.
    const response = await requestJson<{ job_id: string }>('/api/jobs', {
      method: 'POST',
      body: JSON.stringify({
        bbox: payload.bbox,
        start: payload.start,
        end: payload.end,
        from_date: payload.from_date,
        to_date: payload.to_date,
        resolution: payload.resolution,
        cloud_cover: payload.cloud_cover,
        strategy: 'astar',
        max_slope_degrees: 10,
        slope_cost_weight: Math.max(0, payload.weights.slope / 10),
        impassable_scl_classes: [6],
      }),
    })
    submittedPayloads.set(response.job_id, payload)
    return response
  },

  async getJobStatus(jobId: string): Promise<JobProgressResponse> {
    if (IS_MOCK_MODE) return mockMissionApi.getJobStatus(jobId)
    const job = await requestJson<{
      job_id: string
      status: 'queued' | 'running' | 'completed' | 'failed'
      message: string
      error?: string | null
    }>(`/api/jobs/${encodeURIComponent(jobId)}`)
    const isAcquiring = /acquir/i.test(job.message)
    const status: JobProgressResponse['status'] =
      job.status === 'running'
        ? isAcquiring
          ? 'fetching_satellite'
          : 'optimizing'
        : job.status
    return {
      job_id: job.job_id,
      status,
      progress: job.status === 'completed' ? 100 : job.status === 'queued' ? 5 : isAcquiring ? 25 : 70,
      step_label: job.message,
      error: job.error,
    }
  },

  async getJobResults(jobId: string): Promise<MissionResultResponse> {
    if (IS_MOCK_MODE) return mockMissionApi.getJobResults(jobId)
    const data = await requestJson<{
      type: 'Feature'
      properties: {
        strategy?: string
        length_m?: number
        weighted_cost?: number
        elevation_gain_m?: number
        max_slope_deg?: number
        avg_slope_deg?: number
        profile?: ElevationSample[]
      }
      geometry: { type: 'LineString'; coordinates: [number, number][] }
    }>(`/api/jobs/${encodeURIComponent(jobId)}/result`)
    const payload = submittedPayloads.get(jobId)
    if (!payload) throw new Error('Mission inputs are no longer available. Submit the route again.')
    submittedPayloads.delete(jobId)
    const feature = data as MissionResultResponse['routes'][number]['geojson']
    const lengthKm = Number(data.properties.length_m ?? 0) / 1000
    const profile = Array.isArray(data.properties.profile) ? data.properties.profile : []
    const [lon1, lat1] = payload.start
    const [lon2, lat2] = payload.end
    const toRadians = (degrees: number) => degrees * Math.PI / 180
    const deltaLat = toRadians(lat2 - lat1)
    const deltaLon = toRadians(lon2 - lon1)
    const haversine =
      Math.sin(deltaLat / 2) ** 2 +
      Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(deltaLon / 2) ** 2
    const straightLineKm =
      6371.0088 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
    return {
      job_id: jobId,
      endpoints_geojson: {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [payload.start, payload.end] },
      },
      routes: [
        {
          id: jobId,
          name: 'A* terrain route',
          tag: String(data.properties.strategy ?? 'astar').toUpperCase(),
          color: '#06B6D4',
          geojson: feature,
          metrics: {
            length_km: lengthKm,
            straight_line_km: straightLineKm,
            elevation_gain_m: Number(data.properties.elevation_gain_m ?? 0),
            max_slope_deg: Number(data.properties.max_slope_deg ?? 0),
            avg_slope_deg: Number(data.properties.avg_slope_deg ?? 0),
            cost_score: Number(data.properties.weighted_cost ?? 0),
            forest_overlap_pct: 0,
          },
          profile,
        },
      ],
      convergence: [],
      layers: [],
    }
  },
}

export interface GeocodingResult {
  display_name: string
  lon: number
  lat: number
}

export async function searchLocation(query: string): Promise<GeocodingResult[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) return []

  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('q', trimmed)
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '5')

  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), GEOCODE_TIMEOUT_MS)

  try {
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!res.ok) return []

    const raw = (await res.json()) as Array<{
      display_name: string
      lon: string
      lat: string
    }>
    return raw
      .map((item) => ({
        display_name: item.display_name,
        lon: Number(item.lon),
        lat: Number(item.lat),
      }))
      .filter((item) => Number.isFinite(item.lon) && Number.isFinite(item.lat))
  } catch {
    return []
  } finally {
    window.clearTimeout(timeoutId)
  }
}
