<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as maplibregl from 'maplibre-gl'
import { ChevronsLeftRight, X } from 'lucide-vue-next'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import type { ImageBounds, RasterLayerKey } from '@/types/geo'

const mapStore = useMapStore()
const missionStore = useMissionStore()

const leftContainer = ref<HTMLDivElement | null>(null)
const isDragging = ref(false)
let leftMap: maplibregl.Map | null = null
let isReady = false
let lastImageSignature = ''

function toPlainBounds(bounds: ImageBounds): ImageBounds {
  return [
    [bounds[0][0], bounds[0][1]],
    [bounds[1][0], bounds[1][1]],
    [bounds[2][0], bounds[2][1]],
    [bounds[3][0], bounds[3][1]],
  ]
}

function applyLeftBasemapVisibility() {
  if (!leftMap || !isReady) return
  const isSat = mapStore.basemap === 'satellite'
  if (leftMap.getLayer('swipe-dark-layer')) {
    leftMap.setLayoutProperty('swipe-dark-layer', 'visibility', isSat ? 'none' : 'visible')
  }
  if (leftMap.getLayer('swipe-dark-labels')) {
    leftMap.setLayoutProperty('swipe-dark-labels', 'visibility', isSat ? 'none' : 'visible')
  }
  if (leftMap.getLayer('swipe-sat-layer')) {
    leftMap.setLayoutProperty('swipe-sat-layer', 'visibility', isSat ? 'visible' : 'none')
  }
}

function syncLeftLayer() {
  if (!leftMap || !isReady) return
  const target = mapStore.layers.find((l) => l.key === mapStore.swipeLeftLayer)
  if (!target || !target.url) {
    if (leftMap.getLayer('swipe-left-layer')) {
      leftMap.setPaintProperty('swipe-left-layer', 'raster-opacity', 0)
    }
    return
  }

  const plainBounds = toPlainBounds(target.bounds)
  const signature = `${target.url}|${plainBounds.flat().join(',')}`
  const src = leftMap.getSource('swipe-left-src') as maplibregl.ImageSource | undefined

  if (!src) {
    leftMap.addSource('swipe-left-src', {
      type: 'image',
      url: target.url,
      coordinates: plainBounds,
    })
    leftMap.addLayer(
      {
        id: 'swipe-left-layer',
        type: 'raster',
        source: 'swipe-left-src',
        paint: { 'raster-opacity': target.opacity },
      },
      'swipe-route-line'
    )
    lastImageSignature = signature
  } else {
    if (lastImageSignature !== signature) {
      src.updateImage({ url: target.url, coordinates: plainBounds })
      lastImageSignature = signature
    }
    if (leftMap.getLayer('swipe-left-layer')) {
      leftMap.setPaintProperty('swipe-left-layer', 'raster-opacity', target.opacity)
    }
  }
}

function syncLeftRoute() {
  if (!leftMap || !isReady) return
  const src = leftMap.getSource('swipe-route-src') as maplibregl.GeoJSONSource | undefined
  if (!src) return
  const active = missionStore.activeRoute
  if (!active) {
    src.setData({ type: 'FeatureCollection', features: [] })
    return
  }
  src.setData(
    JSON.parse(
      JSON.stringify({
        type: 'FeatureCollection',
        features: [{ ...active.geojson, properties: { color: active.color } }],
      })
    )
  )
}

function syncCamera() {
  if (!leftMap) return
  const vp = mapStore.viewport
  leftMap.jumpTo({
    center: vp.center,
    zoom: vp.zoom,
    bearing: vp.bearing,
    pitch: vp.pitch,
  })
}

function onPointerMove(e: PointerEvent) {
  if (!isDragging.value) return
  const pct = (e.clientX / window.innerWidth) * 100
  mapStore.swipePosition = Math.max(5, Math.min(95, Number(pct.toFixed(1))))
}

function stopDragging() {
  isDragging.value = false
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && mapStore.swipeEnabled) {
    mapStore.toggleSwipe()
  }
}

