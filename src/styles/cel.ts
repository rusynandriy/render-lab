import * as THREE from 'three'
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js'
import type { RenderStyle, StyleInstance, StyleContext } from '../core/types'
import { assembleScene, disposeAll } from '../core/proceduralScene'
import { gradientSky } from '../core/sky'
import type { Role } from '../core/geometry'

function gradientMap(steps = 3): THREE.DataTexture {
  const data = new Uint8Array(steps)
  for (let i = 0; i < steps; i++) data[i] = Math.round((i / (steps - 1)) * 255)
  const tex = new THREE.DataTexture(data, steps, 1, THREE.RedFormat)
  tex.minFilter = tex.magFilter = THREE.NearestFilter
  tex.needsUpdate = true
  return tex
}

const COLORS: Record<Role, number> = {
  terrain: 0x7bb04a,
  trunk: 0x7a5230,
  foliage: 0x4f9a3a,
  rock: 0x9a9a94,
  plant: 0x5fb046,
  grass: 0x84bf52,
}

export const cel: RenderStyle = {
  id: 'cel',
  name: 'Cel / Toon',
  description: 'Crisp banded toon shading + inverted-hull outline pass. Deliberately stylized — reads as art, not AI slop.',
  perf: 'Toon + outline · cheap',
  async build(ctx: StyleContext): Promise<StyleInstance> {
    const { renderer } = ctx
    renderer.toneMapping = THREE.NoToneMapping
    renderer.toneMappingExposure = 1

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x9fd0e8)
    scene.add(gradientSky(0x8ec6ec, 0xe6f3f7))

    const grad = gradientMap(3)
    const factory = (role: Role): THREE.Material => {
      const mat = new THREE.MeshToonMaterial({
        color: COLORS[role],
        gradientMap: grad,
        ...(role === 'plant' || role === 'grass' ? { side: THREE.DoubleSide } : {}),
      })
      // thin double-sided billboards get swallowed by the inverted-hull outline → skip them
      if (role === 'plant' || role === 'grass') {
        mat.userData.outlineParameters = { visible: false }
      }
      return mat
    }

    const { group, disposables } = assembleScene(ctx.layout, factory, { terrainSegments: 64 })
    scene.add(group)
    disposables.push(grad)

    const hemi = new THREE.HemisphereLight(0xddeeff, 0x4a5a3a, 1.0)
    scene.add(hemi)
    const sun = new THREE.DirectionalLight(0xffffff, 2.4)
    sun.position.set(12, 16, 8)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.far = 80
    const sc = sun.shadow.camera as THREE.OrthographicCamera
    sc.left = sc.bottom = -30
    sc.right = sc.top = 30
    scene.add(sun)

    const outline = new OutlineEffect(renderer, {
      defaultThickness: 0.0042,
      defaultColor: [0.05, 0.06, 0.08],
      defaultAlpha: 1,
    })

    return {
      scene,
      render(r, cam) {
        outline.render(scene, cam)
      },
      dispose() {
        disposeAll(disposables)
      },
    }
  },
}
