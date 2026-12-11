<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Activity, TrendingDown } from 'lucide-vue-next'
import { useMissionStore } from '@/stores/useMissionStore'
import { echarts, type EChartsInstance } from '@/utils/echarts'

const missionStore = useMissionStore()
const chartEl = ref<HTMLDivElement | null>(null)
let chart: EChartsInstance | null = null
let resizeObserver: ResizeObserver | null = null

const convergence = computed(() => missionStore.results?.convergence ?? [])
const hasData = computed(() => convergence.value.length > 0)

const stats = computed(() => {
  const pts = convergence.value
  if (!pts.length) {
    return { initial: 0, final: 0, deltaPct: 0, deltaLabel: '0.0%', iterations: 0 }
  }
  const first = pts[0]!.best_cost
  const last = pts[pts.length - 1]!.best_cost
  const deltaPct = first > 0 ? ((last - first) / first) * 100 : 0
  const sign = deltaPct > 0 ? '+' : ''
  return {
    initial: first,
    final: last,
    deltaPct,
    deltaLabel: `${sign}${deltaPct.toFixed(1)}%`,
    iterations: pts.length,
  }
})

function renderChart() {
  if (!chart) return
  const pts = convergence.value
  if (!pts.length) {
    chart.clear()
    return
  }

  chart.setOption(
    {
      backgroundColor: 'transparent',
      color: ['#06B6D4', '#94A3B8'],
      animationDuration: 450,
      grid: { top: 30, right: 20, bottom: 26, left: 52 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(13, 19, 31, 0.94)',
        borderColor: 'rgba(6, 182, 212, 0.45)',
        borderWidth: 1,
        textStyle: { color: '#F8FAFC', fontFamily: 'JetBrains Mono, monospace', fontSize: 11 },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          const idx = (list[0] as { dataIndex?: number } | undefined)?.dataIndex
          if (idx === undefined || !pts[idx]) return ''
          const p = pts[idx]
          return `
            <div style="min-width:165px;line-height:1.6">
              <div style="color:#94A3B8;margin-bottom:4px;border-bottom:1px solid rgba(148,163,184,0.18);padding-bottom:3px">
                Iteration <b style="color:#F8FAFC">#${p.iteration}</b>
              </div>
              <div>Best Fitness: <b style="color:#22D3EE">${p.best_cost.toFixed(2)}</b></div>
              <div>Population Mean: <b style="color:#CBD5E1">${p.avg_cost.toFixed(2)}</b></div>
            </div>
          `
        },
      },
      legend: {
        top: 0,
        right: 16,
        textStyle: { color: '#94A3B8', fontSize: 11, fontFamily: 'Inter, sans-serif' },
      },
      xAxis: {
        type: 'category',
        data: pts.map((p) => p.iteration),
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94A3B8', fontFamily: 'JetBrains Mono, monospace', fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        name: 'Fitness Cost',
        scale: true,
        nameTextStyle: { color: '#64748B', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
        splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
        axisLabel: { color: '#94A3B8', fontFamily: 'JetBrains Mono, monospace', fontSize: 10 },
      },
      series: [
        {
          name: 'Best Fitness',
          type: 'line',
          smooth: 0.2,
          showSymbol: false,
          itemStyle: { color: '#06B6D4' },
          lineStyle: { color: '#06B6D4', width: 2.5 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(6, 182, 212, 0.25)' },
              { offset: 1, color: 'rgba(6, 182, 212, 0.01)' },
            ]),
          },
          data: pts.map((p) => p.best_cost),
        },
        {
          name: 'Population Mean',
          type: 'line',
          smooth: 0.2,
          showSymbol: false,
          itemStyle: { color: '#94A3B8' },
          lineStyle: { color: '#94A3B8', width: 1.5, type: 'dotted' },
          data: pts.map((p) => p.avg_cost),
        },
      ],
    },
    true
  )
}

onMounted(() => {
  if (!chartEl.value) return
  chart = echarts.init(chartEl.value)
  resizeObserver = new ResizeObserver(() => chart?.resize())
  resizeObserver.observe(chartEl.value)
  renderChart()
})

watch(convergence, async () => {
  await nextTick()
  chart?.resize()
  renderChart()
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  chart?.dispose()
})
</script>

<template>
  <div class="w-full h-full p-3 overflow-y-auto lg:overflow-hidden">
    <div
      v-if="!hasData"
      class="w-full h-full flex flex-col items-center justify-center text-center gap-1.5 text-slate-400"
    >
      <Activity class="w-5 h-5 text-slate-500" />
      <p class="text-xs font-medium text-slate-300">No convergence history available</p>
      <p class="text-[11px] text-slate-500 max-w-sm">
        Iteration telemetry will appear here when the backend optimizer logs per-iteration fitness scores.
      </p>
    </div>

    <div v-show="hasData" class="grid grid-cols-1 lg:grid-cols-4 gap-3 h-full">
      <div ref="chartEl" class="lg:col-span-3 w-full h-full min-h-[175px]" />

      <div class="lg:col-span-1 flex lg:flex-col justify-center gap-2">
        <div class="flex-1 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
          <span class="text-[10px] font-mono uppercase text-slate-400">Initial Cost</span>
          <div class="text-sm font-mono font-semibold text-slate-200 tabular-nums mt-0.5">
            {{ stats.initial.toFixed(1) }}
          </div>
        </div>

        <div class="flex-1 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
          <span class="text-[10px] font-mono uppercase text-slate-400">Converged Best</span>
          <div class="text-sm font-mono font-semibold text-cyan-300 tabular-nums mt-0.5">
            {{ stats.final.toFixed(1) }}
          </div>
        </div>

        <div
          class="flex-1 p-2.5 rounded-xl border"
          :class="
            stats.deltaPct <= 0
              ? 'bg-emerald-500/10 border-emerald-500/25'
              : 'bg-amber-500/10 border-amber-500/25'
          "
        >
          <div
            class="flex items-center justify-between text-[10px] font-mono uppercase"
            :class="stats.deltaPct <= 0 ? 'text-emerald-300' : 'text-amber-300'"
          >
            <span>Cost Delta</span>
            <TrendingDown class="w-3.5 h-3.5" />
          </div>
          <div
            class="text-sm font-mono font-bold tabular-nums mt-0.5"
            :class="stats.deltaPct <= 0 ? 'text-emerald-300' : 'text-amber-300'"
          >
            {{ stats.deltaLabel }}
            <span
              class="text-[10px] font-normal"
              :class="stats.deltaPct <= 0 ? 'text-emerald-400/80' : 'text-amber-400/80'"
            >
              ({{ stats.iterations }} iter)
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>