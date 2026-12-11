import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import AoiStep from './AoiStep.vue'

describe('AoiStep', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)

    const missionStore = useMissionStore()
    missionStore.bbox = [24.9, 45.8, 25.1, 46.0]
    missionStore.start = [24.94, 45.84]
    missionStore.end = [25.06, 45.96]
    missionStore.resolution = 20
    missionStore.cloudCover = 30
  })

  function mountComponent() {
    return mount(AoiStep, {
      global: { plugins: [pinia] },
    })
  }

  it('toggles map interaction modes and displays the contextual hint text', async () => {
    const wrapper = mountComponent()
    const mapStore = useMapStore()

    const drawBtn = wrapper.findAll('button').find((b) => b.text().includes('Draw BBOX'))!
    const startBtn = wrapper.findAll('button').find((b) => b.text().includes('Start (A)'))!
    const endBtn = wrapper.findAll('button').find((b) => b.text().includes('End (B)'))!

    expect(wrapper.text()).not.toContain('Click two opposite corners')

    await drawBtn.trigger('click')
    expect(mapStore.interactionMode).toBe('draw_bbox')
    expect(wrapper.text()).toContain('Click two opposite corners on the map')

    await startBtn.trigger('click')
    expect(mapStore.interactionMode).toBe('pick_start')
    expect(wrapper.text()).toContain('Click inside the BBOX to set Start point (A).')

    await endBtn.trigger('click')
    expect(mapStore.interactionMode).toBe('pick_end')
    expect(wrapper.text()).toContain('Click inside the BBOX to set End point (B).')

    await endBtn.trigger('click')
    expect(mapStore.interactionMode).toBe('pan')
  })

  it('triggers autoFrameBbox and disables the button when an endpoint is missing', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()
    const spy = vi.spyOn(missionStore, 'autoFrameBbox')

    const autoFrameBtn = wrapper.findAll('button').find((b) => b.text().includes('Auto-Frame BBOX'))!
    expect(autoFrameBtn.attributes('disabled')).toBeUndefined()

    await autoFrameBtn.trigger('click')
    expect(spy).toHaveBeenCalledTimes(1)

    missionStore.end = null
    await wrapper.vm.$nextTick()
    expect(autoFrameBtn.attributes('disabled')).toBeDefined()
  })

  it('clamps, rounds, and reverts endpoint and BBOX numeric inputs on change', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()
    const inputs = wrapper.findAll('input[type="number"]')

    expect(inputs).toHaveLength(8)

    const startLon = inputs[0]!
    const startLat = inputs[1]!
    const endLon = inputs[2]!
    const bboxWest = inputs[4]!
    const bboxNorth = inputs[7]!

    ;(startLon.element as HTMLInputElement).value = '24.9512349'
    await startLon.trigger('change')
    expect(missionStore.start?.[0]).toBe(24.95123)

    ;(startLat.element as HTMLInputElement).value = '120'
    await startLat.trigger('change')
    expect(missionStore.start?.[1]).toBe(90)
    expect((startLat.element as HTMLInputElement).value).toBe('90')

    ;(endLon.element as HTMLInputElement).value = ''
    await endLon.trigger('change')
    expect(missionStore.end?.[0]).toBe(25.06)
    expect((endLon.element as HTMLInputElement).value).toBe('25.06')

    ;(bboxWest.element as HTMLInputElement).value = '-200'
    await bboxWest.trigger('change')
    expect(missionStore.bbox?.[0]).toBe(-180)

    ;(bboxNorth.element as HTMLInputElement).value = ''
    await bboxNorth.trigger('change')
    expect(missionStore.bbox?.[3]).toBe(46)
    expect((bboxNorth.element as HTMLInputElement).value).toBe('46')
  })

  it('renders live UTM raster estimate, soft warnings, and hard-limit auto-fit action', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()

    expect(wrapper.text()).toContain('EPSG:32635')
    expect(wrapper.text()).not.toContain('Large raster')

    missionStore.resolution = 10
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Large raster')

    missionStore.resolution = 5
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('2500 px')

    const autoFitBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Auto-fit resolution'))!
    expect(autoFitBtn).toBeDefined()

    await autoFitBtn.trigger('click')
    expect(missionStore.resolution).toBe(20)
    expect(missionStore.validation.isValid).toBe(true)
  })
})