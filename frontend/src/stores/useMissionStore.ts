import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { BBox, LngLat } from '@/types/geo'
import type {
  JobStatus,
  MissionRequestPayload,
  MissionResultResponse,
  OptimizationAlgorithm,
  OptimizationWeights,
  RouteCandidate,
} from '@/types/mission'
import { PRESET_SCENARIOS } from '@/mocks/fagarasDemo'
import { missionApi } from '@/services/api'
import {
  computeAutoBbox,
  computeRecommendedResolution,
  estimateRasterFootprint,
} from '@/utils/utmEstimator'
import { validateMissionInputs } from '@/utils/validation'
import { useMapStore } from './useMapStore'

const POLL_INTERVAL_MS = 900
const POLL_RETRY_DELAY_MS = 1200
const MAX_CONSECUTIVE_POLL_ERRORS = 3

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function defaultDateRange(): { from: string; to: string } {
  const today = new Date()
  const past = new Date(today)
  past.setDate(today.getDate() - 90)
  return { from: toIsoDate(past), to: toIsoDate(today) }
}

export const useMissionStore = defineStore('mission', () => {
  const defaultPreset = PRESET_SCENARIOS[0]!
  const dates = defaultDateRange()

  const activePresetId = ref<string>(defaultPreset.id)
  const bbox = ref<BBox | null>([...defaultPreset.bbox])
  const start = ref<LngLat | null>([...defaultPreset.start])
  const end = ref<LngLat | null>([...defaultPreset.end])

  const fromDate = ref(dates.from)
  const toDate = ref(dates.to)
  const resolution = ref(defaultPreset.resolution)
  const cloudCover = ref(defaultPreset.cloudCover)
  const algorithm = ref<OptimizationAlgorithm>('aco')

  const weights = ref<OptimizationWeights>({
    slope: 40,
    vegetation: 25,
    water: 20,
    length: 15,
  })

  const jobId = ref<string | null>(null)
  const jobStatus = ref<JobStatus>('idle')
  const jobProgress = ref(0)
  const stepLabel = ref('')
  const errorMessage = ref<string | null>(null)
  const startedAt = ref<number | null>(null)

  const results = ref<MissionResultResponse | null>(null)
  const selectedRouteId = ref<string | null>(null)

  let pollTimer: number | null = null
  let runToken = 0

  const validation = computed(() =>
    validateMissionInputs({
      bbox: bbox.value,
      start: start.value,
      end: end.value,
      fromDate: fromDate.value,
      toDate: toDate.value,
      resolution: resolution.value,
      cloudCover: cloudCover.value,
    })
  )

  const isRunning = computed(() =>
    ['queued', 'fetching_satellite', 'computing_cost', 'optimizing'].includes(jobStatus.value)
  )

  const rasterEstimate = computed(() =>
    estimateRasterFootprint(bbox.value, resolution.value, start.value, end.value)
  )

  const activeRoute = computed<RouteCandidate | null>(() => {
    if (!results.value?.routes.length) return null
    return (
      results.value.routes.find((r) => r.id === selectedRouteId.value) ??
      results.value.routes[0] ??
      null
    )
  })

  const requestPayload = computed<MissionRequestPayload | null>(() => {
    if (!bbox.value || !start.value || !end.value) return null
    return {
      bbox: [...bbox.value],
      start: [...start.value],
      end: [...end.value],
      from_date: fromDate.value,
      to_date: toDate.value,
      resolution: resolution.value,
      cloud_cover: cloudCover.value,
      algorithm: algorithm.value,
      weights: { ...weights.value },
    }
  })

  function stopPolling() {
    if (pollTimer !== null) {
      window.clearTimeout(pollTimer)
      pollTimer = null
    }
  }

  function applyPreset(presetId: string) {
    const preset = PRESET_SCENARIOS.find((p) => p.id === presetId)
    if (!preset) return

    runToken += 1
    stopPolling()

    activePresetId.value = preset.id
    bbox.value = [...preset.bbox]
    start.value = [...preset.start]
    end.value = [...preset.end]
    resolution.value = preset.resolution
    cloudCover.value = preset.cloudCover
    results.value = null
    selectedRouteId.value = null
    jobId.value = null
    jobStatus.value = 'idle'
    jobProgress.value = 0
    stepLabel.value = ''
    errorMessage.value = null
    startedAt.value = null

    const mapStore = useMapStore()
    mapStore.clearLayers()
    mapStore.setHoveredSample(null)
    mapStore.isDrawerOpen = false
    mapStore.requestFlyTo({ bbox: preset.bbox })
  }

  function setDateWindowDays(days: number) {
    const today = new Date()
    const past = new Date(today)
    past.setDate(today.getDate() - days)
    fromDate.value = toIsoDate(past)
    toDate.value = toIsoDate(today)
  }

  function autoFrameBbox() {
    if (!start.value || !end.value) return
    const next = computeAutoBbox(start.value, end.value)
    bbox.value = next
    useMapStore().requestFlyTo({ bbox: next })
  }

  function autoFitResolution() {
    if (!bbox.value) return
    resolution.value = computeRecommendedResolution(bbox.value)
  }

  function resetWeights() {
    weights.value = { slope: 40, vegetation: 25, water: 20, length: 15 }
  }

  async function runMission() {
    if (!validation.value.isValid || !requestPayload.value) return

    runToken += 1
    const currentToken = runToken
    stopPolling()

    const mapStore = useMapStore()
    mapStore.interactionMode = 'pan'
    mapStore.clearLayers()
    mapStore.setHoveredSample(null)

    errorMessage.value = null
    results.value = null
    selectedRouteId.value = null
    jobId.value = null
    jobProgress.value = 4
    jobStatus.value = 'queued'
    stepLabel.value = 'Submitting mission to Pathfinder backend...'
    startedAt.value = Date.now()

    let consecutiveErrors = 0

    try {
      const { job_id } = await missionApi.createJob(requestPayload.value)
      if (currentToken !== runToken) return
      jobId.value = job_id

      const pollOnce = async () => {
        if (currentToken !== runToken || !jobId.value) return
        try {
          const status = await missionApi.getJobStatus(jobId.value)
          if (currentToken !== runToken) return

          consecutiveErrors = 0
          jobStatus.value = status.status
          jobProgress.value = status.progress
          stepLabel.value = status.step_label

          if (status.status === 'failed') {
            stopPolling()
            errorMessage.value = status.error || 'Optimization pipeline failed.'
            return
          }

          if (status.status === 'completed') {
            stopPolling()
            const data = await missionApi.getJobResults(jobId.value)
            if (currentToken !== runToken) return

            results.value = data
            selectedRouteId.value = data.routes[0]?.id ?? null
            mapStore.setResultLayers(data.layers)
            mapStore.isDrawerOpen = true
            if (bbox.value) {
              mapStore.requestFlyTo({ bbox: bbox.value })
            }
            return
          }

          pollTimer = window.setTimeout(pollOnce, POLL_INTERVAL_MS)
        } catch (err) {
          if (currentToken !== runToken) return
          consecutiveErrors += 1
          if (consecutiveErrors < MAX_CONSECUTIVE_POLL_ERRORS) {
            pollTimer = window.setTimeout(pollOnce, POLL_RETRY_DELAY_MS)
            return
          }
          stopPolling()
          jobStatus.value = 'failed'
          errorMessage.value = err instanceof Error ? err.message : 'Polling connection error.'
        }
      }

      await pollOnce()
    } catch (err) {
      if (currentToken !== runToken) return
      stopPolling()
      jobStatus.value = 'failed'
      errorMessage.value = err instanceof Error ? err.message : 'Failed to start job.'
    }
  }

  function cancelMission() {
    runToken += 1
    stopPolling()
    jobId.value = null
    jobStatus.value = 'idle'
    jobProgress.value = 0
    stepLabel.value = ''
    errorMessage.value = null
    startedAt.value = null
    useMapStore().setHoveredSample(null)
  }

  function selectRoute(routeId: string) {
    selectedRouteId.value = routeId
  }

  return {
    activePresetId,
    bbox,
    start,
    end,
    fromDate,
    toDate,
    resolution,
    cloudCover,
    algorithm,
    weights,
    jobId,
    jobStatus,
    jobProgress,
    stepLabel,
    errorMessage,
    startedAt,
    results,
    selectedRouteId,
    validation,
    isRunning,
    rasterEstimate,
    activeRoute,
    requestPayload,
    applyPreset,
    setDateWindowDays,
    autoFrameBbox,
    autoFitResolution,
    resetWeights,
    runMission,
    cancelMission,
    selectRoute,
  }
})