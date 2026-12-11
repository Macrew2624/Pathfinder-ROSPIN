import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useMissionStore } from '@/stores/useMissionStore'
import SatelliteStep from './SatelliteStep.vue'

describe('SatelliteStep', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-11T12:00:00.000Z'))

    pinia = createPinia()
    setActivePinia(pinia)

    const missionStore = useMissionStore()
    missionStore.bbox = [24.9, 45.8, 25.1, 46.0]
    missionStore.start = [24.94, 45.84]
    missionStore.end = [25.06, 45.96]
    missionStore.resolution = 20
    missionStore.cloudCover = 30
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function mountComponent() {
    return mount(SatelliteStep, {
      global: { plugins: [pinia] },
    })
  }

  it('updates imagery date window using quick window buttons and date inputs', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()

    const btn30d = wrapper.findAll('button').find((b) => b.text().trim() === '30d')!
    await btn30d.trigger('click')
    expect(missionStore.fromDate).toBe('2026-11-11')
    expect(missionStore.toDate).toBe('2026-12-11')

    const dateInputs = wrapper.findAll('input[type="date"]')
    expect(dateInputs).toHaveLength(2)

    await dateInputs[0]!.setValue('2026-12-20')
    expect(missionStore.fromDate).toBe('2026-12-20')
    expect(wrapper.text()).toContain('Start date must not be after end date.')
  })

  it('updates cloud cover from the range slider', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()

    const slider = wrapper.find('input[type="range"]')
    await slider.setValue('65')

    expect(missionStore.cloudCover).toBe(65)
    expect(wrapper.text()).toContain('65%')
  })

  it('selects resolution presets and normalizes manual numeric input on blur', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()

    const btn100m = wrapper.findAll('button').find((b) => b.text().trim() === '100m')!
    await btn100m.trigger('click')
    expect(missionStore.resolution).toBe(100)

    const numberInput = wrapper.find('input[type="number"]')

    ;(numberInput.element as HTMLInputElement).value = '42.6'
    await numberInput.trigger('input')
    expect(missionStore.resolution).toBe(42.6)

    await numberInput.trigger('blur')
    expect(missionStore.resolution).toBe(43)
    expect((numberInput.element as HTMLInputElement).value).toBe('43')

    ;(numberInput.element as HTMLInputElement).value = '2000'
    await numberInput.trigger('blur')
    expect(missionStore.resolution).toBe(1000)

    ;(numberInput.element as HTMLInputElement).value = ''
    await numberInput.trigger('blur')
    expect(missionStore.resolution).toBe(1000)
    expect((numberInput.element as HTMLInputElement).value).toBe('1000')
  })

  it('shows soft warning and hard-limit auto-fit button for resolution issues', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()

    missionStore.resolution = 10
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Large raster')

    missionStore.resolution = 5
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('2500 px')

    const autoFitBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Auto-fit resolution'))!
    await autoFitBtn.trigger('click')

    expect(missionStore.resolution).toBe(20)
    expect(missionStore.validation.errors.resolution).toBeUndefined()
  })
})