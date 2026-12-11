import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { RasterLayerKey } from '@/types/geo'
import type { ElevationSample, OverlayImageLayerPayload } from '@/types/mission'
import { useMapStore } from './useMapStore'

function makeLayer(key: RasterLayerKey): OverlayImageLayerPayload {
  return {
    key,
    label: key,
    sensor: 'Sentinel',
    description: `${key} layer`,
    url: `https://example.com/${key}.png`,
    bounds: [
      [24.9, 46.0],
      [25.1, 46.0],
      [25.1, 45.8],
      [24.9, 45.8],
    ],
    legendColors: ['#000000', '#ffffff'],
    legendLabels: ['Low', 'High'],
  }
}

describe('useMapStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('toggles interaction mode back to pan when selecting the active mode again', () => {
    const store = useMapStore()

    expect(store.interactionMode).toBe('pan')

    store.setInteractionMode('draw_bbox')
    expect(store.interactionMode).toBe('draw_bbox')

    store.setInteractionMode('pick_start')
    expect(store.interactionMode).toBe('pick_start')

    store.setInteractionMode('pick_start')
    expect(store.interactionMode).toBe('pan')
  })

  it('toggles 3D mode and switches basemap styles', () => {
    const store = useMapStore()

    expect(store.is3D).toBe(false)
    expect(store.basemap).toBe('dark')

    store.toggle3D()
    store.setBasemap('satellite')

    expect(store.is3D).toBe(true)
    expect(store.basemap).toBe('satellite')
  })

  it('activates cost_surface by default with 0.58 opacity when present in result layers', () => {
    const store = useMapStore()

    store.setResultLayers([
      makeLayer('sentinel2_rgb'),
      makeLayer('cost_surface'),
      makeLayer('dem_elevation'),
    ])

    expect(store.layers).toHaveLength(3)
    expect(store.layers.find((l) => l.key === 'cost_surface')).toMatchObject({
      visible: true,
      opacity: 0.58,
    })
    expect(store.layers.find((l) => l.key === 'sentinel2_rgb')).toMatchObject({
      visible: false,
      opacity: 0.72,
    })
    expect(store.swipeLeftLayer).toBe('sentinel2_rgb')
    expect(store.swipeRightLayer).toBe('cost_surface')
  })

  it('falls back to showing the first layer and reassigns swipe keys when defaults are absent', () => {
    const store = useMapStore()

    store.setResultLayers([makeLayer('sentinel1_sar'), makeLayer('dem_slope')])

    expect(store.layers[0]).toMatchObject({ key: 'sentinel1_sar', visible: true, opacity: 0.72 })
    expect(store.layers[1]).toMatchObject({ key: 'dem_slope', visible: false, opacity: 0.72 })
    expect(store.swipeLeftLayer).toBe('sentinel1_sar')
    expect(store.swipeRightLayer).toBe('dem_slope')
  })

  it('prevents swipe when fewer than two layers exist and disables swipe on single-layer or clear', () => {
    const store = useMapStore()

    store.toggleSwipe()
    expect(store.swipeEnabled).toBe(false)

    store.setResultLayers([makeLayer('sentinel2_rgb'), makeLayer('cost_surface')])
    store.toggleSwipe()
    expect(store.swipeEnabled).toBe(true)

    store.setResultLayers([makeLayer('dem_elevation')])
    expect(store.swipeEnabled).toBe(false)

    store.setResultLayers([makeLayer('sentinel2_rgb'), makeLayer('cost_surface')])
    store.toggleSwipe()
    store.clearLayers()
    expect(store.layers).toEqual([])
    expect(store.swipeEnabled).toBe(false)
  })

  it('updates layer visibility and clamps layer opacity between 0 and 1', () => {
    const store = useMapStore()
    store.setResultLayers([makeLayer('sentinel2_rgb'), makeLayer('cost_surface')])

    store.setLayerVisibility('sentinel2_rgb', true)
    store.setLayerVisibility('dem_slope', true)
    expect(store.layers.find((l) => l.key === 'sentinel2_rgb')?.visible).toBe(true)

    store.setLayerOpacity('cost_surface', 1.5)
    expect(store.layers.find((l) => l.key === 'cost_surface')?.opacity).toBe(1)

    store.setLayerOpacity('cost_surface', -0.4)
    expect(store.layers.find((l) => l.key === 'cost_surface')?.opacity).toBe(0)

    store.setLayerOpacity('cost_surface', 0.35)
    expect(store.layers.find((l) => l.key === 'cost_surface')?.opacity).toBe(0.35)
  })

  it('stores hovered elevation sample and increments nonce on each flyTo request', () => {
    const store = useMapStore()
    const sample: ElevationSample = {
      dist_m: 1200,
      elevation_m: 640,
      slope_deg: 3.1,
      land_cover: 'Grassland',
      coord: [24.98, 45.88],
    }

    store.setHoveredSample(sample)
    expect(store.hoveredProfileSample).toEqual(sample)

    store.requestFlyTo({ center: [25.0, 45.9], zoom: 12 })
    expect(store.flyToTarget).toEqual({ center: [25.0, 45.9], zoom: 12, nonce: 1 })

    store.requestFlyTo({ bbox: [24.9, 45.8, 25.1, 46.0] })
    expect(store.flyToTarget).toEqual({ bbox: [24.9, 45.8, 25.1, 46.0], nonce: 2 })
  })
})