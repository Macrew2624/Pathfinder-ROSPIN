import { distance, point } from '@turf/turf'
import type {
  BBox,
  LngLat,
  OverlayImageLayer,
  RasterLayerKey,
} from '@/types/geo'
import type {
  ConvergencePoint,
  ElevationSample,
  MissionRequestPayload,
  MissionResultResponse,
  PresetScenario,
  RouteCandidate,
} from '@/types/mission'
import { bboxToImageBounds } from '@/utils/utmEstimator'

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'fagaras-default',
    name: 'Făgăraș Foothills',
    region: 'Brașov · README Default',
    description: 'Default AOI from data_acquisition/obtain_data.py across mixed foothills and forest.',
    bbox: [24.9, 45.8, 25.1, 46.0],
    start: [24.94, 45.84],
    end: [25.06, 45.96],
    resolution: 10,
    cloudCover: 30,
  },
  {
    id: 'poiana-pass',
    name: 'Brașov – Poiana Pass',
    region: 'Postăvaru Massif',
    description: 'Steep mountain corridor where DEM slope constraints strongly shape the route.',
    bbox: [25.48, 45.56, 25.66, 45.69],
    start: [25.58, 45.645],
    end: [25.545, 45.595],
    resolution: 10,
    cloudCover: 25,
  },
  {
    id: 'olt-crossing',
    name: 'Olt Valley Corridor',
    region: 'Făgăraș Depression',
    description: 'River floodplain scenario emphasizing Sentinel-1 SAR wetland avoidance.',
    bbox: [24.75, 45.78, 24.98, 45.92],
    start: [24.8, 45.82],
    end: [24.94, 45.89],
    resolution: 20,
    cloudCover: 35,
  },
]

const LAND_COVERS = ['Grassland', 'Mixed Forest', 'Cropland', 'Shrubland', 'Bare Soil', 'Riparian Buffer']

function pseudoNoise(x: number, y: number, seed: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453
  return s - Math.floor(s)
}

function smoothNoise(x: number, y: number, seed: number): number {
  const v1 = Math.sin(x * 0.045 + seed) * Math.cos(y * 0.045 - seed * 0.7)
  const v2 = Math.sin((x + y) * 0.025 + seed * 1.4) * 0.6
  const v3 = Math.cos((x - y) * 0.075 - seed * 0.3) * 0.35
  const raw = (v1 + v2 + v3 + 2.0) / 4.0
  return Math.max(0, Math.min(1, raw + (pseudoNoise(x, y, seed) - 0.5) * 0.08))
}

function interpolatePalette(t: number, stops: [number, number, number][]): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t))
  const scaled = clamped * (stops.length - 1)
  const idx = Math.min(stops.length - 2, Math.floor(scaled))
  const frac = scaled - idx
  const c0 = stops[idx]!
  const c1 = stops[idx + 1]!
  return [
    Math.round(c0[0] + (c1[0] - c0[0]) * frac),
    Math.round(c0[1] + (c1[1] - c0[1]) * frac),
    Math.round(c0[2] + (c1[2] - c0[2]) * frac),
  ]
}

const LAYER_PALETTES: Record<RasterLayerKey, [number, number, number][]> = {
  sentinel2_rgb: [
    [22, 48, 34],
    [45, 84, 52],
    [102, 118, 72],
    [156, 145, 112],
    [205, 200, 192],
  ],
  sentinel2_ndvi: [
    [124, 65, 36],
    [214, 189, 88],
    [120, 198, 121],
    [35, 132, 67],
    [0, 69, 41],
  ],
  sentinel2_scl: [
    [30, 64, 175],
    [22, 163, 74],
    [202, 138, 4],
    [148, 163, 184],
    [226, 232, 240],
  ],
  sentinel1_sar: [
    [10, 14, 24],
    [38, 52, 74],
    [94, 118, 145],
    [176, 196, 214],
    [241, 245, 249],
  ],
  dem_elevation: [
    [18, 78, 92],
    [42, 157, 143],
    [233, 196, 106],
    [244, 162, 97],
    [231, 111, 81],
  ],
  dem_slope: [
    [16, 185, 129],
    [132, 204, 22],
    [245, 158, 11],
    [249, 115, 22],
    [225, 29, 72],
  ],
  cost_surface: [
    [6, 182, 212],
    [16, 185, 129],
    [250, 204, 21],
    [249, 115, 22],
    [244, 63, 94],
  ],
}

function createProceduralLayerPng(key: RasterLayerKey, seed: number): string {
  if (typeof document === 'undefined') return ''
  const size = 180
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  const img = ctx.createImageData(size, size)
  const palette = LAYER_PALETTES[key]

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let val = smoothNoise(x, y, seed)
      if (key === 'sentinel2_scl') {
        val = Math.floor(val * 5) / 4
      }
      const [r, g, b] = interpolatePalette(val, palette)
      const offset = (y * size + x) * 4
      img.data[offset] = r
      img.data[offset + 1] = g
      img.data[offset + 2] = b
      img.data[offset + 3] = 225
    }
  }

  ctx.putImageData(img, 0, 0)
  return canvas.toDataURL('image/png')
}

