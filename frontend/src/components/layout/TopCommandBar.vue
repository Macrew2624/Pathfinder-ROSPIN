<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  Box,
  Columns2,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-vue-next'
import { PRESET_SCENARIOS } from '@/mocks/fagarasDemo'
import {
  IS_MOCK_MODE,
  checkBackendHealth,
  searchLocation,
  type BackendHealthStatus,
  type GeocodingResult,
} from '@/services/api'
import { useMapStore } from '@/stores/useMapStore'
import { useMissionStore } from '@/stores/useMissionStore'

const mapStore = useMapStore()
const missionStore = useMissionStore()

const searchContainerRef = ref<HTMLElement | null>(null)
const searchQuery = ref('')
const searchResults = ref<GeocodingResult[]>([])
const isSearching = ref(false)
const showDropdown = ref(false)

const backendStatus = ref<BackendHealthStatus>(IS_MOCK_MODE ? 'mock' : 'offline')
const isCheckingHealth = ref(false)

let debounceTimer: number | null = null
let searchToken = 0

function formatCoord(lon: number, lat: number): string {
  const lonDir = lon >= 0 ? 'E' : 'W'
  const latDir = lat >= 0 ? 'N' : 'S'
  return `${Math.abs(lon).toFixed(4)}°${lonDir}, ${Math.abs(lat).toFixed(4)}°${latDir}`
}

async function refreshHealth() {
  if (IS_MOCK_MODE) {
    backendStatus.value = 'mock'
    return
  }
  if (isCheckingHealth.value) return

  isCheckingHealth.value = true
  try {
    backendStatus.value = await checkBackendHealth()
  } finally {
    isCheckingHealth.value = false
  }
}

function clearSearchTimer() {
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer)
    debounceTimer = null
  }
}

function clearSearch() {
  clearSearchTimer()
  searchToken += 1
  searchQuery.value = ''
  searchResults.value = []
  isSearching.value = false
  showDropdown.value = false
}

function onSearchInput() {
  clearSearchTimer()
  const q = searchQuery.value.trim()
  if (q.length < 2) {
    searchToken += 1
    searchResults.value = []
    isSearching.value = false
    showDropdown.value = false
    return
  }

  const currentToken = ++searchToken
  debounceTimer = window.setTimeout(async () => {
    isSearching.value = true
    try {
      const results = await searchLocation(q)
      if (currentToken !== searchToken) return
      searchResults.value = results
      showDropdown.value = results.length > 0
    } finally {
      if (currentToken === searchToken) {
        isSearching.value = false
      }
    }
  }, 380)
}

function onSearchEnter() {
  const first = searchResults.value[0]
  if (showDropdown.value && first) {
    selectLocation(first)
  }
}

function selectLocation(item: GeocodingResult) {
  searchQuery.value = item.display_name.split(',')[0] ?? item.display_name
  showDropdown.value = false
  mapStore.requestFlyTo({ center: [item.lon, item.lat], zoom: 12 })
}

function onPresetChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value) missionStore.applyPreset(value)
}

function handlePointerDownOutside(event: PointerEvent) {
  if (!showDropdown.value || !searchContainerRef.value) return
  if (!searchContainerRef.value.contains(event.target as Node)) {
    showDropdown.value = false
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && showDropdown.value) {
    showDropdown.value = false
  }
}

