import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import CoordinateHUD from './CoordinateHUD.vue'

describe('CoordinateHUD', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)

    const missionStore = useMissionStore()
    missionStore.bbox = [24.9, 45.8, 25.1, 46.0]
    missionStore.start = [24.94, 45.84]
    missionStore.end = [25.06, 45.96]
    missionStore.resolution = 20
  })

  function mountComponent() {
    return mount(CoordinateHUD, {
      global: { plugins: [pinia] },
    })
  }

  it('renders default placeholder and formats positive and negative WGS84 coordinates', async () => {
    const mapStore = useMapStore()
    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('Hover map for WGS84')
    expect(wrapper.text()).toContain('EPSG:32635')
    expect(wrapper.text()).toContain('km')

    mapStore.cursorCoord = [24.94, 45.84]
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('24.94000°E, 45.84000°N')

    mapStore.cursorCoord = [-73.9857, -33.8688]
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('73.98570°W, 33.86880°S')
  })

  it('hides straight-line distance when an endpoint is missing and hides EPSG when BBOX is null', async () => {
    const missionStore = useMissionStore()
    const wrapper = mountComponent()

    missionStore.end = null
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('EPSG:32635')
    expect(wrapper.text()).not.toContain('km')

    missionStore.bbox = null
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain('EPSG:')
  })

  it('adjusts HUD offset classes when AnalyticsDrawer or MissionPanel toggles', async () => {
    const mapStore = useMapStore()
    const missionStore = useMissionStore()
    const wrapper = mountComponent()

    expect(wrapper.classes()).toContain('bottom-4')
    expect(wrapper.classes()).toContain('lg:left-[388px]')

    mapStore.isMissionPanelOpen = false
    mapStore.isDrawerOpen = true
    missionStore.results = {
      job_id: 'job-1',
      endpoints_geojson: {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [
            [24.94, 45.84],
            [25.06, 45.96],
          ],
        },
      },
      routes: [],
      convergence: [],
      layers: [],
    }
    await wrapper.vm.$nextTick()

    expect(wrapper.classes()).toContain('bottom-[300px]')
    expect(wrapper.classes()).not.toContain('lg:left-[388px]')
  })
})