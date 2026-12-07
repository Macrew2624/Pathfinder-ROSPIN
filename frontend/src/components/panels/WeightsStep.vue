<script setup lang="ts">
import { computed } from 'vue'
import { AlertTriangle, Cpu, RotateCcw, Sliders } from 'lucide-vue-next'
import { useMissionStore } from '@/stores/useMissionStore'
import { IS_MOCK_MODE } from '@/services/api'
import type { OptimizationAlgorithm, OptimizationWeights } from '@/types/mission'

const missionStore = useMissionStore()

const algorithms: Array<{ id: OptimizationAlgorithm; name: string; desc: string }> = [
  { id: 'aco', name: 'Ant Colony (ACO)', desc: 'Pheromone path search on cost grid' },
  { id: 'ga', name: 'Genetic Algorithm', desc: 'Evolutionary polyline mutation' },
  { id: 'sa', name: 'Simulated Annealing', desc: 'Global escape from local valleys' },
  { id: 'pso', name: 'Particle Swarm (PSO)', desc: 'Continuous waypoint optimization' },
]

const rawTotalWeight = computed(() => {
  const w = missionStore.weights
  return w.slope + w.vegetation + w.water + w.length
})

const isAllZero = computed(() => rawTotalWeight.value <= 0)

/** Largest-remainder normalization so displayed percentages always sum to exactly 100%. */
const normalized = computed<Record<keyof OptimizationWeights, number>>(() => {
  const keys: Array<keyof OptimizationWeights> = ['slope', 'vegetation', 'water', 'length']
  const total = rawTotalWeight.value
  if (total <= 0) {
    return { slope: 0, vegetation: 0, water: 0, length: 0 }
  }

  const exact = keys.map((key) => {
    const pct = (missionStore.weights[key] / total) * 100
    const floor = Math.floor(pct)
    return { key, floor, remainder: pct - floor }
  })

  const remaining = 100 - exact.reduce((acc, item) => acc + item.floor, 0)
  const byRemainder = [...exact].sort((a, b) => b.remainder - a.remainder)
  for (let i = 0; i < remaining; i++) {
    byRemainder[i]!.floor += 1
  }

  const result: Record<keyof OptimizationWeights, number> = {
    slope: 0,
    vegetation: 0,
    water: 0,
    length: 0,
  }
  for (const item of exact) {
    result[item.key] = item.floor
  }
  return result
})
</script>

<template>
  <div class="space-y-4">
    <p v-if="!IS_MOCK_MODE" class="rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-[10px] leading-relaxed text-amber-200/80">
      Connected backend currently runs A* only. The slope weight is applied; the other optimizer and cost controls are demo-only.
    </p>
    <!-- Metaheuristic Algorithm -->
    <div class="space-y-2">
      <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
        <Cpu class="w-3.5 h-3.5 text-cyan-400" />
        Metaheuristic Engine
      </span>
      <div class="grid grid-cols-2 gap-1.5">
        <button
          v-for="alg in algorithms"
          :key="alg.id"
          type="button"
          class="p-2.5 rounded-xl border text-left transition-all"
          :class="
            missionStore.algorithm === alg.id
              ? 'bg-cyan-500/15 border-cyan-400 text-slate-50'
              : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
          "
          @click="missionStore.algorithm = alg.id"
        >
          <div class="text-xs font-semibold leading-tight">{{ alg.name }}</div>
          <div class="text-[10px] text-slate-400 mt-0.5 leading-snug">{{ alg.desc }}</div>
        </button>
      </div>
    </div>

    <!-- Weight Distribution Bar -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Sliders class="w-3.5 h-3.5 text-cyan-400" />
          Multi-Criteria Cost Weights
        </span>
        <button
          type="button"
          class="text-[11px] text-slate-400 hover:text-cyan-300 flex items-center gap-1 transition-colors cursor-pointer"
          @click="missionStore.resetWeights()"
        >
          <RotateCcw class="w-3 h-3" />
          Reset
        </button>
      </div>

      <div class="h-2 w-full rounded-full overflow-hidden flex bg-slate-800">
        <div class="bg-rose-500 transition-all duration-200" :style="{ width: `${normalized.slope}%` }" />
        <div class="bg-emerald-500 transition-all duration-200" :style="{ width: `${normalized.vegetation}%` }" />
        <div class="bg-blue-500 transition-all duration-200" :style="{ width: `${normalized.water}%` }" />
        <div class="bg-amber-400 transition-all duration-200" :style="{ width: `${normalized.length}%` }" />
      </div>

      <div
        v-if="isAllZero"
        class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200"
      >
        <div class="flex items-center gap-2">
          <AlertTriangle class="w-3.5 h-3.5 shrink-0 text-amber-400" />
          <span>All weights are 0%. Raise at least one criterion or reset defaults.</span>
        </div>
        <button
          type="button"
          class="px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 font-medium shrink-0 cursor-pointer"
          @click="missionStore.resetWeights()"
        >
          Reset
        </button>
      </div>
    </div>

    <!-- Individual Sliders -->
    <div class="space-y-3">
      <div class="p-2.5 rounded-xl bg-slate-900/65 border border-slate-800 space-y-1.5">
        <div class="flex items-center justify-between text-xs">
          <span class="flex items-center gap-2 text-slate-200">
            <span class="w-2 h-2 rounded-full bg-rose-500" />
            Terrain Slope (DEM)
          </span>
          <span class="font-mono text-rose-300 tabular-nums">{{ normalized.slope }}%</span>
        </div>
        <input v-model.number="missionStore.weights.slope" type="range" min="0" max="100" class="w-full" />
      </div>

      <div class="p-2.5 rounded-xl bg-slate-900/65 border border-slate-800 space-y-1.5">
        <div class="flex items-center justify-between text-xs">
          <span class="flex items-center gap-2 text-slate-200">
            <span class="w-2 h-2 rounded-full bg-emerald-500" />
            Forest / Canopy (NDVI)
          </span>
          <span class="font-mono text-emerald-300 tabular-nums">{{ normalized.vegetation }}%</span>
        </div>
        <input v-model.number="missionStore.weights.vegetation" type="range" min="0" max="100" class="w-full" />
      </div>

      <div class="p-2.5 rounded-xl bg-slate-900/65 border border-slate-800 space-y-1.5">
        <div class="flex items-center justify-between text-xs">
          <span class="flex items-center gap-2 text-slate-200">
            <span class="w-2 h-2 rounded-full bg-blue-500" />
            Water & Wetlands (SAR/SCL)
          </span>
          <span class="font-mono text-blue-300 tabular-nums">{{ normalized.water }}%</span>
        </div>
        <input v-model.number="missionStore.weights.water" type="range" min="0" max="100" class="w-full" />
      </div>

      <div class="p-2.5 rounded-xl bg-slate-900/65 border border-slate-800 space-y-1.5">
        <div class="flex items-center justify-between text-xs">
          <span class="flex items-center gap-2 text-slate-200">
            <span class="w-2 h-2 rounded-full bg-amber-400" />
            Route Length Priority
          </span>
          <span class="font-mono text-amber-300 tabular-nums">{{ normalized.length }}%</span>
        </div>
        <input v-model.number="missionStore.weights.length" type="range" min="0" max="100" class="w-full" />
      </div>
    </div>
  </div>
</template>
