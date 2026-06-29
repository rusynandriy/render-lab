import * as THREE from 'three'
import type { RenderStyle, StyleInstance, StyleContext } from '../core/types'
import { assembleScene, disposeAll } from '../core/proceduralScene'
import { gradientSky } from '../core/sky'
import type { Role } from '../core/geometry'

const COLORS: Record<Role, number> = {
  terrain: 0x6a8d4a,
  trunk: 0x6b4a2f,
  foliage: 0x4f7c3a,
  rock: 0x8a8a86,
  plant: 0x5a9a44,
  grass: 0x76a84e,
}

export const lowpoly: RenderStyle = {
  id: 'lowpoly',
  name: 'Low-Poly Flat',
  description: 'Flat vertex colors, basic hemisphere + sun. The "before" baseline.',
  perf: 'Flat-shaded · very cheap',
  async build(ctx: StyleContext): Promise<StyleInstance> {
    const { renderer } = ctx
    renderer.toneMapping = THREE.NoToneMapping
    renderer.toneMappingExposure = 1

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x8fbcd4)
    scene.add(gradientSky(0x7fb2e6, 0xcfe6f2))

    const factory = (role: Role): THREE.Material =>
      new THREE.MeshStandardMaterial({
        color: COLORS[role],
        flatShading: true,
        roughness: 1,
        metalness: 0,
        ...(role === 'plant' || role === 'grass'
          ? { side: THREE.DoubleSide, transparent: false }
          : {}),
      })

    const { group, disposables } = assembleScene(ctx.layout, factory, { terrainSegments: 48 })
    scene.add(group)

    const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x5a4a36, 1.1)
    scene.add(hemi)
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.0)
    sun.position.set(12, 18, 8)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.near = 1
    sun.shadow.camera.far = 80
    const sc = sun.shadow.camera as THREE.OrthographicCamera
    sc.left = sc.bottom = -30
    sc.right = sc.top = 30
    scene.add(sun)

    return {
      scene,
      dispose() {
        disposeAll(disposables)
      },
    }
  },
}
