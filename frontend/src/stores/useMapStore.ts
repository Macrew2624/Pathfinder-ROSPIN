import { defineStore } from 'pinia'
import { ref } from 'vue'
import type {
  BBox,
  LngLat,
  OverlayImageLayer,
  RasterLayerKey,
} from '@/types/geo'
import type { ElevationSample, OverlayImageLayerPayload } from '@/types/mission'

export type MapInteractionMode = 'pan' | 'draw_bbox' | 'pick_start' | 'pick_end'
export type BasemapStyle = 'dark' | 'satellite'

export interface MapViewport {
  center: LngLat
  zoom: number
  bearing: number
  pitch: number
}

export const useMapStore = defineStore('map', () => {
  const interactionMode = ref<MapInteractionMode>('pan')
  const is3D = ref(false)
  const basemap = ref<BasemapStyle>('dark')
  const cursorCoord = ref<LngLat | null>(null)

  const viewport = ref<MapViewport>({
    center: [25.0, 45.9],
    zoom: 10.6,
    bearing: 0,
    pitch: 0,
  })

  const layers = ref<OverlayImageLayer[]>([])

  const swipeEnabled = ref(false)
  const swipeLeftLayer = ref<RasterLayerKey>('sentinel2_rgb')
  const swipeRightLayer = ref<RasterLayerKey>('cost_surface')
  const swipePosition = ref(50)

  const hoveredProfileSample = ref<ElevationSample | null>(null)
  const isDrawerOpen = ref(false)
  const isMissionPanelOpen = ref(true)
  const isLayerDockExpanded = ref(true)

  /** Used by TopCommandBar / Presets to ask MapCanvas to fly to a target */
  const flyToTarget = ref<{ center?: LngLat; zoom?: number; bbox?: BBox; nonce: number } | null>(null)
  let flyToNonce = 0

  function setInteractionMode(mode: MapInteractionMode) {
    interactionMode.value = interactionMode.value === mode ? 'pan' : mode
  }

  function toggle3D() {
    is3D.value = !is3D.value
  }

  function setBasemap(style: BasemapStyle) {
    basemap.value = style
  }

  function setResultLayers(rawLayers: OverlayImageLayerPayload[]) {
    const keys = rawLayers.map((l) => l.key)
    const hasCostSurface = keys.includes('cost_surface')

    layers.value = rawLayers.map((layer, index) => ({
      ...layer,
      visible: hasCostSurface ? layer.key === 'cost_surface' : index === 0,
      opacity: layer.key === 'cost_surface' ? 0.58 : 0.72,
    }))

    if (keys.length >= 2) {
      if (!keys.includes(swipeLeftLayer.value)) {
        swipeLeftLayer.value = keys[0]!
      }
      if (
        !keys.includes(swipeRightLayer.value) ||
        swipeRightLayer.value === swipeLeftLayer.value
      ) {
        swipeRightLayer.value = keys.find((k) => k !== swipeLeftLayer.value) ?? keys[1]!
      }
    } else {
      swipeEnabled.value = false
    }
  }

  function clearLayers() {
    layers.value = []
    swipeEnabled.value = false
  }

  function setLayerVisibility(key: RasterLayerKey, visible: boolean) {
    const target = layers.value.find((l) => l.key === key)
    if (target) target.visible = visible
  }

  function setLayerOpacity(key: RasterLayerKey, opacity: number) {
    const target = layers.value.find((l) => l.key === key)
    if (target) target.opacity = Math.max(0, Math.min(1, opacity))
  }

  function toggleSwipe() {
    if (layers.value.length < 2) return
    swipeEnabled.value = !swipeEnabled.value
  }

  function setHoveredSample(sample: ElevationSample | null) {
    hoveredProfileSample.value = sample
  }

  function requestFlyTo(opts: { center?: LngLat; zoom?: number; bbox?: BBox }) {
    flyToNonce += 1
    flyToTarget.value = { ...opts, nonce: flyToNonce }
  }

  return {
    interactionMode,
    is3D,
    basemap,
    cursorCoord,
    viewport,
    layers,
    swipeEnabled,
    swipeLeftLayer,
    swipeRightLayer,
    swipePosition,
    hoveredProfileSample,
    isDrawerOpen,
    isMissionPanelOpen,
    isLayerDockExpanded,
    flyToTarget,
    setInteractionMode,
    toggle3D,
    setBasemap,
    setResultLayers,
    clearLayers,
    setLayerVisibility,
    setLayerOpacity,
    toggleSwipe,
    setHoveredSample,
    requestFlyTo,
  }
})