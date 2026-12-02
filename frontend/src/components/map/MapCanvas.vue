<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as maplibregl from 'maplibre-gl'
import { TerraDraw, TerraDrawRectangleMode } from 'terra-draw'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'
import { bbox as turfBbox, bboxPolygon } from '@turf/turf'
import type { FeatureCollection } from 'geojson'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import type { BBox, ImageBounds, LngLat, RasterLayerKey } from '@/types/geo'

const mapStore = useMapStore()
const missionStore = useMissionStore()

const mapContainer = ref<HTMLDivElement | null>(null)
let map: maplibregl.Map | null = null
let draw: TerraDraw | null = null
let startMarker: maplibregl.Marker | null = null
let endMarker: maplibregl.Marker | null = null
let probeMarker: maplibregl.Marker | null = null
let isMapLoaded = false

/** Tracks last uploaded image signature per layer to avoid reloading textures on opacity drags */
const layerImageSignatures = new Map<RasterLayerKey, string>()

const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] }

function toPlainGeoJSON(fc: FeatureCollection): FeatureCollection {
  return JSON.parse(JSON.stringify(fc)) as FeatureCollection
}

function toPlainBounds(bounds: ImageBounds): ImageBounds {
  return [
    [bounds[0][0], bounds[0][1]],
    [bounds[1][0], bounds[1][1]],
    [bounds[2][0], bounds[2][1]],
    [bounds[3][0], bounds[3][1]],
  ]
}

function isValidCoord(coord: LngLat | null): coord is LngLat {
  if (!coord) return false
  const [lon, lat] = coord
  return (
    Number.isFinite(lon) &&
    Number.isFinite(lat) &&
    lon >= -180 &&
    lon <= 180 &&
    lat >= -90 &&
    lat <= 90
  )
}

function isValidBbox(box: BBox | null): box is BBox {
  if (!box) return false
  const [west, south, east, north] = box
  return (
    Number.isFinite(west) &&
    Number.isFinite(south) &&
    Number.isFinite(east) &&
    Number.isFinite(north) &&
    west >= -180 &&
    east <= 180 &&
    south >= -90 &&
    north <= 90 &&
    west < east &&
    south < north
  )
}

function createEndpointElement(
  letter: 'A' | 'B',
  colorClass: string,
  ringColor: string
): HTMLElement {
  const wrapper = document.createElement('div')
  wrapper.className =
    'relative flex items-center justify-center cursor-grab active:cursor-grabbing group'
  wrapper.style.width = '30px'
  wrapper.style.height = '30px'

  const pulse = document.createElement('span')
  pulse.className = 'pin-pulse absolute inset-0 rounded-full pointer-events-none'
  pulse.style.color = ringColor
  wrapper.appendChild(pulse)

  const badge = document.createElement('div')
  badge.className = `relative z-10 w-7 h-7 rounded-full ${colorClass} border-2 border-white text-slate-950 font-mono font-bold text-xs flex items-center justify-center shadow-lg transition-transform group-hover:scale-110`
  badge.textContent = letter
  wrapper.appendChild(badge)

  return wrapper
}

function createProbeElement(): HTMLElement {
  const el = document.createElement('div')
  el.className = 'pointer-events-none flex flex-col items-center -translate-y-4'
  el.innerHTML = `
    <div data-probe-badge class="px-2.5 py-1 rounded-lg bg-slate-950/90 border border-cyan-400/70 text-[11px] font-mono text-cyan-200 whitespace-nowrap shadow-xl mb-1.5"></div>
    <div class="w-3.5 h-3.5 rounded-full bg-cyan-400 border-2 border-white shadow-[0_0_14px_#06b6d4]"></div>
  `
  return el
}

function syncViewportToStore() {
  if (!map) return
  const c = map.getCenter()
  mapStore.viewport = {
    center: [c.lng, c.lat],
    zoom: map.getZoom(),
    bearing: map.getBearing(),
    pitch: map.getPitch(),
  }
}

