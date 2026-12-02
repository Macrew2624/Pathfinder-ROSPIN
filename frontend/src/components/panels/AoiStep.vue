<script setup lang="ts">
import { computed } from 'vue'
import {
  AlertCircle,
  AlertTriangle,
  Crosshair,
  MapPin,
  Maximize2,
  Square,
  Wand2,
} from 'lucide-vue-next'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import type { BBox, LngLat } from '@/types/geo'

const mapStore = useMapStore()
const missionStore = useMissionStore()

const aoiErrors = computed(() => {
  const entries: Array<{ field: string; message: string }> = []
  const errors = missionStore.validation.errors

  for (const field of ['bbox', 'start', 'end'] as const) {
    if (errors[field]) {
      entries.push({ field, message: errors[field] })
    }
  }

  if (errors.resolution && missionStore.rasterEstimate?.exceedsHardLimit) {
    entries.push({ field: 'resolution', message: errors.resolution })
  }

  return entries
})

function updatePoint(which: 'start' | 'end', axis: 0 | 1, event: Event) {
  const input = event.target as HTMLInputElement
  const raw = input.value.trim()
  const current = missionStore[which] ?? [25.0, 45.9]
  const val = Number(raw)
  const min = axis === 0 ? -180 : -90
  const max = axis === 0 ? 180 : 90

  if (raw === '' || !Number.isFinite(val)) {
    input.value = String(current[axis])
    return
  }

  const clamped = Math.max(min, Math.min(max, val))
  const next: LngLat = [current[0], current[1]]
  next[axis] = Number(clamped.toFixed(5))
  missionStore[which] = next
  input.value = String(next[axis])
}

function updateBbox(index: 0 | 1 | 2 | 3, event: Event) {
  const input = event.target as HTMLInputElement
  const raw = input.value.trim()
  const current = missionStore.bbox ?? [24.9, 45.8, 25.1, 46.0]
  const val = Number(raw)
  const isLon = index === 0 || index === 2
  const min = isLon ? -180 : -90
  const max = isLon ? 180 : 90

  if (raw === '' || !Number.isFinite(val)) {
    input.value = String(current[index])
    return
  }

  const clamped = Math.max(min, Math.min(max, val))
  const next: BBox = [current[0], current[1], current[2], current[3]]
  next[index] = Number(clamped.toFixed(5))
  missionStore.bbox = next
  input.value = String(next[index])
}
</script>

