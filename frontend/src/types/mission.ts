import type { Feature, LineString } from 'geojson'
import type { BBox, LngLat, OverlayImageLayer } from './geo'

export type OptimizationAlgorithm = 'aco' | 'ga' | 'sa' | 'pso'

export interface OptimizationWeights {
  slope: number
  vegetation: number
  water: number
  length: number
}

export interface MissionRequestPayload {
  bbox: BBox
  start: LngLat
  end: LngLat
  from_date: string
  to_date: string
  resolution: number
  cloud_cover: number
  algorithm: OptimizationAlgorithm
  weights: OptimizationWeights
}

export type BackendJobStatus =
  | 'queued'
  | 'fetching_satellite'
  | 'computing_cost'
  | 'optimizing'
  | 'completed'
  | 'failed'

export type JobStatus = 'idle' | BackendJobStatus

export interface JobProgressResponse {
  job_id: string
  status: BackendJobStatus
  progress: number
  step_label: string
  error?: string | null
}

export interface ElevationSample {
  dist_m: number
  elevation_m: number
  slope_deg: number
  land_cover: string
  coord: LngLat
}

export interface RouteMetrics {
  length_km: number
  straight_line_km: number
  elevation_gain_m: number
  max_slope_deg: number
  avg_slope_deg: number
  cost_score: number
  forest_overlap_pct: number
}

export interface RouteCandidate {
  id: string
  name: string
  tag: string
  color: string
  geojson: Feature<LineString>
  metrics: RouteMetrics
  profile: ElevationSample[]
}

export interface ConvergencePoint {
  iteration: number
  best_cost: number
  avg_cost: number
}

export type OverlayImageLayerPayload = Omit<OverlayImageLayer, 'visible' | 'opacity'>

export interface MissionResultResponse {
  job_id: string
  endpoints_geojson: Feature<LineString>
  routes: RouteCandidate[]
  convergence: ConvergencePoint[]
  layers: OverlayImageLayerPayload[]
}

export interface PresetScenario {
  id: string
  name: string
  region: string
  description: string
  bbox: BBox
  start: LngLat
  end: LngLat
  resolution: number
  cloudCover: number
}