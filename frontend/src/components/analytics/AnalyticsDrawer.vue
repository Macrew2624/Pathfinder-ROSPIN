<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Download,
  FileCode2,
  FileJson,
  GitCompare,
  Maximize2,
  Minimize2,
  Mountain,
  Navigation,
} from 'lucide-vue-next'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import {
  downloadGPX,
  downloadGeoJSON,
  downloadReportJSON,
} from '@/utils/exportFormats'
import ConvergenceChart from './ConvergenceChart.vue'
import ElevationChart from './ElevationChart.vue'
import RouteComparisonTable from './RouteComparisonTable.vue'

type AnalyticsTab = 'elevation' | 'comparison' | 'convergence'

const mapStore = useMapStore()
const missionStore = useMissionStore()

const activeTab = ref<AnalyticsTab>('elevation')
const isTall = ref(false)
const showExportMenu = ref(false)
const exportMenuRef = ref<HTMLElement | null>(null)

const hasActiveRoute = computed(() => Boolean(missionStore.activeRoute))
const hasRouteProfile = computed(
  () => (missionStore.activeRoute?.profile.length ?? 0) > 0
)
const hasRequestPayload = computed(() => Boolean(missionStore.requestPayload))

function selectTab(tab: AnalyticsTab) {
  activeTab.value = tab
  showExportMenu.value = false
}

function handleExport(format: 'geojson' | 'gpx' | 'report') {
  const route = missionStore.activeRoute
  if (!route) return
  if (format === 'geojson') {
    downloadGeoJSON(route)
  } else if (format === 'gpx' && route.profile.length > 0) {
    downloadGPX(route)
  } else if (format === 'report' && missionStore.requestPayload) {
    downloadReportJSON(missionStore.requestPayload, route)
  }
  showExportMenu.value = false
}

function handlePointerDownOutside(event: PointerEvent) {
  if (!showExportMenu.value || !exportMenuRef.value) return
  if (!exportMenuRef.value.contains(event.target as Node)) {
    showExportMenu.value = false
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && showExportMenu.value) {
    showExportMenu.value = false
  }
}

