<script setup lang="ts">
import { computed } from 'vue'
import { Compass, Ruler } from 'lucide-vue-next'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'

const mapStore = useMapStore()
const missionStore = useMissionStore()

const isDrawerVisible = computed(() =>
  Boolean(missionStore.results && mapStore.isDrawerOpen)
)

const formattedCursor = computed(() => {
  const coord = mapStore.cursorCoord
  if (!coord) return null
  const [lon, lat] = coord
  const lonDir = lon >= 0 ? 'E' : 'W'
  const latDir = lat >= 0 ? 'N' : 'S'
  return `${Math.abs(lon).toFixed(5)}°${lonDir}, ${Math.abs(lat).toFixed(5)}°${latDir}`
})
</script>

<template>
  <div
    class="fixed left-4 z-20 px-3.5 py-2 rounded-xl glass-panel font-mono text-xs text-slate-300 flex items-center gap-3.5 transition-all duration-300 pointer-events-auto"
    :class="[
      isDrawerVisible ? 'bottom-[300px]' : 'bottom-4',
      mapStore.isMissionPanelOpen ? 'lg:left-[388px]' : '',
    ]"
  >
    <div class="flex items-center gap-1.5">
      <Compass class="w-3.5 h-3.5 text-cyan-400 shrink-0" />
      <span v-if="formattedCursor" class="tabular-nums">
        {{ formattedCursor }}
      </span>
      <span v-else class="text-slate-500">Hover map for WGS84</span>
    </div>

    <template v-if="missionStore.rasterEstimate">
      <span class="h-3.5 w-px bg-slate-700/80" />
      <span class="text-slate-400">
        EPSG:{{ missionStore.rasterEstimate.epsg }}
      </span>

      <template v-if="missionStore.rasterEstimate.straightLineKm !== null">
        <span class="h-3.5 w-px bg-slate-700/80" />
        <div class="flex items-center gap-1 text-cyan-300 tabular-nums">
          <Ruler class="w-3.5 h-3.5" />
          <span>{{ missionStore.rasterEstimate.straightLineKm.toFixed(2) }} km</span>
        </div>
      </template>
    </template>
  </div>
</template>