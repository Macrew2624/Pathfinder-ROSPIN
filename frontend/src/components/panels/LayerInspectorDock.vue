<script setup lang="ts">
import { ref } from 'vue'
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Globe,
  Info,
  Layers,
  Map as MapIcon,
} from 'lucide-vue-next'
import { useMapStore } from '@/stores/useMapStore'
import type { RasterLayerKey } from '@/types/geo'

const mapStore = useMapStore()
const activeTooltipKey = ref<string | null>(null)

function toggleDock() {
  mapStore.isLayerDockExpanded = !mapStore.isLayerDockExpanded
}

function toggleTooltip(key: string) {
  activeTooltipKey.value = activeTooltipKey.value === key ? null : key
}

function getSwipeSide(key: RasterLayerKey): 'L' | 'R' | 'L/R' | null {
  if (!mapStore.swipeEnabled) return null
  const isLeft = mapStore.swipeLeftLayer === key
  const isRight = mapStore.swipeRightLayer === key
  if (isLeft && isRight) return 'L/R'
  if (isLeft) return 'L'
  if (isRight) return 'R'
  return null
}

function isLayerActive(key: RasterLayerKey, visible: boolean): boolean {
  return mapStore.swipeEnabled ? getSwipeSide(key) !== null : visible
}
</script>