<template>
  <div class="space-y-4">
    <!-- Interactive map tools -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Map Selection Tools
        </span>
        <button
          type="button"
          :disabled="!missionStore.start || !missionStore.end"
          class="text-[11px] font-medium text-cyan-400 hover:text-cyan-300 flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          @click="missionStore.autoFrameBbox()"
        >
          <Maximize2 class="w-3 h-3" />
          Auto-Frame BBOX
        </button>
      </div>

      <div class="grid grid-cols-3 gap-2">
        <button
          type="button"
          class="flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl border text-xs font-medium transition-all"
          :class="
            mapStore.interactionMode === 'draw_bbox'
              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-[inset_0_0_12px_rgba(6,182,212,0.2)]'
              : 'bg-slate-900/75 border-slate-700/70 text-slate-300 hover:border-slate-500'
          "
          @click="mapStore.setInteractionMode('draw_bbox')"
        >
          <Square class="w-4 h-4" />
          <span>Draw BBOX</span>
        </button>

        <button
          type="button"
          class="flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl border text-xs font-medium transition-all"
          :class="
            mapStore.interactionMode === 'pick_start'
              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-[inset_0_0_12px_rgba(16,185,129,0.2)]'
              : 'bg-slate-900/75 border-slate-700/70 text-slate-300 hover:border-slate-500'
          "
          @click="mapStore.setInteractionMode('pick_start')"
        >
          <MapPin class="w-4 h-4 text-emerald-400" />
          <span>Start (A)</span>
        </button>

        <button
          type="button"
          class="flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl border text-xs font-medium transition-all"
          :class="
            mapStore.interactionMode === 'pick_end'
              ? 'bg-rose-500/20 border-rose-400 text-rose-300 shadow-[inset_0_0_12px_rgba(244,63,94,0.2)]'
              : 'bg-slate-900/75 border-slate-700/70 text-slate-300 hover:border-slate-500'
          "
          @click="mapStore.setInteractionMode('pick_end')"
        >
          <Crosshair class="w-4 h-4 text-rose-400" />
          <span>End (B)</span>
        </button>
      </div>

      <p
        v-if="mapStore.interactionMode !== 'pan'"
        class="text-[11px] text-cyan-300 bg-cyan-500/10 border border-cyan-500/25 rounded-lg px-2.5 py-1.5"
      >
        <template v-if="mapStore.interactionMode === 'draw_bbox'">
          Click two opposite corners on the map to draw the AOI rectangle.
        </template>
        <template v-else-if="mapStore.interactionMode === 'pick_start'">
          Click inside the BBOX to set Start point (A).
        </template>
        <template v-else>
          Click inside the BBOX to set End point (B).
        </template>
      </p>
    </div>

    <!-- Endpoints WGS84 inputs -->
    <div class="space-y-2.5">
      <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        Route Endpoints (WGS84)
      </span>

      <div class="grid grid-cols-2 gap-2">
        <div
          class="p-2.5 rounded-xl bg-slate-900/65 border space-y-1.5"
          :class="missionStore.validation.errors.start ? 'border-rose-500/60' : 'border-slate-800'"
        >
          <div class="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
            <span class="w-4 h-4 rounded-full bg-emerald-400 text-slate-950 font-mono font-bold text-[10px] flex items-center justify-center">
              A
            </span>
            Start Point
          </div>
          <div class="space-y-1">
            <label class="flex items-center justify-between gap-1 text-[10px] text-slate-400 font-mono">
              <span>LON</span>
              <input
                type="number"
                min="-180"
                max="180"
                step="0.001"
                :value="missionStore.start?.[0] ?? ''"
                class="w-24 font-mono text-[11px] text-slate-100 bg-slate-950/80 border border-slate-700/70 rounded-md px-2 py-1 focus:outline-none focus:border-emerald-400"
                @change="updatePoint('start', 0, $event)"
              />
            </label>
            <label class="flex items-center justify-between gap-1 text-[10px] text-slate-400 font-mono">
              <span>LAT</span>
              <input
                type="number"
                min="-90"
                max="90"
                step="0.001"
                :value="missionStore.start?.[1] ?? ''"
                class="w-24 font-mono text-[11px] text-slate-100 bg-slate-950/80 border border-slate-700/70 rounded-md px-2 py-1 focus:outline-none focus:border-emerald-400"
                @change="updatePoint('start', 1, $event)"
              />
            </label>
          </div>
        </div>

        <div
          class="p-2.5 rounded-xl bg-slate-900/65 border space-y-1.5"
          :class="missionStore.validation.errors.end ? 'border-rose-500/60' : 'border-slate-800'"
        >
          <div class="flex items-center gap-1.5 text-[11px] font-medium text-rose-400">
            <span class="w-4 h-4 rounded-full bg-rose-500 text-white font-mono font-bold text-[10px] flex items-center justify-center">
              B
            </span>
            End Point
          </div>
          <div class="space-y-1">
            <label class="flex items-center justify-between gap-1 text-[10px] text-slate-400 font-mono">
              <span>LON</span>
              <input
                type="number"
                min="-180"
                max="180"
                step="0.001"
                :value="missionStore.end?.[0] ?? ''"
                class="w-24 font-mono text-[11px] text-slate-100 bg-slate-950/80 border border-slate-700/70 rounded-md px-2 py-1 focus:outline-none focus:border-rose-400"
                @change="updatePoint('end', 0, $event)"
              />
            </label>
            <label class="flex items-center justify-between gap-1 text-[10px] text-slate-400 font-mono">
              <span>LAT</span>
              <input
                type="number"
                min="-90"
                max="90"
                step="0.001"
                :value="missionStore.end?.[1] ?? ''"
                class="w-24 font-mono text-[11px] text-slate-100 bg-slate-950/80 border border-slate-700/70 rounded-md px-2 py-1 focus:outline-none focus:border-rose-400"
                @change="updatePoint('end', 1, $event)"
              />
            </label>
          </div>
        </div>
      </div>
    </div>

    <!-- BBOX coordinates -->
    <div class="space-y-2">
      <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        Bounding Box (W · S · E · N)
      </span>
      <div class="grid grid-cols-2 gap-1.5">
        <label
          class="flex items-center justify-between bg-slate-900/65 border rounded-lg px-2.5 py-1.5 text-[10px] font-mono text-slate-400"
          :class="missionStore.validation.errors.bbox ? 'border-rose-500/60' : 'border-slate-800'"
        >
          <span>W</span>
          <input
            type="number"
            min="-180"
            max="180"
            step="0.01"
            :value="missionStore.bbox?.[0] ?? ''"
            class="w-24 text-right text-slate-100 bg-transparent focus:outline-none focus:text-cyan-300"
            @change="updateBbox(0, $event)"
          />
        </label>
        <label
          class="flex items-center justify-between bg-slate-900/65 border rounded-lg px-2.5 py-1.5 text-[10px] font-mono text-slate-400"
          :class="missionStore.validation.errors.bbox ? 'border-rose-500/60' : 'border-slate-800'"
        >
          <span>S</span>
          <input
            type="number"
            min="-90"
            max="90"
            step="0.01"
            :value="missionStore.bbox?.[1] ?? ''"
            class="w-24 text-right text-slate-100 bg-transparent focus:outline-none focus:text-cyan-300"
            @change="updateBbox(1, $event)"
          />
        </label>
        <label
          class="flex items-center justify-between bg-slate-900/65 border rounded-lg px-2.5 py-1.5 text-[10px] font-mono text-slate-400"
          :class="missionStore.validation.errors.bbox ? 'border-rose-500/60' : 'border-slate-800'"
        >
          <span>E</span>
          <input
            type="number"
            min="-180"
            max="180"
            step="0.01"
            :value="missionStore.bbox?.[2] ?? ''"
            class="w-24 text-right text-slate-100 bg-transparent focus:outline-none focus:text-cyan-300"
            @change="updateBbox(2, $event)"
          />
        </label>
        <label
          class="flex items-center justify-between bg-slate-900/65 border rounded-lg px-2.5 py-1.5 text-[10px] font-mono text-slate-400"
          :class="missionStore.validation.errors.bbox ? 'border-rose-500/60' : 'border-slate-800'"
        >
          <span>N</span>
          <input
            type="number"
            min="-90"
            max="90"
            step="0.01"
            :value="missionStore.bbox?.[3] ?? ''"
            class="w-24 text-right text-slate-100 bg-transparent focus:outline-none focus:text-cyan-300"
            @change="updateBbox(3, $event)"
          />
        </label>
      </div>
    </div>

    <!-- Live UTM Raster Footprint Preview -->
    <div
      v-if="missionStore.rasterEstimate"
      class="p-3 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2"
    >
      <div class="flex items-center justify-between text-[11px]">
        <span class="text-slate-400 font-medium">Estimated GeoTIFF Grid</span>
        <span class="font-mono text-cyan-300">EPSG:{{ missionStore.rasterEstimate.epsg }}</span>
      </div>
      <div class="grid grid-cols-3 gap-2 text-center font-mono">
        <div class="p-1.5 rounded-lg bg-slate-950/70 border border-slate-800/80">
          <div
            class="text-xs font-semibold tabular-nums"
            :class="
              missionStore.rasterEstimate.exceedsHardLimit
                ? 'text-rose-400'
                : missionStore.rasterEstimate.exceedsSoftLimit
                  ? 'text-amber-300'
                  : 'text-slate-100'
            "
          >
            {{ missionStore.rasterEstimate.widthPx }}×{{ missionStore.rasterEstimate.heightPx }}
          </div>
          <div class="text-[9px] text-slate-500 uppercase">Pixels</div>
        </div>
        <div class="p-1.5 rounded-lg bg-slate-950/70 border border-slate-800/80">
          <div class="text-xs font-semibold text-slate-100 tabular-nums">
            {{ missionStore.rasterEstimate.areaKm2.toFixed(1) }}
          </div>
          <div class="text-[9px] text-slate-500 uppercase">Area km²</div>
        </div>
        <div class="p-1.5 rounded-lg bg-slate-950/70 border border-slate-800/80">
          <div class="text-xs font-semibold text-slate-100 tabular-nums">
            {{ missionStore.rasterEstimate.straightLineKm?.toFixed(1) ?? '—' }}
          </div>
          <div class="text-[9px] text-slate-500 uppercase">Direct km</div>
        </div>
      </div>
    </div>

    <!-- Validation errors & warnings -->
    <div v-if="aoiErrors.length" class="space-y-1.5">
      <div
        v-for="item in aoiErrors"
        :key="item.field"
        class="flex items-start gap-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-300"
      >
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
        <div class="space-y-1.5 flex-1">
          <p>{{ item.message }}</p>
          <button
            v-if="item.field === 'resolution' && missionStore.rasterEstimate?.exceedsHardLimit"
            type="button"
            class="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-100 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            @click="missionStore.autoFitResolution()"
          >
            <Wand2 class="w-3 h-3" />
            <span>Auto-fit resolution</span>
          </button>
        </div>
      </div>
    </div>

    <div v-if="missionStore.validation.warnings.length" class="space-y-1.5">
      <div
        v-for="(warn, idx) in missionStore.validation.warnings"
        :key="idx"
        class="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200"
      >
        <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
        <span>{{ warn }}</span>
      </div>
    </div>
  </div>
</template>