function clampToBbox(coord: LngLat, bbox: BBox): LngLat {
  const [w, s, e, n] = bbox
  const padX = (e - w) * 0.02
  const padY = (n - s) * 0.02
  return [
    Math.max(w + padX, Math.min(e - padX, coord[0])),
    Math.max(s + padY, Math.min(n - padY, coord[1])),
  ]
}

function buildRouteCandidate(
  payload: MissionRequestPayload,
  spec: {
    id: string
    name: string
    tag: string
    color: string
    curveAmp: number
    freq: number
    phase: number
    slopeFactor: number
    costBase: number
    forestPct: number
  }
): RouteCandidate {
  const { start, end, bbox } = payload
  const samplesCount = 72
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const lenDeg = Math.hypot(dx, dy) || 0.01
  const perpX = -dy / lenDeg
  const perpY = dx / lenDeg

  const coords: LngLat[] = []
  for (let i = 0; i <= samplesCount; i++) {
    const t = i / samplesCount
    const envelope = Math.sin(Math.PI * t)
    const offset =
      envelope *
      spec.curveAmp *
      lenDeg *
      (Math.sin(t * Math.PI * spec.freq + spec.phase) +
        0.35 * Math.cos(t * Math.PI * (spec.freq + 1.5)))
    const raw: LngLat = [
      start[0] + dx * t + perpX * offset,
      start[1] + dy * t + perpY * offset,
    ]
    coords.push(i === 0 ? start : i === samplesCount ? end : clampToBbox(raw, bbox))
  }

  const profile: ElevationSample[] = []
  let cumDistM = 0
  let totalGainM = 0
  let maxSlope = 0
  let slopeSum = 0

  for (let i = 0; i < coords.length; i++) {
    const curr = coords[i]!
    const prev = i > 0 ? coords[i - 1]! : curr
    const segM = i === 0 ? 0 : distance(point(prev), point(curr), { units: 'meters' })
    cumDistM += segM

    const t = i / (coords.length - 1)
    const elev =
      540 +
      260 * Math.sin(t * Math.PI) * spec.slopeFactor +
      58 * Math.sin(t * Math.PI * 3.5 + spec.phase) +
      22 * Math.cos(t * Math.PI * 7)

    let slopeDeg = 0
    if (i > 0 && segM > 0.5) {
      const prevElev = profile[i - 1]!.elevation_m
      const dElev = elev - prevElev
      if (dElev > 0) totalGainM += dElev
      slopeDeg = Math.abs((Math.atan2(dElev, segM) * 180) / Math.PI)
    }

    maxSlope = Math.max(maxSlope, slopeDeg)
    slopeSum += slopeDeg

    const lcIdx = Math.floor(Math.abs(Math.sin(t * 9 + spec.phase)) * LAND_COVERS.length) % LAND_COVERS.length
    profile.push({
      dist_m: Math.round(cumDistM),
      elevation_m: Number(elev.toFixed(1)),
      slope_deg: Number(slopeDeg.toFixed(2)),
      land_cover: LAND_COVERS[lcIdx]!,
      coord: curr,
    })
  }

  const straightKm = distance(point(start), point(end), { units: 'kilometers' })
  const lengthKm = cumDistM / 1000
  const weightPenalty =
    (payload.weights.slope * 0.4 +
      payload.weights.vegetation * 0.25 +
      payload.weights.water * 0.2 +
      payload.weights.length * 0.15) /
    100

  return {
    id: spec.id,
    name: spec.name,
    tag: spec.tag,
    color: spec.color,
    geojson: {
      type: 'Feature',
      properties: { id: spec.id, name: spec.name },
      geometry: {
        type: 'LineString',
        coordinates: coords,
      },
    },
    metrics: {
      length_km: Number(lengthKm.toFixed(2)),
      straight_line_km: Number(straightKm.toFixed(2)),
      elevation_gain_m: Math.round(totalGainM),
      max_slope_deg: Number(maxSlope.toFixed(1)),
      avg_slope_deg: Number((slopeSum / profile.length).toFixed(1)),
      cost_score: Number((spec.costBase * (0.85 + weightPenalty * 0.3)).toFixed(1)),
      forest_overlap_pct: spec.forestPct,
    },
    profile,
  }
}

function buildConvergence(seedCost: number): ConvergencePoint[] {
  const points: ConvergencePoint[] = []
  let best = seedCost * 1.95
  for (let i = 1; i <= 80; i++) {
    const decay = Math.exp(-i / 18)
    best = Math.max(seedCost, seedCost + seedCost * 0.95 * decay + Math.sin(i * 0.7) * 1.1)
    const avg = best + seedCost * 0.45 * Math.exp(-i / 28) + 2.5
    points.push({
      iteration: i,
      best_cost: Number(best.toFixed(2)),
      avg_cost: Number(avg.toFixed(2)),
    })
  }
  return points
}

