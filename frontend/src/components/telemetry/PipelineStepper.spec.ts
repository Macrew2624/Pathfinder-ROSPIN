import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import PipelineStepper from './PipelineStepper.vue'

describe('PipelineStepper', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-11T12:00:00.000Z'))

    pinia = createPinia()
    setActivePinia(pinia)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function mountComponent() {
    return mount(PipelineStepper, {
      global: { plugins: [pinia] },
    })
  }

  it('stays hidden while idle and renders clamped progress, elapsed clock, and cancel action while running', async () => {
    const missionStore = useMissionStore()
    const cancelSpy = vi.spyOn(missionStore, 'cancelMission')
    const wrapper = mountComponent()

    expect(wrapper.find('[role="status"]').exists()).toBe(false)

    missionStore.startedAt = Date.now()
    missionStore.jobStatus = 'computing_cost'
    missionStore.jobProgress = 142.7
    missionStore.stepLabel = 'Computing multi-criteria cost matrix...'
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[role="status"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Computing multi-criteria cost matrix...')
    expect(wrapper.text()).toContain('100%')
    expect(wrapper.text()).toContain('00:00')

    await vi.advanceTimersByTimeAsync(65_000)
    expect(wrapper.text()).toContain('01:05')

    missionStore.jobProgress = Number.NaN
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('0%')

    await wrapper.find('button[title="Cancel job"]').trigger('click')
    expect(cancelSpy).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })

  it('shows completed toast and auto-dismisses it after 3 seconds or when swipe mode is enabled', async () => {
    const missionStore = useMissionStore()
    const mapStore = useMapStore()
    const wrapper = mountComponent()

    missionStore.startedAt = Date.now() - 4000
    missionStore.jobStatus = 'optimizing'
    missionStore.jobProgress = 80
    await wrapper.vm.$nextTick()

    missionStore.jobStatus = 'completed'
    missionStore.jobProgress = 100
    missionStore.stepLabel = ''
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[role="status"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Optimal corridors ready.')

    await vi.advanceTimersByTimeAsync(3000)
    expect(wrapper.find('[role="status"]').exists()).toBe(false)

    missionStore.jobStatus = 'optimizing'
    await wrapper.vm.$nextTick()
    missionStore.jobStatus = 'completed'
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[role="status"]').exists()).toBe(true)

    mapStore.swipeEnabled = true
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[role="status"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('renders error details, handles retry with validation guard, and dismisses failed status', async () => {
    const missionStore = useMissionStore()
    const runSpy = vi.spyOn(missionStore, 'runMission').mockResolvedValue()
    const cancelSpy = vi.spyOn(missionStore, 'cancelMission')
    const wrapper = mountComponent()

    missionStore.jobStatus = 'failed'
    missionStore.errorMessage = 'CDSE authentication error'
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Pipeline Execution Failed')
    expect(wrapper.text()).toContain('CDSE authentication error')

    const retryBtn = wrapper.findAll('button').find((b) => b.text().includes('Retry'))!
    expect(retryBtn.attributes('disabled')).toBeUndefined()

    await retryBtn.trigger('click')
    expect(runSpy).toHaveBeenCalledTimes(1)

    missionStore.bbox = null
    await wrapper.vm.$nextTick()
    expect(retryBtn.attributes('disabled')).toBeDefined()

    await wrapper.find('button[title="Dismiss error"]').trigger('click')
    expect(cancelSpy).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })
})