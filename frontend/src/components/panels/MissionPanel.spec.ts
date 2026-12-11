import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import MissionPanel from './MissionPanel.vue'

describe('MissionPanel', () => {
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
    return mount(MissionPanel, {
      global: { plugins: [pinia] },
    })
  }

  it('collapses and re-opens the mission panel sidebar', async () => {
    const wrapper = mountComponent()
    const mapStore = useMapStore()

    expect(mapStore.isMissionPanelOpen).toBe(true)
    expect(wrapper.find('button[title="Open Mission Control"]').exists()).toBe(false)

    await wrapper.find('button[title="Collapse panel"]').trigger('click')
    expect(mapStore.isMissionPanelOpen).toBe(false)
    expect(wrapper.find('aside').attributes('aria-hidden')).toBe('true')

    const reopenBtn = wrapper.find('button[title="Open Mission Control"]')
    expect(reopenBtn.exists()).toBe(true)

    await reopenBtn.trigger('click')
    expect(mapStore.isMissionPanelOpen).toBe(true)
    expect(wrapper.find('aside').attributes('aria-hidden')).toBe('false')
  })

  it('switches between AOI, Satellite, and Optimizer tabs', async () => {
    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('Route Endpoints (WGS84)')

    const satelliteTab = wrapper.findAll('button').find((b) => b.text().includes('Satellite'))!
    await satelliteTab.trigger('click')
    expect(wrapper.text()).toContain('Imagery Window')

    const optimizerTab = wrapper.findAll('button').find((b) => b.text().includes('Optimizer'))!
    await optimizerTab.trigger('click')
    expect(wrapper.text()).toContain('Metaheuristic Engine')
  })

  it('displays error indicators and jumps to the first tab with a validation error', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()

    const optimizerTab = wrapper.findAll('button').find((b) => b.text().includes('Optimizer'))!
    await optimizerTab.trigger('click')
    expect(wrapper.text()).toContain('Metaheuristic Engine')

    missionStore.fromDate = '2027-01-01'
    missionStore.toDate = '2026-01-01'
    await wrapper.vm.$nextTick()

    expect(wrapper.findAll('span[title="Validation issue in this step"]')).toHaveLength(1)

    const fixBtn = wrapper.findAll('button').find((b) => b.text().includes('Fix highlighted errors'))!
    await fixBtn.trigger('click')
    expect(wrapper.text()).toContain('Imagery Window')

    missionStore.bbox = null
    await wrapper.vm.$nextTick()
    await fixBtn.trigger('click')
    expect(wrapper.text()).toContain('Route Endpoints (WGS84)')
  })

  it('runs the mission when valid and disables CTA while invalid or running', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()
    const runSpy = vi.spyOn(missionStore, 'runMission').mockResolvedValue()

    expect(wrapper.text()).toContain('Inputs valid · Ready')
    expect(wrapper.text()).toContain('aco · 20m')

    const runBtn = wrapper.findAll('button').find((b) => b.text().includes('Run Pathfinder'))!
    expect(runBtn.attributes('disabled')).toBeUndefined()

    await runBtn.trigger('click')
    expect(runSpy).toHaveBeenCalledTimes(1)

    missionStore.jobStatus = 'optimizing'
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Optimizing Corridor...')
    expect(runBtn.attributes('disabled')).toBeDefined()

    missionStore.jobStatus = 'idle'
    missionStore.resolution = 0
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('aco · —')
    expect(runBtn.attributes('disabled')).toBeDefined()
  })
})