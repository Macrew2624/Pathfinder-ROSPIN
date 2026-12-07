import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const scenarioPath = new URL('../frontend/src/mocks/scenarios.json', import.meta.url)
const scenarios = JSON.parse(readFileSync(fileURLToPath(scenarioPath), 'utf8'))

function distanceMeters(first, second) {
  const radians = (degrees) => (degrees * Math.PI) / 180
  const [lon1, lat1] = first.map(radians)
  const [lon2, lat2] = second.map(radians)
  const deltaLat = lat2 - lat1
  const deltaLon = lon2 - lon1
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2
  return 6_371_008.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

test('example scenarios have unique IDs', () => {
  const ids = scenarios.map((scenario) => scenario.id)
  assert.equal(new Set(ids).size, scenarios.length)
})

for (const scenario of scenarios) {
  test(`${scenario.name} has a valid AOI and route endpoints`, () => {
    const [west, south, east, north] = scenario.bbox
    assert.ok(-180 <= west && west < east && east <= 180)
    assert.ok(-90 <= south && south < north && north <= 90)
    assert.ok(scenario.start[0] >= west && scenario.start[0] <= east)
    assert.ok(scenario.start[1] >= south && scenario.start[1] <= north)
    assert.ok(scenario.end[0] >= west && scenario.end[0] <= east)
    assert.ok(scenario.end[1] >= south && scenario.end[1] <= north)
    assert.ok(distanceMeters(scenario.start, scenario.end) >= 50)
    assert.ok(scenario.resolution > 0 && scenario.resolution <= 1000)
    assert.ok(scenario.cloudCover >= 0 && scenario.cloudCover <= 100)
  })
}
