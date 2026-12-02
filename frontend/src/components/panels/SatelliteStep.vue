<script setup lang="ts">
import { computed } from 'vue'
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Cloud,
  Grid3x3,
  Satellite,
  Wand2,
} from 'lucide-vue-next'
import { useMissionStore } from '@/stores/useMissionStore'

const missionStore = useMissionStore()
const resolutions = [10, 20, 50, 100, 200, 250]
const quickWindows = [
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
  { label: '180d', days: 180 },
]

const satelliteErrors = computed(() => {
  const entries: Array<{ field: string; message: string }> = []
  const errors = missionStore.validation.errors

  for (const field of ['dates', 'cloudCover', 'resolution'] as const) {
    if (errors[field]) {
      entries.push({ field, message: errors[field] })
    }
  }
  return entries
})

function onResolutionInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value.trim()
  if (raw === '') return
  const val = Number(raw)
  if (Number.isFinite(val)) {
    missionStore.resolution = val
  }
}

function onResolutionBlur(event: Event) {
  const input = event.target as HTMLInputElement
  const raw = input.value.trim()
  const val = Number(raw)
  if (raw === '' || !Number.isFinite(val) || val <= 0) {
    input.value = String(missionStore.resolution)
    return
  }
  const normalized = Math.max(5, Math.min(1000, Math.round(val)))
  missionStore.resolution = normalized
  input.value = String(normalized)
}
</script>

<template>
  <div class="space-y-4">
    <!-- Date range -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Calendar class="w-3.5 h-3.5 text-cyan-400" />
          Imagery Window
        </span>
        <div class="flex items-center gap-1">
          <button
            v-for="w in quickWindows"
            :key="w.days"
            type="button"
            class="px-2 py-0.5 rounded-md text-[10px] font-mono border border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-cyan-400/60 hover:text-cyan-300 transition-colors"
            @click="missionStore.setDateWindowDays(w.days)"
          >
            {{ w.label }}
          </button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <label class="space-y-1">
          <span class="text-[10px] font-mono text-slate-400">FROM DATE</span>
          <input
            v-model="missionStore.fromDate"
            type="date"
            class="w-full font-mono text-xs bg-slate-900/80 border rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-cyan-400"
            :class="
              missionStore.validation.errors.dates
                ? 'border-rose-500/65'
                : 'border-slate-700/70'
            "
          />
        </label>
        <label class="space-y-1">
          <span class="text-[10px] font-mono text-slate-400">TO DATE</span>
          <input
            v-model="missionStore.toDate"
            type="date"
            class="w-full font-mono text-xs bg-slate-900/80 border rounded-lg px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-cyan-400"
            :class="
              missionStore.validation.errors.dates
                ? 'border-rose-500/65'
                : 'border-slate-700/70'
            "
          />
        </label>
      </div>
    </div>

    <!-- Max Cloud Cover -->
    <div class="space-y-2 p-3 rounded-xl bg-slate-900/65 border border-slate-800">
      <div class="flex items-center justify-between">
        <span class="text-xs font-medium text-slate-200 flex items-center gap-1.5">
          <Cloud class="w-3.5 h-3.5 text-cyan-400" />
          Max Cloud Cover (S2)
        </span>
        <span class="font-mono text-xs px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/25 tabular-nums">
          {{ missionStore.cloudCover }}%
        </span>
      </div>
      <input
        v-model.number="missionStore.cloudCover"
        type="range"
        min="0"
        max="100"
        step="5"
        class="w-full"
      />
      <div class="flex justify-between text-[10px] font-mono text-slate-500">
        <span>0% Clear</span>
        <span>30% Default</span>
        <span>100% Any</span>
      </div>
    </div>

    <!-- Pixel Resolution -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Grid3x3 class="w-3.5 h-3.5 text-cyan-400" />
          Output Pixel Resolution
        </span>
        <label class="flex items-center gap-1 text-[10px] font-mono text-slate-400">
          <input
            :value="missionStore.resolution"
            type="number"
            min="5"
            max="1000"
            step="5"
            class="w-16 text-right font-mono text-xs bg-slate-900/90 border rounded-md px-1.5 py-0.5 text-cyan-300 focus:outline-none focus:border-cyan-400"
            :class="
              missionStore.validation.errors.resolution
                ? 'border-rose-500/70'
                : 'border-slate-700/80'
            "
            @input="onResolutionInput"
            @blur="onResolutionBlur"
          />
          <span>m</span>
        </label>
      </div>
      <div class="grid grid-cols-3 gap-1.5">
        <button
          v-for="res in resolutions"
          :key="res"
          type="button"
          class="py-1.5 rounded-xl font-mono text-xs font-medium border transition-all"
          :class="
            missionStore.resolution === res
              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
              : 'bg-slate-900/75 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
          "
          @click="missionStore.resolution = res"
        >
          {{ res }}m
        </button>
      </div>
      <p class="text-[11px] text-slate-400 leading-relaxed">
        Use 10–30m for local corridors and 100–250m for long regional routes to stay within the 2500 px Sentinel Hub cap.
      </p>
    </div>

    <!-- Validation errors & warnings for Satellite parameters -->
    <div v-if="satelliteErrors.length" class="space-y-1.5">
      <div
        v-for="item in satelliteErrors"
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

    <!-- Copernicus Products Stack -->
    <div class="space-y-2 pt-1">
      <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
        <Satellite class="w-3.5 h-3.5 text-cyan-400" />
        CDSE Data Stack
      </span>
      <div class="space-y-1.5">
        <div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/90 flex items-center justify-between">
          <div>
            <p class="text-xs font-medium text-slate-200">Sentinel-2 L2A</p>
            <p class="text-[10px] font-mono text-slate-400">B02–B04, B08, B11, B12, SCL</p>
          </div>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
            leastCC
          </span>
        </div>

        <div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/90 flex items-center justify-between">
          <div>
            <p class="text-xs font-medium text-slate-200">Sentinel-1 GRD</p>
            <p class="text-[10px] font-mono text-slate-400">IW · Dual-Pol VV / VH</p>
          </div>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/25">
            SAR
          </span>
        </div>

        <div class="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/90 flex items-center justify-between">
          <div>
            <p class="text-xs font-medium text-slate-200">Copernicus DEM GLO-30</p>
            <p class="text-[10px] font-mono text-slate-400">Elevation & Slope Derivation</p>
          </div>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
            30m DEM
          </span>
        </div>
      </div>
    </div>
  </div>
</template>