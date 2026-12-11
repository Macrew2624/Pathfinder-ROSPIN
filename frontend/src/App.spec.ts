import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useMapStore } from '@/stores/useMapStore'
import App from './App.vue'

describe('App', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function mountApp() {
    return mount(App, {
      global: {
        plugins: [pinia],
        stubs: {
          MapCanvas: true,
          SwipeCompareOverlay: true,
          TopCommandBar: true,
          MissionPanel: true,
          LayerInspectorDock: true,
          PipelineStepper: true,
          CoordinateHUD: true,
          AnalyticsDrawer: true,
        },
      },
    })
  }

  it('renders the map canvas and HUD overlays and toggles SwipeCompareOverlay reactively', async () => {
    const mapStore = useMapStore()
    const wrapper = mountApp()

    expect(wrapper.find('map-canvas-stub').exists()).toBe(true)
    expect(wrapper.find('top-command-bar-stub').exists()).toBe(true)
    expect(wrapper.find('mission-panel-stub').exists()).toBe(true)
    expect(wrapper.find('swipe-compare-overlay-stub').exists()).toBe(false)

    mapStore.swipeEnabled = true
    await wrapper.vm.$nextTick()
    expect(wrapper.find('swipe-compare-overlay-stub').exists()).toBe(true)

    wrapper.unmount()
  })

  it('resets active map interaction mode to pan on Escape and cleans up listener on unmount', () => {
    const mapStore = useMapStore()
    const wrapper = mountApp()

    mapStore.interactionMode = 'draw_bbox'
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(mapStore.interactionMode).toBe('pan')

    mapStore.interactionMode = 'pick_start'
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(mapStore.interactionMode).toBe('pick_start')

    wrapper.unmount()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(mapStore.interactionMode).toBe('pick_start')
  })
})