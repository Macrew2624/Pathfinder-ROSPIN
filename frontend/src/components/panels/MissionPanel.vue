<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronLeft, ChevronRight, Loader2, Play, Route } from 'lucide-vue-next'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import AoiStep from './AoiStep.vue'
import SatelliteStep from './SatelliteStep.vue'
import WeightsStep from './WeightsStep.vue'

type MissionTab = 'aoi' | 'satellite' | 'weights'

const mapStore = useMapStore()
const missionStore = useMissionStore()

const activeTab = ref<MissionTab>('aoi')

const tabs: Array<{ id: MissionTab; num: string; label: string }> = [
  { id: 'aoi', num: '01', label: 'AOI' },
  { id: 'satellite', num: '02', label: 'Satellite' },
  { id: 'weights', num: '03', label: 'Optimizer' },
]

const tabHasError = computed<Record<MissionTab, boolean>>(() => {
  const err = missionStore.validation.errors
  return {
    aoi: Boolean(
      err.bbox ||
        err.start ||
        err.end ||
        (err.resolution && missionStore.rasterEstimate?.exceedsHardLimit)
    ),
    satellite: Boolean(err.dates || err.cloudCover || err.resolution),
    weights: false,
  }
})

const resolutionLabel = computed(() =>
  Number.isFinite(missionStore.resolution) && missionStore.resolution > 0
    ? `${missionStore.resolution}m`
    : '—'
)

function jumpToFirstErrorTab() {
  if (tabHasError.value.aoi) {
    activeTab.value = 'aoi'
  } else if (tabHasError.value.satellite) {
    activeTab.value = 'satellite'
  }
}
</script>

<template>
  <!-- Re-open button when collapsed -->
  <button
    v-if="!mapStore.isMissionPanelOpen"
    type="button"
    title="Open Mission Control"
    class="fixed top-[88px] left-4 z-20 px-3 py-2.5 rounded-xl glass-panel text-xs font-medium text-slate-200 hover:border-cyan-400/50 flex items-center gap-1.5 pointer-events-auto transition-all"
    @click="mapStore.isMissionPanelOpen = true"
  >
    <Route class="w-4 h-4 text-cyan-400" />
    <span>Mission</span>
    <ChevronRight class="w-3.5 h-3.5 text-slate-400" />
  </button>

  <!-- Main Mission Control Sidebar -->
  <aside
    :inert="!mapStore.isMissionPanelOpen"
    :aria-hidden="!mapStore.isMissionPanelOpen"
    class="fixed top-[88px] left-4 bottom-4 z-20 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl glass-panel flex flex-col overflow-hidden transition-transform duration-300"
    :class="
      mapStore.isMissionPanelOpen
        ? 'translate-x-0 pointer-events-auto'
        : '-translate-x-[400px] pointer-events-none'
    "
  >
    <!-- Header + Stepper Tabs -->
    <div class="px-4 pt-3.5 pb-3 border-b border-slate-400/15 space-y-3">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-xs font-bold uppercase tracking-wider text-slate-100">
            Mission Parameters
          </h2>
          <p class="text-[11px] text-slate-400">
            Configure Copernicus acquisition & routing
          </p>
        </div>
        <button
          type="button"
          title="Collapse panel"
          class="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors"
          @click="mapStore.isMissionPanelOpen = false"
        >
          <ChevronLeft class="w-4 h-4" />
        </button>
      </div>

      <div class="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-950/70 border border-slate-800/80">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          class="relative py-1.5 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all"
          :class="
            activeTab === tab.id
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="activeTab = tab.id"
        >
          <span class="font-mono text-[10px] opacity-70">{{ tab.num }}</span>
          <span>{{ tab.label }}</span>
          <span
            v-if="tabHasError[tab.id]"
            class="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0"
            title="Validation issue in this step"
          />
        </button>
      </div>
    </div>

    <!-- Scrollable Body -->
    <div class="flex-1 overflow-y-auto p-4">
      <AoiStep v-if="activeTab === 'aoi'" />
      <SatelliteStep v-else-if="activeTab === 'satellite'" />
      <WeightsStep v-else />
    </div>

    <!-- Fixed Footer CTA -->
    <div class="p-4 border-t border-slate-400/15 bg-slate-950/65 space-y-2.5">
      <div class="flex items-center justify-between text-[11px] font-mono">
        <span v-if="missionStore.validation.isValid" class="text-slate-400">
          Inputs valid · Ready
        </span>
        <button
          v-else
          type="button"
          class="text-rose-300 hover:text-rose-200 underline underline-offset-2 text-left transition-colors cursor-pointer"
          @click="jumpToFirstErrorTab"
        >
          Fix highlighted errors
        </button>
        <span class="text-cyan-300 uppercase">
          {{ missionStore.algorithm }} · {{ resolutionLabel }}
        </span>
      </div>

      <button
        type="button"
        :disabled="!missionStore.validation.isValid || missionStore.isRunning"
        class="w-full py-2.5 px-4 rounded-xl font-semibold text-sm bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 shadow-[0_0_24px_rgba(6,182,212,0.35)] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all cursor-pointer"
        @click="missionStore.runMission()"
      >
        <Loader2 v-if="missionStore.isRunning" class="w-4 h-4 animate-spin" />
        <Play v-else class="w-4 h-4 fill-current" />
        <span>{{ missionStore.isRunning ? 'Optimizing Corridor...' : 'Run Pathfinder' }}</span>
      </button>
    </div>
  </aside>
</template>