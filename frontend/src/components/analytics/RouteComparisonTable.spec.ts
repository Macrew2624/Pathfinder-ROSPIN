import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useMissionStore } from '@/stores/useMissionStore'
import type { MissionResultResponse, RouteCandidate } from '@/types/mission'
import RouteComparisonTable from './RouteComparisonTable.vue'

function makeRoute(overrides: Partial<RouteCandidate>): RouteCandidate {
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
      straight_line_km: 12.0,
      elevation_gain_m: 310,
      max_slope_deg: 6.4,
      avg_slope_deg: 2.3,
      cost_score: 42.5,
      forest_overlap_pct: 18,
    },
    profile: [],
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
    convergence: [],
    layers: [],
  }
}

describe('RouteComparisonTable', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function mountComponent() {
    return mount(RouteComparisonTable, {
      global: { plugins: [pinia] },
    })
  }

  it('shows empty state when no route candidates are loaded', () => {
    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('No corridor candidates returned')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('renders route metrics, highlights best values across multiple routes, and formats detours', () => {
    const missionStore = useMissionStore()
    missionStore.results = makeResults([
      makeRoute({
        id: 'route-fast',
        name: 'Shortest Path',
        tag: 'Direct',
        metrics: {
          length_km: 12.04,
          straight_line_km: 12.0,
          elevation_gain_m: 420,
          max_slope_deg: 8.5,
          avg_slope_deg: 3.1,
          cost_score: 51.2,
          forest_overlap_pct: 25,
        },
      }),
      makeRoute({
        id: 'route-eco',
        name: 'Low-Impact Corridor',
        tag: 'Balanced',
        metrics: {
          length_km: 14.4,
          straight_line_km: 12.0,
          elevation_gain_m: 260,
          max_slope_deg: 4.8,
          avg_slope_deg: 1.9,
          cost_score: 38.0,
          forest_overlap_pct: 9,
        },
      }),
    ])
    missionStore.selectedRouteId = 'route-fast'

    const wrapper = mountComponent()
    const rows = wrapper.findAll('tbody tr')

    expect(rows).toHaveLength(2)
    expect(rows[0]!.attributes('aria-selected')).toBe('true')
    expect(rows[1]!.attributes('aria-selected')).toBe('false')

    expect(rows[0]!.text()).toContain('12.04 km')
    expect(rows[0]!.text()).toContain('direct')
    expect(rows[1]!.text()).toContain('14.40 km')
    expect(rows[1]!.text()).toContain('+20% vs direct')
    expect(rows[1]!.text()).toContain('+260 m')
    expect(rows[1]!.text()).toContain('4.8°')
    expect(rows[1]!.text()).toContain('38.0')

    expect(rows[0]!.find('.text-emerald-300').text()).toBe('12.04 km')
    expect(rows[1]!.findAll('.text-emerald-300')).toHaveLength(4)
  })

  it('selects routes via click, Enter, and Space keyboard interactions', async () => {
    const missionStore = useMissionStore()
    missionStore.results = makeResults([
      makeRoute({ id: 'route-1', name: 'Route A' }),
      makeRoute({ id: 'route-2', name: 'Route B' }),
      makeRoute({ id: 'route-3', name: 'Route C' }),
    ])
    missionStore.selectedRouteId = 'route-1'

    const wrapper = mountComponent()
    const rows = wrapper.findAll('tbody tr')

    await rows[1]!.trigger('click')
    expect(missionStore.selectedRouteId).toBe('route-2')

    await rows[2]!.trigger('keydown.enter')
    expect(missionStore.selectedRouteId).toBe('route-3')

    await rows[0]!.trigger('keydown.space')
    expect(missionStore.selectedRouteId).toBe('route-1')
  })

  it('does not highlight best metrics or invalid detours when only one route exists', () => {
    const missionStore = useMissionStore()
    missionStore.results = makeResults([
      makeRoute({
        id: 'only-route',
        metrics: {
          length_km: 10.5,
          straight_line_km: 0,
          elevation_gain_m: 150,
          max_slope_deg: 5.0,
          avg_slope_deg: 2.0,
          cost_score: 30.0,
          forest_overlap_pct: 10,
        },
      }),
    ])

    const wrapper = mountComponent()

    expect(wrapper.findAll('.text-emerald-300')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('vs direct')
    expect(wrapper.text()).not.toContain('direct')
  })
})