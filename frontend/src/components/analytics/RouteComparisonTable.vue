<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircle2, GitCompare } from 'lucide-vue-next'
import { useMissionStore } from '@/stores/useMissionStore'
import type { RouteMetrics } from '@/types/mission'

const missionStore = useMissionStore()
const routes = computed(() => missionStore.results?.routes ?? [])

const best = computed(() => {
  const list = routes.value
  if (list.length <= 1) return null
  return {
    length: Math.min(...list.map((r) => r.metrics.length_km)),
    gain: Math.min(...list.map((r) => r.metrics.elevation_gain_m)),
    maxSlope: Math.min(...list.map((r) => r.metrics.max_slope_deg)),
    forest: Math.min(...list.map((r) => r.metrics.forest_overlap_pct)),
    cost: Math.min(...list.map((r) => r.metrics.cost_score)),
  }
})

function formatDetourPct(metrics: RouteMetrics): string | null {
  if (!Number.isFinite(metrics.straight_line_km) || metrics.straight_line_km <= 0) return null
  const pct = ((metrics.length_km - metrics.straight_line_km) / metrics.straight_line_km) * 100
  if (pct < 0.5) return 'direct'
  return `+${Math.round(pct)}% vs direct`
}
</script>

<template>
  <div class="w-full h-full overflow-auto p-3">
    <div
      v-if="!routes.length"
      class="w-full h-full flex flex-col items-center justify-center text-center gap-1.5 text-slate-400"
    >
      <GitCompare class="w-5 h-5 text-slate-500" />
      <p class="text-xs font-medium text-slate-300">No corridor candidates returned</p>
      <p class="text-[11px] text-slate-500">
        Run Pathfinder to compare Pareto-optimal corridor alternatives.
      </p>
    </div>

    <table v-else class="w-full text-left border-collapse">
      <thead class="sticky top-0 z-10 bg-[#0d131f]/95 backdrop-blur-sm">
        <tr class="text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-slate-700/60">
          <th class="py-2 px-3">Corridor Candidate</th>
          <th class="py-2 px-3 text-right">Length</th>
          <th class="py-2 px-3 text-right">Elev. Gain</th>
          <th class="py-2 px-3 text-right">Max / Avg Slope</th>
          <th class="py-2 px-3 text-right">Forest Overlap</th>
          <th class="py-2 px-3 text-right">Cost Score</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-800/70">
        <tr
          v-for="route in routes"
          :key="route.id"
          role="button"
          tabindex="0"
          :aria-selected="missionStore.activeRoute?.id === route.id"
          class="transition-colors cursor-pointer focus:outline-none focus-visible:bg-cyan-500/15"
          :class="
            missionStore.activeRoute?.id === route.id
              ? 'bg-cyan-500/12 border-l-2 border-l-cyan-400'
              : 'hover:bg-slate-800/45 border-l-2 border-l-transparent'
          "
          @click="missionStore.selectRoute(route.id)"
          @keydown.enter.prevent="missionStore.selectRoute(route.id)"
          @keydown.space.prevent="missionStore.selectRoute(route.id)"
        >
          <td class="py-2.5 px-3">
            <div class="flex items-center gap-2.5">
              <span
                class="w-3 h-3 rounded-full shrink-0 shadow-sm"
                :style="{ backgroundColor: route.color }"
              />
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold text-slate-100">{{ route.name }}</span>
                <span
                  class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-300 border border-slate-700/70"
                >
                  {{ route.tag }}
                </span>
                <CheckCircle2
                  v-if="missionStore.activeRoute?.id === route.id"
                  class="w-3.5 h-3.5 text-cyan-400"
                />
              </div>
            </div>
          </td>

          <td class="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
            <div
              :class="
                best && route.metrics.length_km === best.length
                  ? 'text-emerald-300 font-semibold'
                  : 'text-slate-200'
              "
            >
              {{ route.metrics.length_km.toFixed(2) }} km
            </div>
            <div
              v-if="formatDetourPct(route.metrics)"
              class="text-[10px] text-slate-500"
            >
              {{ formatDetourPct(route.metrics) }}
            </div>
          </td>

          <td class="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
            <span
              :class="
                best && route.metrics.elevation_gain_m === best.gain
                  ? 'text-emerald-300 font-semibold'
                  : 'text-slate-200'
              "
            >
              +{{ route.metrics.elevation_gain_m }} m
            </span>
          </td>

          <td class="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
            <span
              :class="
                best && route.metrics.max_slope_deg === best.maxSlope
                  ? 'text-emerald-300 font-semibold'
                  : 'text-slate-200'
              "
            >
              {{ route.metrics.max_slope_deg.toFixed(1) }}°
            </span>
            <span class="text-slate-500"> / {{ route.metrics.avg_slope_deg.toFixed(1) }}°</span>
          </td>

          <td class="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
            <span
              :class="
                best && route.metrics.forest_overlap_pct === best.forest
                  ? 'text-emerald-300 font-semibold'
                  : 'text-slate-200'
              "
            >
              {{ route.metrics.forest_overlap_pct }}%
            </span>
          </td>

          <td class="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
            <span
              class="px-2 py-0.5 rounded-md"
              :class="
                best && route.metrics.cost_score === best.cost
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold'
                  : 'text-slate-200'
              "
            >
              {{ route.metrics.cost_score.toFixed(1) }}
            </span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>