function syncBboxLayer() {
  if (!map || !isMapLoaded) return
  const source = map.getSource('aoi-bbox') as maplibregl.GeoJSONSource | undefined
  if (!source) return

  if (!isValidBbox(missionStore.bbox)) {
    source.setData(EMPTY_FC)
    return
  }

  const rawBbox: BBox = [...missionStore.bbox]
  const poly = bboxPolygon(rawBbox)
  source.setData(
    toPlainGeoJSON({
      type: 'FeatureCollection',
      features: [poly],
    })
  )

  const hasBboxError = Boolean(
    missionStore.validation.errors.bbox ||
      missionStore.validation.errors.start ||
      missionStore.validation.errors.end
  )
  const strokeColor = hasBboxError ? '#F43F5E' : '#06B6D4'
  const fillColor = hasBboxError ? 'rgba(244, 63, 94, 0.08)' : 'rgba(6, 182, 212, 0.06)'

  if (map.getLayer('aoi-bbox-outline')) {
    map.setPaintProperty('aoi-bbox-outline', 'line-color', strokeColor)
  }
  if (map.getLayer('aoi-bbox-fill')) {
    map.setPaintProperty('aoi-bbox-fill', 'fill-color', fillColor)
  }
}

function syncMarkers() {
  if (!map) return

  if (isValidCoord(missionStore.start)) {
    if (!startMarker) {
      const el = createEndpointElement('A', 'bg-emerald-400', 'rgba(16, 185, 129, 0.45)')
      startMarker = new maplibregl.Marker({ element: el, draggable: true })
        .setLngLat(missionStore.start)
        .addTo(map)
      startMarker.on('dragend', () => {
        if (!startMarker) return
        const pos = startMarker.getLngLat()
        missionStore.start = [Number(pos.lng.toFixed(5)), Number(pos.lat.toFixed(5))]
      })
    } else {
      startMarker.setLngLat(missionStore.start)
    }
  } else if (startMarker) {
    startMarker.remove()
    startMarker = null
  }

  if (isValidCoord(missionStore.end)) {
    if (!endMarker) {
      const el = createEndpointElement('B', 'bg-rose-500 text-white', 'rgba(244, 63, 94, 0.45)')
      endMarker = new maplibregl.Marker({ element: el, draggable: true })
        .setLngLat(missionStore.end)
        .addTo(map)
      endMarker.on('dragend', () => {
        if (!endMarker) return
        const pos = endMarker.getLngLat()
        missionStore.end = [Number(pos.lng.toFixed(5)), Number(pos.lat.toFixed(5))]
      })
    } else {
      endMarker.setLngLat(missionStore.end)
    }
  } else if (endMarker) {
    endMarker.remove()
    endMarker = null
  }
}

function syncRasterOverlays() {
  if (!map || !isMapLoaded) return

  const activeKeys = new Set<RasterLayerKey>(mapStore.layers.map((l) => l.key))

  // Remove stale overlay layers if mission was reset
  for (const styleLayer of map.getStyle().layers || []) {
    if (styleLayer.id.startsWith('raster-layer-')) {
      const key = styleLayer.id.replace('raster-layer-', '') as RasterLayerKey
      if (!activeKeys.has(key)) {
        map.removeLayer(styleLayer.id)
        if (map.getSource(`raster-src-${key}`)) {
          map.removeSource(`raster-src-${key}`)
        }
        layerImageSignatures.delete(key)
      }
    }
  }

  // Add or update active layers (render in reverse so top list item sits on top)
  const ordered = [...mapStore.layers].reverse()
  for (const layer of ordered) {
    if (!layer.url) continue
    const srcId = `raster-src-${layer.key}`
    const layerId = `raster-layer-${layer.key}`

    const effectiveOpacity = mapStore.swipeEnabled
      ? layer.key === mapStore.swipeRightLayer
        ? layer.opacity
        : 0
      : layer.visible
        ? layer.opacity
        : 0

    const plainBounds = toPlainBounds(layer.bounds)
    const signature = `${layer.url}|${plainBounds.flat().join(',')}`
    const existingSrc = map.getSource(srcId) as maplibregl.ImageSource | undefined

    if (!existingSrc) {
      map.addSource(srcId, {
        type: 'image',
        url: layer.url,
        coordinates: plainBounds,
      })
      map.addLayer(
        {
          id: layerId,
          type: 'raster',
          source: srcId,
          paint: {
            'raster-opacity': effectiveOpacity,
            'raster-fade-duration': 150,
          },
        },
        'aoi-bbox-fill'
      )
      layerImageSignatures.set(layer.key, signature)
    } else {
      if (layerImageSignatures.get(layer.key) !== signature) {
        existingSrc.updateImage({ url: layer.url, coordinates: plainBounds })
        layerImageSignatures.set(layer.key, signature)
      }
      if (map.getLayer(layerId)) {
        map.setPaintProperty(layerId, 'raster-opacity', effectiveOpacity)
      }
    }
  }
}