onMounted(() => {
  window.addEventListener('pointerdown', handlePointerDownOutside)
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', handlePointerDownOutside)
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <!-- Compact reopen pill when results exist and drawer is minimized -->
  <button
    v-if="missionStore.results && !mapStore.isDrawerOpen"
    type="button"
    class="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-2xl glass-panel border-cyan-500/40 text-xs font-medium text-cyan-300 hover:bg-cyan-500/15 flex items-center gap-2 pointer-events-auto transition-all shadow-xl"
    @click="mapStore.isDrawerOpen = true"
  >
    <Mountain class="w-4 h-4" />
    <span>Open Corridor Telemetry ({{ missionStore.results.routes.length }} routes)</span>
    <ChevronUp class="w-4 h-4" />
  </button>

  <!-- Full Analytics Drawer -->
  <section
    v-if="missionStore.results && mapStore.isDrawerOpen"
    class="fixed bottom-4 z-20 rounded-2xl glass-panel flex flex-col overflow-visible pointer-events-auto transition-all duration-300"
    :class="[
      mapStore.isMissionPanelOpen ? 'left-4 lg:left-[388px]' : 'left-4',
      mapStore.isLayerDockExpanded ? 'right-4 lg:right-[306px]' : 'right-4',
      isTall ? 'h-[430px]' : 'h-[280px]',
    ]"
  >
    <!-- Header Bar -->
    <div
      class="px-4 py-2.5 border-b border-slate-400/15 flex flex-wrap items-center justify-between gap-2 shrink-0"
    >
      <!-- Tabs -->
      <div class="flex items-center gap-1 p-0.5 rounded-xl bg-slate-950/75 border border-slate-800">
        <button
          type="button"
          class="px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all"
          :class="
            activeTab === 'elevation'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="selectTab('elevation')"
        >
          <Mountain class="w-3.5 h-3.5" />
          <span>Elevation & Slope</span>
        </button>

        <button
          type="button"
          class="px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all"
          :class="
            activeTab === 'comparison'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="selectTab('comparison')"
        >
          <GitCompare class="w-3.5 h-3.5" />
          <span>Routes ({{ missionStore.results.routes.length }})</span>
        </button>

        <button
          type="button"
          class="px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all"
          :class="
            activeTab === 'convergence'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="selectTab('convergence')"
        >
          <Activity class="w-3.5 h-3.5" />
          <span>Convergence</span>
        </button>
      </div>

      <!-- Right: Active Route Quick Switcher + Export + Height Controls -->
      <div class="flex items-center gap-2">
        <div class="hidden 2xl:flex items-center gap-1">
          <button
            v-for="r in missionStore.results.routes"
            :key="r.id"
            type="button"
            class="px-2 py-1 rounded-lg text-[11px] font-mono border flex items-center gap-1.5 transition-all"
            :class="
              missionStore.activeRoute?.id === r.id
                ? 'bg-slate-800 border-cyan-400/60 text-slate-100'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            "
            @click="missionStore.selectRoute(r.id)"
          >
            <span class="w-2 h-2 rounded-full" :style="{ backgroundColor: r.color }" />
            <span>{{ r.metrics.length_km.toFixed(1) }}km</span>
          </button>
        </div>

        <!-- Export Dropdown -->
        <div ref="exportMenuRef" class="relative">
          <button
            type="button"
            :disabled="!hasActiveRoute"
            :aria-expanded="showExportMenu"
            aria-haspopup="menu"
            class="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            @click="showExportMenu = !showExportMenu"
          >
            <Download class="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          <div
            v-if="showExportMenu"
            role="menu"
            class="absolute right-0 bottom-full mb-2 w-52 rounded-xl glass-panel border border-slate-700/80 overflow-hidden shadow-2xl z-30"
          >
            <button
              type="button"
              role="menuitem"
              :disabled="!hasActiveRoute"
              class="w-full px-3 py-2 text-left text-xs text-slate-200 hover:bg-cyan-500/15 flex items-center gap-2 border-b border-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
              @click="handleExport('geojson')"
            >
              <FileCode2 class="w-3.5 h-3.5 text-cyan-400" />
              <span>Route GeoJSON (.geojson)</span>
            </button>
            <button
              type="button"
              role="menuitem"
              :disabled="!hasRouteProfile"
              class="w-full px-3 py-2 text-left text-xs text-slate-200 hover:bg-cyan-500/15 flex items-center gap-2 border-b border-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
              @click="handleExport('gpx')"
            >
              <Navigation class="w-3.5 h-3.5 text-emerald-400" />
              <span>GPS Track (.gpx)</span>
            </button>
            <button
              type="button"
              role="menuitem"
              :disabled="!hasActiveRoute || !hasRequestPayload"
              class="w-full px-3 py-2 text-left text-xs text-slate-200 hover:bg-cyan-500/15 flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              @click="handleExport('report')"
            >
              <FileJson class="w-3.5 h-3.5 text-amber-400" />
              <span>Mission Report (.json)</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          :title="isTall ? 'Standard height' : 'Expand height'"
          class="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors"
          @click="isTall = !isTall"
        >
          <Minimize2 v-if="isTall" class="w-3.5 h-3.5" />
          <Maximize2 v-else class="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          title="Minimize drawer"
          class="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors"
          @click="
            showExportMenu = false;
            mapStore.isDrawerOpen = false
          "
        >
          <ChevronDown class="w-4 h-4" />
        </button>
      </div>
    </div>

    <!-- Drawer Content -->
    <div class="flex-1 min-h-0 overflow-hidden">
      <ElevationChart v-if="activeTab === 'elevation'" />
      <RouteComparisonTable v-else-if="activeTab === 'comparison'" />
      <ConvergenceChart v-else />
    </div>
  </section>
</template>