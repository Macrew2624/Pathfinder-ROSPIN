<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Mountain } from 'lucide-vue-next'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import { echarts, type EChartsInstance } from '@/utils/echarts'

const mapStore = useMapStore()
const missionStore = useMissionStore()

const chartEl = ref<HTMLDivElement | null>(null)
let chart: EChartsInstance | null = null
let resizeObserver: ResizeObserver | null = null

const hasProfile = computed(
  () => (missionStore.activeRoute?.profile.length ?? 0) > 0
)

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim().replace('#', '')
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean

  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return `rgba(6, 182, 212, ${alpha})`
  }
  const r = parseInt(expanded.slice(0, 2), 16)
  const g = parseInt(expanded.slice(2, 4), 16)
  const b = parseInt(expanded.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function renderChart() {
  if (!chart) return
  const route = missionStore.activeRoute
  if (!route || !route.profile.length) {
    chart.clear()
    return
  }

  const profile = route.profile
  const xLabels = profile.map((p) => (p.dist_m / 1000).toFixed(2))
  const elevations = profile.map((p) => p.elevation_m)
  const slopes = profile.map((p) => p.slope_deg)
  const minElev = Math.floor(Math.min(...elevations) / 20) * 20 - 20
  const routeColor = route.color || '#06B6D4'
  const slopeColor = '#F43F5E'

  chart.setOption(
    {
      backgroundColor: 'transparent',
      color: [routeColor, slopeColor],
      animationDuration: 400,
      grid: { top: 34, right: 56, bottom: 26, left: 52 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(13, 19, 31, 0.94)',
        borderColor: hexToRgba(routeColor, 0.55),
        borderWidth: 1,
        textStyle: {
          color: '#F8FAFC',
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: 11,
        },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          const idx = (list[0] as { dataIndex?: number } | undefined)?.dataIndex
          if (idx === undefined || !profile[idx]) return ''
          const s = profile[idx]
          return `
            <div style="min-width:165px;line-height:1.6">
              <div style="color:#94A3B8;margin-bottom:4px;border-bottom:1px solid rgba(148,163,184,0.18);padding-bottom:3px">
                Dist: <b style="color:#F8FAFC">${(s.dist_m / 1000).toFixed(2)} km</b>
              </div>
              <div>Elevation: <b style="color:${escapeHtml(routeColor)}">${s.elevation_m.toFixed(1)} m</b></div>
              <div>Slope: <b style="color:#FB7185">${s.slope_deg.toFixed(1)}°</b></div>
              <div>Land Cover: <b style="color:#34D399">${escapeHtml(s.land_cover)}</b></div>
            </div>
          `
        },
      },
      legend: {
        top: 0,
        left: 'center',
        textStyle: { color: '#94A3B8', fontSize: 11, fontFamily: 'Inter, sans-serif' },
        itemWidth: 12,
        itemHeight: 8,
      },
      xAxis: {
        type: 'category',
        data: xLabels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: {
          color: '#94A3B8',
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: 10,
          formatter: (value: string) => `${Number(value).toFixed(1)} km`,
        },
      },
      yAxis: [
        {
          type: 'value',
          name: 'Elev (m)',
          min: minElev,
          nameTextStyle: { color: '#64748B', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94A3B8', fontFamily: 'JetBrains Mono, monospace', fontSize: 10 },
        },
        {
          type: 'value',
          name: 'Slope (°)',
          min: 0,
          nameTextStyle: { color: '#64748B', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
          splitLine: { show: false },
          axisLabel: { color: '#FB7185', fontFamily: 'JetBrains Mono, monospace', fontSize: 10 },
        },
      ],
      series: [
        {
          name: 'Elevation (m)',
          type: 'line',
          yAxisIndex: 0,
          smooth: 0.25,
          showSymbol: false,
          itemStyle: { color: routeColor },
          lineStyle: { color: routeColor, width: 2.5 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: hexToRgba(routeColor, 0.34) },
              { offset: 1, color: hexToRgba(routeColor, 0.02) },
            ]),
          },
          data: elevations,
        },
        {
          name: 'Slope (°)',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.2,
          showSymbol: false,
          itemStyle: { color: slopeColor },
          lineStyle: { color: slopeColor, width: 1.5, type: 'dashed' },
          data: slopes,
        },
      ],
    },
    true
  )
}

onMounted(() => {
  if (!chartEl.value) return
  chart = echarts.init(chartEl.value)

  chart.on('updateAxisPointer', (event: unknown) => {
    const info = (event as { axesInfo?: Array<{ value?: number }> })?.axesInfo?.[0]
    const idx = info?.value
    const profile = missionStore.activeRoute?.profile
    if (typeof idx === 'number' && profile && profile[idx]) {
      mapStore.setHoveredSample(profile[idx])
    }
  })

  chart.on('globalout', () => {
    mapStore.setHoveredSample(null)
  })

  resizeObserver = new ResizeObserver(() => {
    chart?.resize()
  })
  resizeObserver.observe(chartEl.value)

  renderChart()
})

watch(
  () => missionStore.activeRoute,
  async () => {
    mapStore.setHoveredSample(null)
    await nextTick()
    chart?.resize()
    renderChart()
  }
)

onBeforeUnmount(() => {
  mapStore.setHoveredSample(null)
  resizeObserver?.disconnect()
  chart?.dispose()
})
</script>

<template>
  <div class="w-full h-full flex flex-col p-3">
    <div
      v-if="!hasProfile"
      class="w-full h-full flex flex-col items-center justify-center text-center gap-1.5 text-slate-400"
    >
      <Mountain class="w-5 h-5 text-slate-500" />
      <p class="text-xs font-medium text-slate-300">No elevation profile available</p>
      <p class="text-[11px] text-slate-500 max-w-sm">
        Elevation and slope samples along the corridor will display here once DEM sampling is returned.
      </p>
    </div>

    <div v-show="hasProfile" ref="chartEl" class="w-full flex-1 min-h-[180px]" />
  </div>
</template>