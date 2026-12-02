import type { MissionRequestPayload, RouteCandidate } from '@/types/mission'

function sanitizeFilenameSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_') || 'route'
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadGeoJSON(route: RouteCandidate) {
  const safeId = sanitizeFilenameSegment(route.id)
  const payload = {
    type: 'FeatureCollection',
    features: [
      {
        ...route.geojson,
        properties: {
          ...route.geojson.properties,
          name: route.name,
          ...route.metrics,
        },
      },
    ],
  }
  triggerDownload(
    JSON.stringify(payload, null, 2),
    `pathfinder-${safeId}.geojson`,
    'application/geo+json'
  )
}

export function downloadGPX(route: RouteCandidate) {
  const safeId = sanitizeFilenameSegment(route.id)
  const trackPoints = route.profile
    .map(
      (s) =>
        `      <trkpt lat="${s.coord[1].toFixed(6)}" lon="${s.coord[0].toFixed(6)}"><ele>${s.elevation_m.toFixed(1)}</ele></trkpt>`
    )
    .join('\n')

  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Pathfinder-ROSPIN" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${escapeXml(route.name)}</name>
    <trkseg>
${trackPoints}
    </trkseg>
  </trk>
</gpx>`

  triggerDownload(gpx, `pathfinder-${safeId}.gpx`, 'application/gpx+xml')
}

export function downloadReportJSON(
  request: MissionRequestPayload,
  route: RouteCandidate
) {
  const safeId = sanitizeFilenameSegment(route.id)
  const report = {
    generated_at: new Date().toISOString(),
    parameters: request,
    selected_route: {
      id: route.id,
      name: route.name,
      metrics: route.metrics,
    },
  }
  triggerDownload(
    JSON.stringify(report, null, 2),
    `pathfinder-report-${safeId}.json`,
    'application/json'
  )
}