<template>
  <aside
    class="fixed top-[88px] right-4 z-20 w-[278px] max-w-[calc(100vw-2rem)] rounded-2xl glass-panel overflow-hidden pointer-events-auto transition-all duration-300"
  >
    <!-- Header (full-width clickable toggle) -->
    <button
      type="button"
      :aria-expanded="mapStore.isLayerDockExpanded"
      class="w-full px-3.5 py-3 flex items-center justify-between hover:bg-slate-800/40 transition-colors cursor-pointer"
      :class="mapStore.isLayerDockExpanded ? 'border-b border-slate-400/15' : ''"
      @click="toggleDock"
    >
      <div class="flex items-center gap-2">
        <Layers class="w-4 h-4 text-cyan-400" />
        <span class="text-xs font-bold uppercase tracking-wider text-slate-100">
          Satellite Layers
        </span>
      </div>
      <span class="p-1 rounded-lg text-slate-400">
        <ChevronUp v-if="mapStore.isLayerDockExpanded" class="w-4 h-4" />
        <ChevronDown v-else class="w-4 h-4" />
      </span>
    </button>

    <div
      v-if="mapStore.isLayerDockExpanded"
      class="p-3.5 space-y-3 max-h-[calc(100vh-235px)] overflow-y-auto"
    >
      <!-- Basemap Switcher -->
      <div class="space-y-1.5">
        <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Base Map
        </span>
        <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950/70 border border-slate-800/80">
          <button
            type="button"
            class="py-1.5 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all"
            :class="
              mapStore.basemap === 'dark'
                ? 'bg-slate-800 text-cyan-300 border border-cyan-500/35'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            "
            @click="mapStore.setBasemap('dark')"
          >
            <MapIcon class="w-3.5 h-3.5" />
            <span>Dark Vector</span>
          </button>

          <button
            type="button"
            class="py-1.5 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all"
            :class="
              mapStore.basemap === 'satellite'
                ? 'bg-slate-800 text-cyan-300 border border-cyan-500/35'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            "
            @click="mapStore.setBasemap('satellite')"
          >
            <Globe class="w-3.5 h-3.5" />
            <span>Satellite</span>
          </button>
        </div>
      </div>

      <!-- Copernicus & Cost Overlays -->
      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Raster Overlays
          </span>
          <span
            v-if="mapStore.layers.length"
            class="text-[10px] font-mono text-cyan-300"
          >
            <template v-if="mapStore.swipeEnabled">Swipe Compare</template>
            <template v-else>
              {{ mapStore.layers.filter((l) => l.visible).length }}/{{ mapStore.layers.length }} active
            </template>
          </span>
        </div>

        <!-- Empty state before first run -->
        <div
          v-if="!mapStore.layers.length"
          class="p-3 rounded-xl bg-slate-900/55 border border-dashed border-slate-700/80 text-center space-y-1"
        >
          <p class="text-xs text-slate-300 font-medium">No rasters loaded yet</p>
          <p class="text-[11px] text-slate-400 leading-relaxed">
            Run Pathfinder to inspect Sentinel-2 RGB, NDVI, SAR, Copernicus DEM & Cost layers.
          </p>
        </div>

        <!-- Layer Cards -->
        <div v-else class="space-y-2">
          <div
            v-for="layer in mapStore.layers"
            :key="layer.key"
            class="p-2.5 rounded-xl border transition-all"
            :class="
              isLayerActive(layer.key, layer.visible)
                ? 'bg-cyan-950/25 border-cyan-500/40'
                : 'bg-slate-900/55 border-slate-800/85 hover:border-slate-700'
            "
          >
            <div class="flex items-center justify-between gap-2">
              <button
                type="button"
                :disabled="mapStore.swipeEnabled"
                :title="
                  mapStore.swipeEnabled
                    ? 'Layer visibility is controlled by the Swipe Compare selectors'
                    : layer.visible
                      ? 'Hide layer'
                      : 'Show layer'
                "
                class="flex items-center gap-2 min-w-0 text-left group disabled:cursor-default"
                @click="mapStore.setLayerVisibility(layer.key, !layer.visible)"
              >
                <span
                  class="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                  :class="
                    isLayerActive(layer.key, layer.visible)
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'bg-slate-800 text-slate-500 group-hover:text-slate-300'
                  "
                >
                  <Eye v-if="isLayerActive(layer.key, layer.visible)" class="w-3.5 h-3.5" />
                  <EyeOff v-else class="w-3.5 h-3.5" />
                </span>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <p class="text-xs font-medium text-slate-100 truncate">{{ layer.label }}</p>
                    <span
                      v-if="getSwipeSide(layer.key)"
                      class="px-1 py-0.5 rounded text-[9px] font-mono font-semibold shrink-0"
                      :class="
                        getSwipeSide(layer.key) === 'R'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                          : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35'
                      "
                    >
                      {{ getSwipeSide(layer.key) }}
                    </span>
                  </div>
                  <p class="text-[10px] font-mono text-slate-400 truncate">{{ layer.sensor }}</p>
                </div>
              </button>

              <button
                type="button"
                title="Layer info"
                class="p-1 rounded-md text-slate-400 hover:text-cyan-300 shrink-0"
                @click="toggleTooltip(layer.key)"
              >
                <Info class="w-3.5 h-3.5" />
              </button>
            </div>

            <!-- Sensor description tooltip -->
            <p
              v-if="activeTooltipKey === layer.key"
              class="mt-2 text-[11px] text-slate-300 bg-slate-950/80 border border-slate-800 rounded-lg p-2 leading-relaxed"
            >
              {{ layer.description }}
            </p>

            <!-- Color gradient legend & opacity slider when active -->
            <div
              v-if="isLayerActive(layer.key, layer.visible)"
              class="mt-2.5 pt-2 border-t border-slate-800/80 space-y-2"
            >
              <div class="space-y-1">
                <div
                  class="h-1.5 w-full rounded-full"
                  :style="{
                    background: `linear-gradient(to right, ${layer.legendColors.join(', ')})`,
                  }"
                />
                <div class="flex justify-between text-[9px] font-mono text-slate-400">
                  <span>{{ layer.legendLabels[0] }}</span>
                  <span>{{ layer.legendLabels[1] }}</span>
                </div>
              </div>

              <div class="flex items-center gap-2">
                <span class="text-[10px] font-mono text-slate-400">Opacity</span>
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.05"
                  :value="layer.opacity"
                  class="flex-1"
                  @input="
                    mapStore.setLayerOpacity(
                      layer.key,
                      Number(($event.target as HTMLInputElement).value)
                    )
                  "
                />
                <span class="text-[10px] font-mono text-cyan-300 w-8 text-right tabular-nums">
                  {{ Math.round(layer.opacity * 100) }}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </aside>
</template>