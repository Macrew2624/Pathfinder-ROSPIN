import type {
  JobProgressResponse,
  MissionRequestPayload,
  MissionResultResponse,
} from '@/types/mission'
import { mockMissionApi } from './mockApi'

export const IS_MOCK_MODE = import.meta.env.VITE_USE_MOCK_API !== 'false'
const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

const DEFAULT_REQUEST_TIMEOUT_MS = 15_000
const HEALTH_TIMEOUT_MS = 3_000
const GEOCODE_TIMEOUT_MS = 6_000

export type BackendHealthStatus = 'mock' | 'online' | 'offline'

function resolveLayerUrl(url: string): string {
  if (!url || /^(https?:|data:|blob:)/i.test(url)) return url
  const normalizedPath = url.startsWith('/') ? url : `/${url}`
  return `${API_BASE}${normalizedPath}`
}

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
  createJob(payload: MissionRequestPayload): Promise<{ job_id: string }> {
    if (IS_MOCK_MODE) return mockMissionApi.createJob(payload)
    return requestJson<{ job_id: string }>('/api/jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  getJobStatus(jobId: string): Promise<JobProgressResponse> {
    if (IS_MOCK_MODE) return mockMissionApi.getJobStatus(jobId)
    return requestJson<JobProgressResponse>(`/api/jobs/${encodeURIComponent(jobId)}`)
  },

  async getJobResults(jobId: string): Promise<MissionResultResponse> {
    if (IS_MOCK_MODE) return mockMissionApi.getJobResults(jobId)
    const data = await requestJson<MissionResultResponse>(
      `/api/jobs/${encodeURIComponent(jobId)}/results`
    )
    return {
      ...data,
      routes: data.routes ?? [],
      convergence: data.convergence ?? [],
      layers: (data.layers ?? []).map((layer) => ({
        ...layer,
        url: resolveLayerUrl(layer.url),
      })),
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