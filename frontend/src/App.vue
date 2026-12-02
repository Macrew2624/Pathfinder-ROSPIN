<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import AnalyticsDrawer from '@/components/analytics/AnalyticsDrawer.vue'
import TopCommandBar from '@/components/layout/TopCommandBar.vue'
import CoordinateHUD from '@/components/map/CoordinateHUD.vue'
import MapCanvas from '@/components/map/MapCanvas.vue'
import SwipeCompareOverlay from '@/components/map/SwipeCompareOverlay.vue'
import LayerInspectorDock from '@/components/panels/LayerInspectorDock.vue'
import MissionPanel from '@/components/panels/MissionPanel.vue'
import PipelineStepper from '@/components/telemetry/PipelineStepper.vue'
import { useMapStore } from '@/stores/useMapStore'

const mapStore = useMapStore()

function handleGlobalKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && mapStore.interactionMode !== 'pan') {
    mapStore.interactionMode = 'pan'
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
})
</script>

<template>
  <main class="relative h-[100dvh] w-screen overflow-hidden bg-[#070B12]">
    <!-- Full-viewport 2D/3D MapLibre canvas -->
    <div class="absolute inset-0 z-0">
      <MapCanvas />
    </div>

    <!-- Split-Screen Satellite Layer Swipe Overlay -->
    <SwipeCompareOverlay v-if="mapStore.swipeEnabled" />

    <!-- Floating HUD overlay -->
    <div class="relative z-10 w-full h-full pointer-events-none">
      <TopCommandBar />
      <MissionPanel />
      <LayerInspectorDock />
      <PipelineStepper />
      <CoordinateHUD />
      <AnalyticsDrawer />
    </div>
  </main>
</template>