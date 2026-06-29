import * as THREE from 'three'
import type { RenderStyle, StyleInstance, StyleContext } from '../core/types'
import { setupHDRI } from '../core/env'
import { loadPBRSet, setRepeat } from '../core/assets'
import { terrainGeometry, grassGeometry, buildScatter } from '../core/geometry'
import { disposeAll } from '../core/proceduralScene'
import { placeRealModels } from '../core/models'

export const realmodels: RenderStyle = {
  id: 'realmodels',
  name: 'Real CC0 Models',
  description: 'Actual detailed Poly Haven GLB models (fir sapling, boulder, anthurium) with their own PBR materials, HDRI lit.',
  perf: 'glTF PBR · medium-high',
  async build(ctx: StyleContext): Promise<StyleInstance> {
    const { renderer, layout } = ctx
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.0

    const scene = new THREE.Scene()
    const env = await setupHDRI(renderer, scene, { background: true })

    const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = []

    // Ground: procedural terrain w/ real grass PBR so models sit on something real.
    const grass = await loadPBRSet('grass')
    setRepeat(grass, 14)
    const terGeo = terrainGeometry(96)
    const terMat = new THREE.MeshStandardMaterial({
      map: grass.map,
      normalMap: grass.normalMap,
      roughnessMap: grass.roughnessMap,
      aoMap: grass.aoMap,
    })
    const terrain = new THREE.Mesh(terGeo, terMat)
    terrain.receiveShadow = true
    scene.add(terrain)
    disposables.push(terGeo, terMat)

    // grass billboards for ground cover
    const grassGeo = grassGeometry()
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x6f9e4a, roughness: 0.9, side: THREE.DoubleSide })
    scene.add(buildScatter(layout, grassGeo, grassMat, 'grass'))
    disposables.push(grassGeo, grassMat)

    // Load + place real GLB models (hero tree/rock + plant/rock scatter)
    const placed = await placeRealModels(scene, layout)

    const sun = new THREE.DirectionalLight(0xfff1dc, 1.3)
    sun.position.set(14, 20, 8)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.far = 90
    const sc = sun.shadow.camera as THREE.OrthographicCamera
    sc.left = sc.bottom = -34
    sc.right = sc.top = 34
    sun.shadow.bias = -0.0004
    scene.add(sun)

    return {
      scene,
      dispose() {
        disposeAll(disposables)
        env.dispose()
        for (const t of Object.values(grass)) t?.dispose()
        placed.dispose()
      },
    }
  },
}