function syncRoutes() {
  if (!map || !isMapLoaded) return
  const straightSrc = map.getSource('straight-baseline') as maplibregl.GeoJSONSource | undefined
  const routesSrc = map.getSource('optimized-routes') as maplibregl.GeoJSONSource | undefined
  if (!straightSrc || !routesSrc) return

  const res = missionStore.results
  if (!res) {
    straightSrc.setData(EMPTY_FC)
    routesSrc.setData(EMPTY_FC)
    return
  }

  straightSrc.setData(
    toPlainGeoJSON({
      type: 'FeatureCollection',
      features: [res.endpoints_geojson],
    })
  )

  const activeId = missionStore.activeRoute?.id
  routesSrc.setData(
    toPlainGeoJSON({
      type: 'FeatureCollection',
      features: res.routes.map((r) => ({
        ...r.geojson,
        properties: {
          id: r.id,
          name: r.name,
          color: r.color,
          isActive: r.id === activeId ? 1 : 0,
        },
      })),
    })
  )
}

function applyBasemapVisibility() {
  if (!map || !isMapLoaded) return
  const isSat = mapStore.basemap === 'satellite'
  if (map.getLayer('basemap-dark-layer')) {
    map.setLayoutProperty('basemap-dark-layer', 'visibility', isSat ? 'none' : 'visible')
  }
  if (map.getLayer('basemap-dark-labels')) {
    map.setLayoutProperty('basemap-dark-labels', 'visibility', isSat ? 'none' : 'visible')
  }
  if (map.getLayer('basemap-sat-layer')) {
    map.setLayoutProperty('basemap-sat-layer', 'visibility', isSat ? 'visible' : 'none')
  }
}

function applyTerrainMode(animate = true) {
  if (!map || !isMapLoaded) return
  if (mapStore.is3D) {
    map.setTerrain({ source: 'aws-terrarium-dem', exaggeration: 1.35 })
    map.easeTo({ pitch: 54, duration: animate ? 650 : 0 })
  } else {
    map.setTerrain(null)
    map.easeTo({ pitch: 0, bearing: 0, duration: animate ? 550 : 0 })
  }
}

function fitToBbox(box: BBox) {
  if (!map || !isValidBbox(box)) return

  const container = map.getContainer()
  const width = container.clientWidth || window.innerWidth
  const height = container.clientHeight || window.innerHeight
  const isDesktop = window.innerWidth >= 1024
  const drawerVisible = Boolean(missionStore.results && mapStore.isDrawerOpen)

  const rawLeft = isDesktop && mapStore.isMissionPanelOpen ? 400 : 48
  const rawRight = isDesktop && mapStore.isLayerDockExpanded ? 310 : 48
  const rawTop = 96
  const rawBottom = drawerVisible ? 310 : 72

  const maxHoriz = Math.max(24, Math.floor((width - 120) / 2))
  const maxVert = Math.max(24, Math.floor((height - 120) / 2))

  map.fitBounds(
    [
      [box[0], box[1]],
      [box[2], box[3]],
    ],
    {
      padding: {
        top: Math.min(rawTop, maxVert),
        bottom: Math.min(rawBottom, maxVert),
        left: Math.min(rawLeft, maxHoriz),
        right: Math.min(rawRight, maxHoriz),
      },
      duration: 750,
    }
  )
}

