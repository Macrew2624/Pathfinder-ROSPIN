import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useMapStore } from '@/stores/useMapStore'
import type { RasterLayerKey } from '@/types/geo'
import type { OverlayImageLayerPayload } from '@/types/mission'
import LayerInspectorDock from './LayerInspectorDock.vue'

function makeLayer(key: RasterLayerKey, label: string, description: string): OverlayImageLayerPayload {
  return {
    key,
    label,
    sensor: 'Sentinel',
    description,
    url: `https://example.com/${key}.png`,
    bounds: [
      [24.9, 46.0],
      [25.1, 46.0],
      [25.1, 45.8],
      [24.9, 45.8],
    ],
    legendColors: ['#10b981', '#f43f5e'],
    legendLabels: ['Low', 'High'],
  }
}

describe('LayerInspectorDock', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function mountComponent() {
    return mount(LayerInspectorDock, {
      global: { plugins: [pinia] },
    })
  }

  it('toggles dock expansion and switches between dark and satellite basemaps', async () => {
    const wrapper = mountComponent()
    const mapStore = useMapStore()

    expect(wrapper.text()).toContain('No rasters loaded yet')

    const satelliteBtn = wrapper.findAll('button').find((b) => b.text().includes('Satellite') && !b.text().includes('Layers'))!
    await satelliteBtn.trigger('click')
    expect(mapStore.basemap).toBe('satellite')

    const darkBtn = wrapper.findAll('button').find((b) => b.text().includes('Dark Vector'))!
    await darkBtn.trigger('click')
    expect(mapStore.basemap).toBe('dark')

    const headerBtn = wrapper.find('button[aria-expanded]')
    expect(headerBtn.attributes('aria-expanded')).toBe('true')

    await headerBtn.trigger('click')
    expect(mapStore.isLayerDockExpanded).toBe(false)
    expect(headerBtn.attributes('aria-expanded')).toBe('false')
    expect(wrapper.text()).not.toContain('Base Map')
  })

  it('toggles layer visibility, shows sensor info tooltips, and adjusts layer opacity', async () => {
    const mapStore = useMapStore()
    mapStore.setResultLayers([
      makeLayer('cost_surface', 'Composite Cost Surface', 'Weighted multi-criteria raster'),
      makeLayer('sentinel2_rgb', 'Sentinel-2 True Color', 'Optical RGB composite'),
    ])

    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('1/2 active')
    expect(wrapper.text()).toContain('58%')

    const infoButtons = wrapper.findAll('button[title="Layer info"]')
    expect(infoButtons).toHaveLength(2)

    await infoButtons[0]!.trigger('click')
    expect(wrapper.text()).toContain('Weighted multi-criteria raster')

    await infoButtons[0]!.trigger('click')
    expect(wrapper.text()).not.toContain('Weighted multi-criteria raster')

    const rgbToggleBtn = wrapper.find('button[title="Show layer"]')
    await rgbToggleBtn.trigger('click')
    expect(wrapper.text()).toContain('2/2 active')

    const sliders = wrapper.findAll('input[type="range"]')
    expect(sliders).toHaveLength(2)

    await sliders[0]!.setValue('0.85')
    expect(mapStore.layers[0]?.opacity).toBe(0.85)
    expect(wrapper.text()).toContain('85%')
  })

  it('displays Swipe Compare badges and disables manual visibility toggles when swipe is active', async () => {
    const mapStore = useMapStore()
    mapStore.setResultLayers([
      makeLayer('sentinel2_rgb', 'Sentinel-2 True Color', 'Optical RGB'),
      makeLayer('cost_surface', 'Composite Cost Surface', 'Cost raster'),
      makeLayer('dem_elevation', 'Elevation', 'DEM raster'),
    ])
    mapStore.swipeEnabled = true
    mapStore.swipeLeftLayer = 'sentinel2_rgb'
    mapStore.swipeRightLayer = 'cost_surface'

    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('Swipe Compare')
    const disabledToggles = wrapper.findAll(
      'button[title="Layer visibility is controlled by the Swipe Compare selectors"]'
    )
    expect(disabledToggles).toHaveLength(3)
    for (const btn of disabledToggles) {
      expect(btn.attributes('disabled')).toBeDefined()
    }

    const badges = wrapper.findAll('span').map((s) => s.text().trim())
    expect(badges).toContain('L')
    expect(badges).toContain('R')

    mapStore.swipeLeftLayer = 'cost_surface'
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('span').map((s) => s.text().trim())).toContain('L/R')
  })
})