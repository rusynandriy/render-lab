import * as THREE from 'three'
import type { RenderStyle, StyleInstance, StyleContext } from '../core/types'
import { assembleScene, disposeAll } from '../core/proceduralScene'
import { setupHDRI } from '../core/env'
import { loadPBRSet, setRepeat } from '../core/assets'
import type { Role } from '../core/geometry'

export const pbr: RenderStyle = {
  id: 'pbr',
  name: 'PBR + HDRI IBL',
  description: 'Procedural geo, real PBR texture sets (albedo/normal/rough/AO) + HDRI image-based lighting, ACES tonemap.',
  perf: 'PBR + IBL · medium',
  async build(ctx: StyleContext): Promise<StyleInstance> {
    const { renderer } = ctx
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.0

    const scene = new THREE.Scene()
    const env = await setupHDRI(renderer, scene, { background: true, backgroundBlur: 0.0 })

    // Real PBR texture sets
    const [grass, rock, bark] = await Promise.all([
      loadPBRSet('grass'),
      loadPBRSet('rock'),
      loadPBRSet('bark'),
    ])
    setRepeat(grass, 14)
    setRepeat(rock, 2)
    setRepeat(bark, 2)

    const extraDisposables: THREE.Material[] = []

    const factory = (role: Role): THREE.Material => {
      let mat: THREE.MeshStandardMaterial
      switch (role) {
        case 'terrain':
          mat = new THREE.MeshStandardMaterial({
            map: grass.map,
            normalMap: grass.normalMap,
            roughnessMap: grass.roughnessMap,
            aoMap: grass.aoMap,
          })
          break
        case 'rock':
          mat = new THREE.MeshStandardMaterial({
            map: rock.map,
            normalMap: rock.normalMap,
            roughnessMap: rock.roughnessMap,
            aoMap: rock.aoMap,
          })
          break
        case 'trunk':
          mat = new THREE.MeshStandardMaterial({
            map: bark.map,
            normalMap: bark.normalMap,
            roughnessMap: bark.roughnessMap,
            aoMap: bark.aoMap,
          })
          break
        case 'foliage':
          mat = new THREE.MeshStandardMaterial({ color: 0x3f6f32, roughness: 0.85, metalness: 0 })
          break
        case 'plant':
          mat = new THREE.MeshStandardMaterial({ color: 0x4f8c3c, roughness: 0.8, side: THREE.DoubleSide })
          break
        case 'grass':
        default:
          mat = new THREE.MeshStandardMaterial({ color: 0x6f9e4a, roughness: 0.9, side: THREE.DoubleSide })
          break
      }
      mat.envMapIntensity = 1.0
      extraDisposables.push(mat)
      return mat
    }

    const { group, disposables } = assembleScene(ctx.layout, factory, { terrainSegments: 96 })
    scene.add(group)

    // a soft sun for crisp shadows on top of IBL
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.4)
    sun.position.set(14, 20, 8)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.near = 1
    sun.shadow.camera.far = 90
    const sc = sun.shadow.camera as THREE.OrthographicCamera
    sc.left = sc.bottom = -34
    sc.right = sc.top = 34
    sun.shadow.bias = -0.0003
    scene.add(sun)

    return {
      scene,
      dispose() {
        disposeAll(disposables)
        extraDisposables.forEach((m) => m.dispose())
        env.dispose()
        for (const set of [grass, rock, bark])
          for (const t of Object.values(set)) t?.dispose()
      },
    }
  },
}