onMounted(() => {
  if (!mapContainer.value) return

  const initialCenter: LngLat = [
    Number(import.meta.env.VITE_DEFAULT_CENTER_LON) || 25.0,
    Number(import.meta.env.VITE_DEFAULT_CENTER_LAT) || 45.9,
  ]

  map = new maplibregl.Map({
    container: mapContainer.value,
    center: initialCenter,
    zoom: 10.6,
    pitch: 0,
    maxPitch: 75,
    attributionControl: false,
    style: {
      version: 8,
      sources: {
        'basemap-dark': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          attribution: '© Esri · HERE · Garmin · OpenStreetMap',
        },
        'basemap-dark-ref': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
        },
        'basemap-sat': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          attribution: '© Esri · Maxar · Earthstar Geographics',
        },
        'aws-terrarium-dem': {
          type: 'raster-dem',
          tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
          encoding: 'terrarium',
          tileSize: 256,
          maxzoom: 15,
        },
      },
      layers: [
        {
          id: 'basemap-dark-layer',
          type: 'raster',
          source: 'basemap-dark',
        },
        {
          id: 'basemap-dark-labels',
          type: 'raster',
          source: 'basemap-dark-ref',
        },
        {
          id: 'basemap-sat-layer',
          type: 'raster',
          source: 'basemap-sat',
          layout: { visibility: 'none' },
        },
      ],
    },
  })

  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right')
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-right')
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right')

  map.on('load', () => {
    if (!map) return
    isMapLoaded = true

    map.addSource('aoi-bbox', { type: 'geojson', data: EMPTY_FC })
    map.addLayer({
      id: 'aoi-bbox-fill',
      type: 'fill',
      source: 'aoi-bbox',
      paint: {
        'fill-color': 'rgba(6, 182, 212, 0.06)',
      },
    })
    map.addLayer({
      id: 'aoi-bbox-outline',
      type: 'line',
      source: 'aoi-bbox',
      paint: {
        'line-color': '#06B6D4',
        'line-width': 2,
        'line-dasharray': [3, 2],
      },
    })

    map.addSource('straight-baseline', { type: 'geojson', data: EMPTY_FC })
    map.addLayer({
      id: 'straight-baseline-line',
      type: 'line',
      source: 'straight-baseline',
      paint: {
        'line-color': 'rgba(248, 250, 252, 0.35)',
        'line-width': 1.5,
        'line-dasharray': [2, 3],
      },
    })

    map.addSource('optimized-routes', { type: 'geojson', data: EMPTY_FC })
    map.addLayer({
      id: 'optimized-routes-glow',
      type: 'line',
      source: 'optimized-routes',
      filter: ['==', ['get', 'isActive'], 1],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 11,
        'line-opacity': 0.25,
        'line-blur': 4,
      },
    })
    map.addLayer({
      id: 'optimized-routes-line',
      type: 'line',
      source: 'optimized-routes',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['case', ['==', ['get', 'isActive'], 1], 4, 2.2],
        'line-opacity': ['case', ['==', ['get', 'isActive'], 1], 0.98, 0.45],
      },
    })

    // Initialize TerraDraw for interactive BBOX drawing
    draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: [new TerraDrawRectangleMode()],
    })
    draw.start()
    draw.on('finish', (id) => {
      if (!draw) return
      const snapshot = draw.getSnapshot()
      const feat = snapshot.find((f) => f.id === id)
      if (feat) {
        const [w, s, e, n] = turfBbox(feat)
        missionStore.bbox = [
          Number(w.toFixed(5)),
          Number(s.toFixed(5)),
          Number(e.toFixed(5)),
          Number(n.toFixed(5)),
        ]
      }
      draw.clear()
      draw.setMode('static')
      mapStore.interactionMode = 'pan'
    })

    // Allow clicking directly on alternative routes to select them (only in pan mode)
    map.on('click', 'optimized-routes-line', (e: maplibregl.MapLayerMouseEvent) => {
      if (mapStore.interactionMode !== 'pan') return
      const clickedId = e.features?.[0]?.properties?.id
      if (typeof clickedId === 'string') {
        missionStore.selectRoute(clickedId)
      }
    })
    map.on('mouseenter', 'optimized-routes-line', () => {
      if (map && mapStore.interactionMode === 'pan') {
        map.getCanvas().style.cursor = 'pointer'
      }
    })
    map.on('mouseleave', 'optimized-routes-line', () => {
      if (map && mapStore.interactionMode === 'pan') {
        map.getCanvas().style.cursor = ''
      }
    })

    syncBboxLayer()
    syncMarkers()
    syncRasterOverlays()
    syncRoutes()
    applyBasemapVisibility()
    if (mapStore.is3D) {
      applyTerrainMode(false)
    }
    syncViewportToStore()
    if (missionStore.bbox) {
      fitToBbox(missionStore.bbox)
    }
  })

  map.on('mousemove', (e: maplibregl.MapMouseEvent) => {
    mapStore.cursorCoord = [
      Number(e.lngLat.lng.toFixed(5)),
      Number(e.lngLat.lat.toFixed(5)),
    ]
  })

  map.on('move', () => {
    if (mapStore.swipeEnabled) {
      syncViewportToStore()
    }
  })

  map.on('moveend', syncViewportToStore)

  map.on('mouseout', () => {
    mapStore.cursorCoord = null
  })

  map.on('click', (e: maplibregl.MapMouseEvent) => {
    const coord: LngLat = [
      Number(e.lngLat.lng.toFixed(5)),
      Number(e.lngLat.lat.toFixed(5)),
    ]
    if (mapStore.interactionMode === 'pick_start') {
      missionStore.start = coord
      mapStore.interactionMode = 'pan'
    } else if (mapStore.interactionMode === 'pick_end') {
      missionStore.end = coord
      mapStore.interactionMode = 'pan'
    }
  })
})

