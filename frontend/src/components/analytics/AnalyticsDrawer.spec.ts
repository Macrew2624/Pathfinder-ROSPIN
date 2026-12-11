import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { MissionResultResponse, RouteCandidate } from '@/types/mission'

const { downloadGeoJSONMock, downloadGPXMock, downloadReportJSONMock } = vi.hoisted(() => ({
  downloadGeoJSONMock: vi.fn(),
  downloadGPXMock: vi.fn(),
  downloadReportJSONMock: vi.fn(),
}))

vi.mock('@/utils/exportFormats', () => ({
  downloadGeoJSON: downloadGeoJSONMock,
  downloadGPX: downloadGPXMock,
  downloadReportJSON: downloadReportJSONMock,
}))

import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import AnalyticsDrawer from './AnalyticsDrawer.vue'

function makeRoute(overrides: Partial<RouteCandidate> = {}): RouteCandidate {
  return {
    id: 'route-1',
    name: 'Optimal Corridor',
    tag: 'Optimal',
    color: '#06b6d4',
    geojson: {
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
    metrics: {
      length_km: 14.2,
      straight_line_km: 12.8,
      elevation_gain_m: 310,
      max_slope_deg: 6.4,
      avg_slope_deg: 2.3,
      cost_score: 42.5,
      forest_overlap_pct: 12,
    },
    profile: [
      {
        dist_m: 0,
        elevation_m: 520,
        slope_deg: 1.5,
        land_cover: 'Grassland',
        coord: [24.94, 45.84],
      },
    ],
    ...overrides,
  }
}

function makeResults(routes: RouteCandidate[]): MissionResultResponse {
  return {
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
    routes,
    convergence: [{ iteration: 1, best_cost: 0.9, avg_cost: 1.2 }],
    layers: [],
  }
}

describe('AnalyticsDrawer', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    downloadGeoJSONMock.mockReset()
    downloadGPXMock.mockReset()
    downloadReportJSONMock.mockReset()
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function mountComponent() {
    return mount(AnalyticsDrawer, {
      global: {
        plugins: [pinia],
        stubs: {
          ElevationChart: true,
          ConvergenceChart: true,
          RouteComparisonTable: true,
        },
      },
    })
  }

  it('renders nothing without results and toggles between compact pill and expanded drawer', async () => {
    const mapStore = useMapStore()
    const missionStore = useMissionStore()
    const wrapper = mountComponent()

    expect(wrapper.find('section').exists()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)

    missionStore.results = makeResults([
      makeRoute({ id: 'r1' }),
      makeRoute({ id: 'r2', metrics: { ...makeRoute().metrics, length_km: 15.6 } }),
    ])
    mapStore.isDrawerOpen = false
    await wrapper.vm.$nextTick()

    const reopenPill = wrapper.find('button')
    expect(reopenPill.text()).toContain('Open Corridor Telemetry (2 routes)')

    await reopenPill.trigger('click')
    expect(mapStore.isDrawerOpen).toBe(true)
    expect(wrapper.find('section').exists()).toBe(true)

    await wrapper.find('button[title="Minimize drawer"]').trigger('click')
    expect(mapStore.isDrawerOpen).toBe(false)

    wrapper.unmount()
  })

  it('switches analytics tabs, toggles drawer height, and selects routes from quick chips', async () => {
    const mapStore = useMapStore()
    const missionStore = useMissionStore()
    missionStore.results = makeResults([
      makeRoute({ id: 'r1' }),
      makeRoute({ id: 'r2', metrics: { ...makeRoute().metrics, length_km: 15.6 } }),
    ])
    missionStore.selectedRouteId = 'r1'
    mapStore.isDrawerOpen = true

    const wrapper = mountComponent()

    expect(wrapper.find('elevation-chart-stub').exists()).toBe(true)
    expect(wrapper.find('section').classes()).toContain('h-[280px]')

    const routesTab = wrapper.findAll('button').find((b) => b.text().includes('Routes (2)'))!
    await routesTab.trigger('click')
    expect(wrapper.find('route-comparison-table-stub').exists()).toBe(true)

    const convergenceTab = wrapper.findAll('button').find((b) => b.text().includes('Convergence'))!
    await convergenceTab.trigger('click')
    expect(wrapper.find('convergence-chart-stub').exists()).toBe(true)

    const routeChip = wrapper.findAll('button').find((b) => b.text().includes('15.6km'))!
    await routeChip.trigger('click')
    expect(missionStore.selectedRouteId).toBe('r2')

    await wrapper.find('button[title="Expand height"]').trigger('click')
    expect(wrapper.find('section').classes()).toContain('h-[430px]')

    await wrapper.find('button[title="Standard height"]').trigger('click')
    expect(wrapper.find('section').classes()).toContain('h-[280px]')

    wrapper.unmount()
  })

  it('opens and dismisses the export menu and triggers GeoJSON, GPX, and JSON exports', async () => {
    const mapStore = useMapStore()
    const missionStore = useMissionStore()
    const route = makeRoute({ id: 'r1' })
    missionStore.results = makeResults([route])
    missionStore.selectedRouteId = 'r1'
    mapStore.isDrawerOpen = true

    const wrapper = mountComponent()
    const exportBtn = wrapper.find('button[aria-haspopup="menu"]')

    await exportBtn.trigger('click')
    expect(wrapper.find('[role="menu"]').exists()).toBe(true)

    await wrapper.findAll('button[role="menuitem"]')[0]!.trigger('click')
    expect(downloadGeoJSONMock).toHaveBeenCalledWith(route)
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)

    await exportBtn.trigger('click')
    await wrapper.findAll('button[role="menuitem"]')[1]!.trigger('click')
    expect(downloadGPXMock).toHaveBeenCalledWith(route)

    await exportBtn.trigger('click')
    await wrapper.findAll('button[role="menuitem"]')[2]!.trigger('click')
    expect(downloadReportJSONMock).toHaveBeenCalledWith(missionStore.requestPayload, route)

    await exportBtn.trigger('click')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)

    await exportBtn.trigger('click')
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('disables export menu items when route profile or mission payload is unavailable', async () => {
    const mapStore = useMapStore()
    const missionStore = useMissionStore()
    missionStore.results = makeResults([makeRoute({ id: 'r1', profile: [] })])
    missionStore.selectedRouteId = 'r1'
    missionStore.bbox = null
    mapStore.isDrawerOpen = true

    const wrapper = mountComponent()
    const exportBtn = wrapper.find('button[aria-haspopup="menu"]')

    await exportBtn.trigger('click')
    const items = wrapper.findAll('button[role="menuitem"]')

    expect(items[0]!.attributes('disabled')).toBeUndefined()
    expect(items[1]!.attributes('disabled')).toBeDefined()
    expect(items[2]!.attributes('disabled')).toBeDefined()

    missionStore.results = makeResults([])
    await wrapper.vm.$nextTick()
    expect(exportBtn.attributes('disabled')).toBeDefined()

    wrapper.unmount()
  })
})