export function generateMockMissionResult(
  jobId: string,
  payload: MissionRequestPayload
): MissionResultResponse {
  const bounds = bboxToImageBounds(payload.bbox)
  const seedBase = Math.abs(payload.bbox[0] * 13 + payload.bbox[1] * 7)

  const routes: RouteCandidate[] = [
    buildRouteCandidate(payload, {
      id: 'route-balanced',
      name: 'Optimal Balanced',
      tag: 'Recommended',
      color: '#06B6D4',
      curveAmp: 0.16,
      freq: 1.5,
      phase: 0.2,
      slopeFactor: 0.82,
      costBase: 142.4,
      forestPct: 18,
    }),
    buildRouteCandidate(payload, {
      id: 'route-low-slope',
      name: 'Lowest Grade (DEM)',
      tag: 'Min Slope',
      color: '#10B981',
      curveAmp: 0.28,
      freq: 2.1,
      phase: -1.1,
      slopeFactor: 0.56,
      costBase: 151.8,
      forestPct: 24,
    }),
    buildRouteCandidate(payload, {
      id: 'route-shortest',
      name: 'Direct Corridor',
      tag: 'Shortest',
      color: '#F59E0B',
      curveAmp: 0.06,
      freq: 1.0,
      phase: 1.4,
      slopeFactor: 1.18,
      costBase: 168.5,
      forestPct: 37,
    }),
  ]

  const layers: Omit<OverlayImageLayer, 'visible' | 'opacity'>[] = [
    {
      key: 'cost_surface',
      label: 'Composite Cost Surface',
      sensor: 'Metaheuristic Input',
      description: 'Weighted traversal cost combining DEM slope, Sentinel-2 NDVI/SCL and Sentinel-1 SAR.',
      url: createProceduralLayerPng('cost_surface', seedBase + 1),
      bounds,
      legendColors: ['#06B6D4', '#10B981', '#FACC15', '#F97316', '#F43F5E'],
      legendLabels: ['Low Cost', 'High Cost'],
    },
    {
      key: 'sentinel2_rgb',
      label: 'Sentinel-2 True Color',
      sensor: 'S2 L2A · B04/B03/B02',
      description: 'Least-cloudy optical mosaic within the selected date window and cloud limit.',
      url: createProceduralLayerPng('sentinel2_rgb', seedBase + 2),
      bounds,
      legendColors: ['#163022', '#2D5434', '#667648', '#9C9170', '#CDC8C0'],
      legendLabels: ['Dense Forest', 'Bare / Urban'],
    },
    {
      key: 'sentinel2_ndvi',
      label: 'Vegetation Index (NDVI)',
      sensor: 'S2 L2A · (B08-B04)/(B08+B04)',
      description: 'Identifies dense forests and sensitive biomass corridors.',
      url: createProceduralLayerPng('sentinel2_ndvi', seedBase + 3),
      bounds,
      legendColors: ['#7C4124', '#D6BD58', '#78C679', '#238443', '#004529'],
      legendLabels: ['Barren', 'Dense Canopy'],
    },
    {
      key: 'sentinel2_scl',
      label: 'Scene Classification (SCL)',
      sensor: 'S2 L2A · Band SCL',
      description: 'Discrete land-cover classes including water bodies, vegetation and shadows.',
      url: createProceduralLayerPng('sentinel2_scl', seedBase + 4),
      bounds,
      legendColors: ['#1E40AF', '#16A34A', '#CA8A04', '#94A3B8'],
      legendLabels: ['Water', 'Cleared'],
    },
    {
      key: 'sentinel1_sar',
      label: 'Radar Backscatter (SAR)',
      sensor: 'S1 GRD · VV / VH',
      description: 'All-weather radar highlighting surface moisture, wetlands and terrain roughness.',
      url: createProceduralLayerPng('sentinel1_sar', seedBase + 5),
      bounds,
      legendColors: ['#0A0E18', '#26344A', '#5E7691', '#F1F5F9'],
      legendLabels: ['Water / Smooth', 'Rough / Built'],
    },
    {
      key: 'dem_elevation',
      label: 'Elevation (GLO-30)',
      sensor: 'Copernicus DEM 30m',
      description: 'Digital elevation model resampled to local UTM grid.',
      url: createProceduralLayerPng('dem_elevation', seedBase + 6),
      bounds,
      legendColors: ['#124E5C', '#2A9D8F', '#E9C46A', '#F4A261', '#E76F51'],
      legendLabels: ['Low Elev.', 'High Peaks'],
    },
    {
      key: 'dem_slope',
      label: 'Terrain Slope',
      sensor: 'Derived from DEM',
      description: 'Local inclination in degrees used to penalize steep road grades.',
      url: createProceduralLayerPng('dem_slope', seedBase + 7),
      bounds,
      legendColors: ['#10B981', '#84CC16', '#F59E0B', '#F97316', '#E11D48'],
      legendLabels: ['0° Flat', '30°+ Steep'],
    },
  ]

  return {
    job_id: jobId,
    endpoints_geojson: {
      type: 'Feature',
      properties: { name: 'planned_road_endpoints' },
      geometry: {
        type: 'LineString',
        coordinates: [payload.start, payload.end],
      },
    },
    routes,
    convergence: buildConvergence(routes[0]!.metrics.cost_score),
    layers,
  }
}