watch(
  () => mapStore.interactionMode,
  (mode) => {
    if (!map) return
    const canvas = map.getCanvas()
    if (mode === 'draw_bbox') {
      canvas.style.cursor = 'crosshair'
      draw?.clear()
      draw?.setMode('rectangle')
    } else if (mode === 'pick_start' || mode === 'pick_end') {
      canvas.style.cursor = 'crosshair'
      draw?.setMode('static')
    } else {
      canvas.style.cursor = ''
      draw?.setMode('static')
    }
  }
)

watch(() => [missionStore.bbox, missionStore.validation.errors], syncBboxLayer, { deep: true })
watch(() => [missionStore.start, missionStore.end], syncMarkers, { deep: true })
watch(() => mapStore.layers, syncRasterOverlays, { deep: true })
watch(() => [missionStore.results, missionStore.activeRoute?.id], syncRoutes)
watch(() => mapStore.basemap, applyBasemapVisibility)
watch(() => mapStore.is3D, () => applyTerrainMode(true))
watch(
  () => [mapStore.swipeEnabled, mapStore.swipeRightLayer],
  () => {
    if (mapStore.swipeEnabled) {
      syncViewportToStore()
    }
    syncRasterOverlays()
  }
)

watch(
  () => mapStore.flyToTarget,
  (target) => {
    if (!map || !target) return
    if (target.bbox) {
      fitToBbox(target.bbox)
    } else if (target.center && isValidCoord(target.center)) {
      map.flyTo({ center: target.center, zoom: target.zoom ?? 11.5, duration: 850 })
    }
  }
)

watch(
  () => mapStore.hoveredProfileSample,
  (sample) => {
    if (!map) return
    if (!sample || !isValidCoord(sample.coord)) {
      probeMarker?.remove()
      probeMarker = null
      return
    }
    if (!probeMarker) {
      probeMarker = new maplibregl.Marker({ element: createProbeElement(), anchor: 'bottom' })
        .setLngLat(sample.coord)
        .addTo(map)
    } else {
      probeMarker.setLngLat(sample.coord)
    }
    const badge = probeMarker.getElement().querySelector('[data-probe-badge]')
    if (badge) {
      badge.textContent = `${sample.elevation_m.toFixed(0)}m · ${sample.slope_deg.toFixed(1)}°`
    }
  }
)

onBeforeUnmount(() => {
  layerImageSignatures.clear()
  draw?.stop()
  startMarker?.remove()
  endMarker?.remove()
  probeMarker?.remove()
  map?.remove()
})
</script>

<template>
  <div ref="mapContainer" class="w-full h-full relative" />
</template>