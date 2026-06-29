// Shared scene layout — every style places objects identically for a fair comparison.
// Deterministic seeded PRNG so the scatter is identical across reloads & styles.

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Rolling-terrain heightfield. Shared by terrain meshes AND object placement so
// everything sits on the same ground. Domain is roughly [-TERRAIN_SIZE/2, +half].
export const TERRAIN_SIZE = 60

export function terrainHeight(x: number, z: number): number {
  // Layered sines → smooth rolling hills, no asset needed.
  let h = 0
  h += Math.sin(x * 0.08) * Math.cos(z * 0.07) * 2.6
  h += Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17 - 0.6) * 1.1
  h += Math.sin((x + z) * 0.045) * 1.8
  h += Math.sin(x * 0.4) * Math.sin(z * 0.37) * 0.35
  // gentle bowl so the camera framing reads as a vignette
  const r = Math.sqrt(x * x + z * z)
  h -= Math.max(0, (r - 18)) * 0.12
  return h
}

export interface ScatterItem {
  kind: 'rock' | 'plant' | 'grass'
  x: number
  z: number
  y: number
  scale: number
  rotY: number
}

export interface SceneLayout {
  tree: { x: number; z: number; y: number; scale: number; rotY: number }
  rock: { x: number; z: number; y: number; scale: number; rotY: number }
  scatter: ScatterItem[]
}

export function buildLayout(): SceneLayout {
  const rng = mulberry32(1337)

  const tree = { x: -3.5, z: 1.0, y: 0, scale: 1, rotY: 0.4 }
  tree.y = terrainHeight(tree.x, tree.z)

  const rock = { x: 4.2, z: -2.5, y: 0, scale: 1, rotY: 1.1 }
  rock.y = terrainHeight(rock.x, rock.z)

  const scatter: ScatterItem[] = []
  const kinds: ScatterItem['kind'][] = ['rock', 'plant', 'grass']
  const counts = { rock: 14, plant: 22, grass: 60 }
  for (const kind of kinds) {
    const n = counts[kind]
    for (let i = 0; i < n; i++) {
      // distribute in a disc, avoid the very center where hero props live
      const ang = rng() * Math.PI * 2
      const rad = 3 + rng() * 22
      const x = Math.cos(ang) * rad + (rng() - 0.5) * 3
      const z = Math.sin(ang) * rad + (rng() - 0.5) * 3
      const y = terrainHeight(x, z)
      const baseScale = kind === 'rock' ? 0.5 : kind === 'plant' ? 0.7 : 0.9
      scatter.push({
        kind,
        x,
        z,
        y,
        scale: baseScale * (0.6 + rng() * 0.9),
        rotY: rng() * Math.PI * 2,
      })
    }
  }
  return { tree, rock, scatter }
}

// Fixed camera framing — shared start position; OrbitControls lets the user drag.
export const CAMERA_START = { x: 0, y: 8, z: 18 }
export const CAMERA_TARGET = { x: 0, y: 2, z: 0 }