onMounted(() => {
  refreshHealth()
  window.addEventListener('pointerdown', handlePointerDownOutside)
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  clearSearchTimer()
  searchToken += 1
  window.removeEventListener('pointerdown', handlePointerDownOutside)
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <header
    class="fixed top-4 left-4 right-4 z-30 h-14 px-4 rounded-2xl glass-panel flex items-center justify-between gap-3 pointer-events-auto"
  >
    <!-- Left: Brand + Preset Scenarios -->
    <div class="flex items-center gap-3 min-w-0">
      <div class="flex items-center gap-2.5 shrink-0">
        <div
          class="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-[0_0_16px_rgba(6,182,212,0.45)]"
        >
          <Navigation class="w-4 h-4 text-slate-950 stroke-[2.5]" />
        </div>
        <div class="leading-tight">
          <div class="flex items-center gap-1.5">
            <span class="font-bold tracking-wider text-sm text-slate-50">PATHFINDER</span>
            <span
              class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
            >
              ROSPIN
            </span>
          </div>
          <p class="text-[10px] text-slate-400 hidden sm:block">
            Satellite Road Corridor Optimizer
          </p>
        </div>
      </div>

      <div class="h-6 w-px bg-slate-700/70 hidden md:block" />

      <div class="hidden md:flex items-center gap-1.5">
        <Sparkles class="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        <select
          :value="missionStore.activePresetId"
          aria-label="Preset Scenario"
          class="bg-slate-900/80 border border-slate-700/70 hover:border-cyan-500/50 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-400 cursor-pointer"
          @change="onPresetChange"
        >
          <option v-for="preset in PRESET_SCENARIOS" :key="preset.id" :value="preset.id">
            {{ preset.name }} ({{ preset.region }})
          </option>
        </select>
      </div>
    </div>

    <!-- Center: Geocoding Search -->
    <div ref="searchContainerRef" class="relative flex-1 max-w-md">
      <div class="relative flex items-center">
        <Search class="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          v-model="searchQuery"
          type="text"
          aria-label="Search location"
          placeholder="Jump to region or city (e.g. Brașov, Făgăraș)..."
          class="w-full bg-slate-900/75 border border-slate-700/70 rounded-xl pl-8 pr-8 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70 focus:ring-2 focus:ring-cyan-500/20 transition-all"
          @input="onSearchInput"
          @focus="showDropdown = searchResults.length > 0"
          @keydown.enter.prevent="onSearchEnter"
        />
        <span
          v-if="isSearching"
          class="absolute right-3 w-3 h-3 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin"
        />
        <button
          v-else-if="searchQuery"
          type="button"
          title="Clear search"
          class="absolute right-2 p-1 rounded-md text-slate-400 hover:text-slate-100 transition-colors"
          @click="clearSearch"
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>

      <div
        v-if="showDropdown"
        class="absolute left-0 right-0 mt-1.5 rounded-xl glass-panel border border-slate-700/80 overflow-hidden shadow-2xl z-50"
      >
        <button
          v-for="(item, idx) in searchResults"
          :key="`${item.lon}-${item.lat}-${idx}`"
          type="button"
          class="w-full px-3 py-2 text-left text-xs hover:bg-cyan-500/15 flex items-start gap-2 border-b border-slate-800/80 last:border-none transition-colors"
          @click="selectLocation(item)"
        >
          <MapPin class="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
          <div class="min-w-0">
            <p class="text-slate-100 truncate">{{ item.display_name }}</p>
            <p class="text-[10px] font-mono text-slate-400">
              {{ formatCoord(item.lon, item.lat) }}
            </p>
          </div>
        </button>
      </div>
    </div>

    <!-- Right: 2D/3D Toggle, Swipe Compare & Backend Status -->
    <div class="flex items-center gap-2.5 shrink-0">
      <div class="flex items-center p-0.5 rounded-xl bg-slate-900/85 border border-slate-700/70">
        <button
          type="button"
          class="px-2.5 py-1 rounded-lg text-xs font-mono font-medium transition-all"
          :class="!mapStore.is3D ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-slate-200'"
          @click="mapStore.is3D && mapStore.toggle3D()"
        >
          2D
        </button>
        <button
          type="button"
          class="px-2.5 py-1 rounded-lg text-xs font-mono font-medium flex items-center gap-1 transition-all"
          :class="mapStore.is3D ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-slate-200'"
          @click="!mapStore.is3D && mapStore.toggle3D()"
        >
          <Box class="w-3 h-3" />
          3D
        </button>
      </div>

      <button
        type="button"
        :disabled="mapStore.layers.length < 2"
        title="Compare two satellite layers side-by-side"
        class="px-2.5 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-all disabled:opacity-35 disabled:cursor-not-allowed"
        :class="
          mapStore.swipeEnabled
            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
            : 'bg-slate-900/80 border-slate-700/70 text-slate-300 hover:border-slate-500'
        "
        @click="mapStore.toggleSwipe()"
      >
        <Columns2 class="w-3.5 h-3.5" />
        <span class="hidden lg:inline">Swipe</span>
      </button>

      <button
        type="button"
        :disabled="isCheckingHealth"
        :title="
          backendStatus === 'mock'
            ? 'Running with local mock simulator'
            : backendStatus === 'online'
              ? 'Connected to FastAPI backend — click to re-check'
              : 'FastAPI backend unreachable — click to retry'
        "
        class="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-mono border transition-colors"
        :class="
          backendStatus === 'mock'
            ? 'bg-amber-500/10 border-amber-500/30 text-amber-300 cursor-default'
            : backendStatus === 'online'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer'
              : 'bg-rose-500/10 border-rose-500/35 text-rose-300 hover:bg-rose-500/20 cursor-pointer'
        "
        @click="refreshHealth"
      >
        <RefreshCw v-if="isCheckingHealth" class="w-3 h-3 animate-spin" />
        <span
          v-else
          class="w-1.5 h-1.5 rounded-full"
          :class="
            backendStatus === 'mock'
              ? 'bg-amber-400 animate-pulse'
              : backendStatus === 'online'
                ? 'bg-emerald-400 animate-pulse'
                : 'bg-rose-400'
          "
        />
        <span>
          {{
            backendStatus === 'mock'
              ? 'DEMO SIM'
              : backendStatus === 'online'
                ? 'API LIVE'
                : 'API OFFLINE'
          }}
        </span>
      </button>
    </div>
  </header>
</template>