onMounted(() => {
  if (!leftContainer.value) return
  const vp = mapStore.viewport

  leftMap = new maplibregl.Map({
    container: leftContainer.value,
    center: vp.center,
    zoom: vp.zoom,
    bearing: vp.bearing,
    pitch: vp.pitch,
    interactive: false,
    attributionControl: false,
    style: {
      version: 8,
      sources: {
        'swipe-dark': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
        },
        'swipe-dark-ref': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
        },
        'swipe-sat': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
        },
        'swipe-dem': {
          type: 'raster-dem',
          tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
          encoding: 'terrarium',
          tileSize: 256,
          maxzoom: 15,
        },
      },
      layers: [
        {
          id: 'swipe-dark-layer',
          type: 'raster',
          source: 'swipe-dark',
        },
        {
          id: 'swipe-dark-labels',
          type: 'raster',
          source: 'swipe-dark-ref',
        },
        {
          id: 'swipe-sat-layer',
          type: 'raster',
          source: 'swipe-sat',
          layout: { visibility: 'none' },
        },
      ],
    },
  })

  leftMap.on('load', () => {
    if (!leftMap) return
    isReady = true
    applyLeftBasemapVisibility()
    if (mapStore.is3D) {
      leftMap.setTerrain({ source: 'swipe-dem', exaggeration: 1.35 })
    }
    leftMap.addSource('swipe-route-src', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    })
    leftMap.addLayer({
      id: 'swipe-route-line',
      type: 'line',
      source: 'swipe-route-src',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 4,
      },
    })
    syncLeftLayer()
    syncLeftRoute()
  })

  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', stopDragging)
  window.addEventListener('pointercancel', stopDragging)
  window.addEventListener('keydown', onKeydown)
})

watch(() => mapStore.viewport, syncCamera)
watch(() => mapStore.basemap, applyLeftBasemapVisibility)
watch(() => mapStore.swipeLeftLayer, syncLeftLayer)
watch(() => mapStore.layers, syncLeftLayer, { deep: true })
watch(() => [missionStore.results, missionStore.activeRoute?.id], syncLeftRoute)
watch(
  () => mapStore.is3D,
  (val) => {
    if (!leftMap || !isReady) return
    leftMap.setTerrain(val ? { source: 'swipe-dem', exaggeration: 1.35 } : null)
  }
)

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', stopDragging)
  window.removeEventListener('pointercancel', stopDragging)
  window.removeEventListener('keydown', onKeydown)
  leftMap?.remove()
})
</script>

<template>
  <div class="fixed inset-0 z-[5] pointer-events-none select-none">
    <!-- Clipped Left Map Canvas -->
    <div
      ref="leftContainer"
      class="absolute inset-0 w-full h-full"
      :style="{
        clipPath: `polygon(0 0, ${mapStore.swipePosition}% 0, ${mapStore.swipePosition}% 100%, 0 100%)`,
      }"
    />

    <!-- Top Floating Layer Selectors for Left vs Right -->
    <div
      class="fixed top-[88px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded-2xl glass-panel border-cyan-500/40 pointer-events-auto"
    >
      <div class="flex items-center gap-1.5">
        <span class="text-[10px] font-mono uppercase text-cyan-300">Left</span>
        <select
          :value="mapStore.swipeLeftLayer"
          aria-label="Left comparison layer"
          class="bg-slate-900/90 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
          @change="
            mapStore.swipeLeftLayer = ($event.target as HTMLSelectElement).value as RasterLayerKey
          "
        >
          <option v-for="l in mapStore.layers" :key="l.key" :value="l.key">
            {{ l.label }}
          </option>
        </select>
      </div>

      <span class="text-xs font-mono text-slate-500">VS</span>

      <div class="flex items-center gap-1.5">
        <span class="text-[10px] font-mono uppercase text-amber-300">Right</span>
        <select
          :value="mapStore.swipeRightLayer"
          aria-label="Right comparison layer"
          class="bg-slate-900/90 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
          @change="
            mapStore.swipeRightLayer = ($event.target as HTMLSelectElement).value as RasterLayerKey
          "
        >
          <option v-for="l in mapStore.layers" :key="l.key" :value="l.key">
            {{ l.label }}
          </option>
        </select>
      </div>

      <button
        type="button"
        title="Exit Swipe Compare (Esc)"
        class="ml-1 p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
        @click="mapStore.toggleSwipe()"
      >
        <X class="w-4 h-4" />
      </button>
    </div>

    <!-- Vertical Draggable Divider Line & Handle -->
    <div
      class="fixed top-0 bottom-0 z-20 w-0.5 bg-cyan-400 shadow-[0_0_16px_rgba(6,182,212,0.9)]"
      :style="{ left: `${mapStore.swipePosition}%` }"
    >
      <button
        type="button"
        aria-label="Drag comparison slider"
        class="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-950/90 border-2 border-cyan-400 text-cyan-300 flex items-center justify-center shadow-[0_0_20px_rgba(6,182,212,0.65)] cursor-ew-resize pointer-events-auto hover:scale-105 transition-transform"
        @pointerdown.prevent="isDragging = true"
      >
        <ChevronsLeftRight class="w-4 h-4" />
      </button>
    </div>
  </div>
</template>