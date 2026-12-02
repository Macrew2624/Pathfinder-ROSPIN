<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, X } from 'lucide-vue-next'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'
import type { JobStatus } from '@/types/mission'

const mapStore = useMapStore()
const missionStore = useMissionStore()

const elapsedSec = ref(0)
const showCompletedToast = ref(false)
let clockTimer: number | null = null
let hideTimer: number | null = null

const steps: Array<{ id: JobStatus; label: string }> = [
  { id: 'fetching_satellite', label: 'CDSE Fetch' },
  { id: 'computing_cost', label: 'Cost Surface' },
  { id: 'optimizing', label: 'Metaheuristic' },
  { id: 'completed', label: 'Corridors Ready' },
]

const statusRank: Record<JobStatus, number> = {
  idle: -1,
  queued: 0,
  fetching_satellite: 0,
  computing_cost: 1,
  optimizing: 2,
  completed: 4,
  failed: -1,
}

const currentRank = computed(() => statusRank[missionStore.jobStatus] ?? -1)

const clampedProgress = computed(() => {
  const raw = missionStore.jobProgress
  if (!Number.isFinite(raw)) return 0
  return Math.max(0, Math.min(100, Math.round(raw)))
})

const formattedTime = computed(() => {
  const m = Math.floor(elapsedSec.value / 60)
  const s = elapsedSec.value % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
})

const isVisible = computed(() => {
  if (missionStore.isRunning || missionStore.jobStatus === 'failed') return true
  return showCompletedToast.value && !mapStore.swipeEnabled
})

function clearClockTimer() {
  if (clockTimer !== null) {
    window.clearInterval(clockTimer)
    clockTimer = null
  }
}

function clearHideTimer() {
  if (hideTimer !== null) {
    window.clearTimeout(hideTimer)
    hideTimer = null
  }
}

function syncElapsed() {
  if (!missionStore.startedAt) {
    elapsedSec.value = 0
    return
  }
  elapsedSec.value = Math.max(0, Math.floor((Date.now() - missionStore.startedAt) / 1000))
}

function dismissCompletedToast() {
  clearHideTimer()
  showCompletedToast.value = false
}

watch(
  () => missionStore.jobStatus,
  (status) => {
    clearHideTimer()

    if (['queued', 'fetching_satellite', 'computing_cost', 'optimizing'].includes(status)) {
      showCompletedToast.value = false
      syncElapsed()
      if (clockTimer === null) {
        clockTimer = window.setInterval(syncElapsed, 250)
      }
      return
    }

    clearClockTimer()

    if (status === 'completed') {
      syncElapsed()
      showCompletedToast.value = true
      hideTimer = window.setTimeout(() => {
        showCompletedToast.value = false
        hideTimer = null
      }, 3000)
    } else {
      showCompletedToast.value = false
      if (status === 'idle') {
        elapsedSec.value = 0
      }
    }
  },
  { immediate: true }
)

watch(
  () => mapStore.swipeEnabled,
  (enabled) => {
    if (enabled && showCompletedToast.value) {
      dismissCompletedToast()
    }
  }
)

onBeforeUnmount(() => {
  clearClockTimer()
  clearHideTimer()
})
</script>

<template>
  <transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="opacity-0 -translate-y-2"
    enter-to-class="opacity-100 translate-y-0"
    leave-active-class="transition duration-200 ease-in"
    leave-from-class="opacity-100 translate-y-0"
    leave-to-class="opacity-0 -translate-y-2"
  >
    <div
      v-if="isVisible"
      role="status"
      aria-live="polite"
      class="fixed top-[88px] left-1/2 -translate-x-1/2 z-30 w-[520px] max-w-[92vw] rounded-2xl glass-panel px-5 py-3.5 pointer-events-auto"
      :class="
        missionStore.jobStatus === 'failed'
          ? 'border-rose-500/45'
          : missionStore.jobStatus === 'completed'
            ? 'border-emerald-500/45'
            : 'border-cyan-500/35'
      "
    >
      <!-- Error State -->
      <div v-if="missionStore.jobStatus === 'failed'" class="flex items-start justify-between gap-3">
        <div class="flex items-start gap-2.5 min-w-0">
          <AlertCircle class="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div class="min-w-0">
            <p class="text-xs font-semibold text-rose-300">Pipeline Execution Failed</p>
            <p class="text-[11px] text-slate-300 mt-0.5 break-words">
              {{ missionStore.errorMessage || 'An unexpected error occurred during optimization.' }}
            </p>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            :disabled="!missionStore.validation.isValid"
            :title="
              missionStore.validation.isValid
                ? 'Retry optimization'
                : 'Fix validation errors before retrying'
            "
            class="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            @click="missionStore.runMission()"
          >
            <RefreshCw class="w-3 h-3" />
            Retry
          </button>
          <button
            type="button"
            title="Dismiss error"
            class="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors"
            @click="missionStore.cancelMission()"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
      </div>

      <!-- Running / Completed State -->
      <div v-else class="space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <CheckCircle2
              v-if="missionStore.jobStatus === 'completed'"
              class="w-4 h-4 text-emerald-400 shrink-0"
            />
            <Loader2 v-else class="w-4 h-4 text-cyan-400 animate-spin shrink-0" />
            <span class="text-xs font-medium text-slate-100 truncate">
              {{
                missionStore.stepLabel ||
                (missionStore.jobStatus === 'completed'
                  ? 'Optimal corridors ready.'
                  : 'Processing mission...')
              }}
            </span>
          </div>

          <div class="flex items-center gap-2.5 shrink-0 font-mono text-xs">
            <span class="text-slate-400 tabular-nums">{{ formattedTime }}</span>
            <span
              class="font-semibold tabular-nums"
              :class="missionStore.jobStatus === 'completed' ? 'text-emerald-300' : 'text-cyan-300'"
            >
              {{ clampedProgress }}%
            </span>
            <button
              v-if="missionStore.isRunning"
              type="button"
              title="Cancel job"
              class="p-1 rounded-md text-slate-400 hover:text-rose-300 hover:bg-slate-800/80 transition-colors"
              @click="missionStore.cancelMission()"
            >
              <X class="w-3.5 h-3.5" />
            </button>
            <button
              v-else
              type="button"
              title="Dismiss notification"
              class="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors"
              @click="dismissCompletedToast"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <!-- Progress bar -->
        <div class="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            class="h-full rounded-full transition-all duration-300"
            :class="
              missionStore.jobStatus === 'completed'
                ? 'bg-emerald-400'
                : 'bg-gradient-to-r from-cyan-400 to-blue-500'
            "
            :style="{ width: `${clampedProgress}%` }"
          />
        </div>

        <!-- 4 pipeline stages -->
        <div class="grid grid-cols-4 gap-2 pt-0.5">
          <div
            v-for="(step, idx) in steps"
            :key="step.id"
            class="flex items-center gap-1.5 text-[10px] font-mono"
            :class="
              currentRank > idx
                ? 'text-emerald-400'
                : currentRank === idx
                  ? 'text-cyan-300 font-semibold'
                  : 'text-slate-500'
            "
          >
            <span
              class="w-1.5 h-1.5 rounded-full shrink-0"
              :class="
                currentRank > idx
                  ? 'bg-emerald-400'
                  : currentRank === idx
                    ? 'bg-cyan-400 animate-pulse'
                    : 'bg-slate-600'
              "
            />
            <span class="truncate">{{ step.label }}</span>
          </div>
        </div>
      </div>
    </div>
  </transition>
</template>