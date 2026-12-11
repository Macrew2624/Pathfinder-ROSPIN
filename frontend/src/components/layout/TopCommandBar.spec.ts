import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { PresetScenario } from '@/types/mission'

const { apiMockState, checkBackendHealthMock, searchLocationMock, mockPresets } = vi.hoisted(() => ({
  apiMockState: { isMockMode: true },
  checkBackendHealthMock: vi.fn(),
  searchLocationMock: vi.fn(),
  mockPresets: [
    {
      id: 'fagaras-default',
      name: 'Făgăraș Foothills',
      region: 'Brașov',
      description: 'Default corridor',
      bbox: [24.9, 45.8, 25.1, 46.0],
      start: [24.94, 45.84],
      end: [25.06, 45.96],
      resolution: 20,
      cloudCover: 30,
    },
    {
      id: 'cluj-hills',
      name: 'Cluj Hills',
      region: 'Cluj',
      description: 'Secondary corridor',
      bbox: [23.4, 46.7, 23.7, 46.9],
      start: [23.45, 46.74],
      end: [23.65, 46.86],
      resolution: 30,
      cloudCover: 20,
    },
  ] as PresetScenario[],
}))

vi.mock('@/mocks/fagarasDemo', () => ({
  PRESET_SCENARIOS: mockPresets,
}))

vi.mock('@/services/api', () => ({
  get IS_MOCK_MODE() {
    return apiMockState.isMockMode
  },
  checkBackendHealth: checkBackendHealthMock,
  searchLocation: searchLocationMock,
}))

import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import TopCommandBar from './TopCommandBar.vue'

describe('TopCommandBar', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    vi.useFakeTimers()
    apiMockState.isMockMode = true
    checkBackendHealthMock.mockReset()
    searchLocationMock.mockReset()
    pinia = createPinia()
    setActivePinia(pinia)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function mountComponent() {
    return mount(TopCommandBar, {
      global: { plugins: [pinia] },
    })
  }

  it('applies selected preset scenarios via the dropdown', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()
    const applySpy = vi.spyOn(missionStore, 'applyPreset')

    const select = wrapper.find('select[aria-label="Preset Scenario"]')
    await select.setValue('cluj-hills')

    expect(applySpy).toHaveBeenCalledWith('cluj-hills')
    expect(missionStore.activePresetId).toBe('cluj-hills')

    wrapper.unmount()
  })

  it('debounces location search, selects results via click or Enter, and dismisses the dropdown', async () => {
    searchLocationMock.mockResolvedValue([
      { display_name: 'Făgăraș, Brașov, Romania', lon: 24.9736, lat: 45.8446 },
      { display_name: 'West Point, Chile', lon: -70.6483, lat: -33.4489 },
    ])

    const wrapper = mountComponent()
    const mapStore = useMapStore()
    const input = wrapper.find('input[aria-label="Search location"]')

    await input.setValue('F')
    await vi.advanceTimersByTimeAsync(400)
    expect(searchLocationMock).not.toHaveBeenCalled()

    await input.setValue('Făgăraș')
    await vi.advanceTimersByTimeAsync(380)
    await flushPromises()

    expect(searchLocationMock).toHaveBeenCalledWith('Făgăraș')
    expect(wrapper.text()).toContain('24.9736°E, 45.8446°N')
    expect(wrapper.text()).toContain('70.6483°W, 33.4489°S')

    await input.trigger('keydown.enter')
    expect((input.element as HTMLInputElement).value).toBe('Făgăraș')
    expect(mapStore.flyToTarget).toMatchObject({ center: [24.9736, 45.8446], zoom: 12 })
    expect(wrapper.text()).not.toContain('West Point, Chile')

    await input.trigger('focus')
    expect(wrapper.text()).toContain('West Point, Chile')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain('West Point, Chile')

    await input.trigger('focus')
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain('West Point, Chile')

    await wrapper.find('button[title="Clear search"]').trigger('click')
    expect((input.element as HTMLInputElement).value).toBe('')

    wrapper.unmount()
  })

  it('toggles 2D/3D view mode and enables Swipe Compare only with at least two layers', async () => {
    const wrapper = mountComponent()
    const mapStore = useMapStore()

    const btn2D = wrapper.findAll('button').find((b) => b.text().trim() === '2D')!
    const btn3D = wrapper.findAll('button').find((b) => b.text().trim() === '3D')!
    const swipeBtn = wrapper.find('button[title="Compare two satellite layers side-by-side"]')

    await btn3D.trigger('click')
    expect(mapStore.is3D).toBe(true)
    await btn3D.trigger('click')
    expect(mapStore.is3D).toBe(true)

    await btn2D.trigger('click')
    expect(mapStore.is3D).toBe(false)

    expect(swipeBtn.attributes('disabled')).toBeDefined()

    mapStore.setResultLayers([
      {
        key: 'sentinel2_rgb',
        label: 'RGB',
        sensor: 'S2',
        description: 'RGB',
        url: 'https://example.com/rgb.png',
        bounds: [
          [24.9, 46.0],
          [25.1, 46.0],
          [25.1, 45.8],
          [24.9, 45.8],
        ],
        legendColors: ['#000', '#fff'],
        legendLabels: ['0', '1'],
      },
      {
        key: 'cost_surface',
        label: 'Cost',
        sensor: 'Composite',
        description: 'Cost',
        url: 'https://example.com/cost.png',
        bounds: [
          [24.9, 46.0],
          [25.1, 46.0],
          [25.1, 45.8],
          [24.9, 45.8],
        ],
        legendColors: ['#000', '#fff'],
        legendLabels: ['0', '1'],
      },
    ])
    await wrapper.vm.$nextTick()

    expect(swipeBtn.attributes('disabled')).toBeUndefined()
    await swipeBtn.trigger('click')
    expect(mapStore.swipeEnabled).toBe(true)

    wrapper.unmount()
  })

  it('displays mock simulator status in mock mode and checks live backend health in API mode', async () => {
    const mockWrapper = mountComponent()
    expect(mockWrapper.text()).toContain('DEMO SIM')
    expect(checkBackendHealthMock).not.toHaveBeenCalled()
    mockWrapper.unmount()

    apiMockState.isMockMode = false
    checkBackendHealthMock.mockResolvedValueOnce('online').mockResolvedValueOnce('offline')

    const liveWrapper = mountComponent()
    await flushPromises()

    expect(checkBackendHealthMock).toHaveBeenCalledTimes(1)
    expect(liveWrapper.text()).toContain('API LIVE')

    const statusBtn = liveWrapper.find(
      'button[title="Connected to FastAPI backend — click to re-check"]'
    )
    await statusBtn.trigger('click')
    await flushPromises()

    expect(checkBackendHealthMock).toHaveBeenCalledTimes(2)
    expect(liveWrapper.text()).toContain('API OFFLINE')

    liveWrapper.unmount()
  })
})