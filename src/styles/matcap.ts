import * as THREE from 'three'
import type { RenderStyle, StyleInstance, StyleContext } from '../core/types'
import { assembleScene, disposeAll } from '../core/proceduralScene'
import { gradientSky } from '../core/sky'
import type { Role } from '../core/geometry'

// Procedurally bake a clay/sculpt matcap onto a canvas (no asset download).
function makeMatcap(base: string, highlight: string, shadow: string): THREE.CanvasTexture {
  const s = 256
  const cv = document.createElement('canvas')
  cv.width = cv.height = s
  const c = cv.getContext('2d')!
  c.fillStyle = shadow
  c.fillRect(0, 0, s, s)
  // main sphere shading: radial gradient offset toward upper-left light
  const g = c.createRadialGradient(s * 0.38, s * 0.34, s * 0.05, s * 0.5, s * 0.5, s * 0.55)
  g.addColorStop(0, highlight)
  g.addColorStop(0.35, base)
  g.addColorStop(0.85, shadow)
  g.addColorStop(1, '#000000')
  c.fillStyle = g
  c.beginPath()
  c.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2)
  c.fill()
  // soft rim light bottom-right
  const rim = c.createRadialGradient(s * 0.7, s * 0.74, s * 0.02, s * 0.7, s * 0.74, s * 0.3)
  rim.addColorStop(0, 'rgba(255,255,255,0.28)')
  rim.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = rim
  c.beginPath()
  c.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2)
  c.fill()
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export const matcap: RenderStyle = {
  id: 'matcap',
  name: 'Matcap / Clay',
  description: 'Material-capture shading baked from a sphere — uniform sculpt/clay look, zero runtime lighting cost.',
  perf: 'Matcap · very cheap',
  async build(ctx: StyleContext): Promise<StyleInstance> {
    const { renderer } = ctx
    renderer.toneMapping = THREE.NoToneMapping

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x2b2f3a)
    scene.add(gradientSky(0x3a4150, 0x20242e))

    const clay = makeMatcap('#c9a98a', '#fbeede', '#5a4636')
    const green = makeMatcap('#7fae5c', '#d8f0b0', '#324d24')
    const stone = makeMatcap('#9a9a98', '#e8e8e6', '#3c3c40')

    const pick: Record<Role, THREE.Texture> = {
      terrain: clay,
      trunk: clay,
      foliage: green,
      rock: stone,
      plant: green,
      grass: green,
    }
    const factory = (role: Role): THREE.Material =>
      new THREE.MeshMatcapMaterial({
        matcap: pick[role],
        ...(role === 'plant' || role === 'grass' ? { side: THREE.DoubleSide } : {}),
      })

    const { group, disposables } = assembleScene(ctx.layout, factory, { terrainSegments: 80 })
    scene.add(group)
    disposables.push(clay, green, stone)

    return {
      scene,
      dispose() {
        disposeAll(disposables)
      },
    }
  },
}
