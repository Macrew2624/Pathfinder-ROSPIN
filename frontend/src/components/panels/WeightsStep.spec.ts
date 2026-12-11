import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useMissionStore } from '@/stores/useMissionStore'
import WeightsStep from './WeightsStep.vue'

describe('WeightsStep', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  function mountComponent() {
    return mount(WeightsStep, {
      global: { plugins: [pinia] },
    })
  }

  it('switches the active metaheuristic algorithm when clicking algorithm cards', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()

    expect(missionStore.algorithm).toBe('aco')

    const psoBtn = wrapper.findAll('button').find((b) => b.text().includes('Particle Swarm (PSO)'))!
    await psoBtn.trigger('click')
    expect(missionStore.algorithm).toBe('pso')

    const gaBtn = wrapper.findAll('button').find((b) => b.text().includes('Genetic Algorithm'))!
    await gaBtn.trigger('click')
    expect(missionStore.algorithm).toBe('ga')
  })

  it('normalizes slider weights with largest-remainder rounding so percentages sum to 100%', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()

    missionStore.weights = { slope: 1, vegetation: 1, water: 1, length: 0 }
    await wrapper.vm.$nextTick()

    const badges = wrapper.findAll('span.font-mono.tabular-nums')
    const values = badges.map((el) => Number.parseInt(el.text(), 10))

    expect(values).toEqual([34, 33, 33, 0])
    expect(values.reduce((acc, v) => acc + v, 0)).toBe(100)
  })

  it('updates weights via sliders, warns when all weights are zero, and resets to defaults', async () => {
    const wrapper = mountComponent()
    const missionStore = useMissionStore()

    const sliders = wrapper.findAll('input[type="range"]')
    expect(sliders).toHaveLength(4)

    for (const slider of sliders) {
      await slider.setValue('0')
    }

    expect(missionStore.weights).toEqual({ slope: 0, vegetation: 0, water: 0, length: 0 })
    expect(wrapper.text()).toContain('All weights are 0%')

    const resetButtons = wrapper.findAll('button').filter((b) => b.text().includes('Reset'))
    expect(resetButtons.length).toBe(2)

    await resetButtons[1]!.trigger('click')
    expect(missionStore.weights).toEqual({ slope: 40, vegetation: 25, water: 20, length: 15 })
    expect(wrapper.text()).not.toContain('All weights are 0%')
  })
})