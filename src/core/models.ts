import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { loadGLTF } from './assets'
import type { SceneLayout } from './layout'

// Normalize a loaded GLB to a target height (meters), drop base to y=0,
// enable shadows and tune envMapIntensity.
export function fitModel(obj: THREE.Object3D, targetHeight: number, envIntensity = 1.1): THREE.Object3D {
  const box = new THREE.Box3().setFromObject(obj)
  const size = new THREE.Vector3()
  box.getSize(size)
  const s = targetHeight / Math.max(size.y, 0.001)
  obj.scale.setScalar(s)
  const box2 = new THREE.Box3().setFromObject(obj)
  obj.position.y -= box2.min.y
  obj.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) {
      m.castShadow = true
      m.receiveShadow = true
      const mat = m.material as THREE.MeshStandardMaterial
      if (mat && 'envMapIntensity' in mat) mat.envMapIntensity = envIntensity
    }
  })
  return obj
}

export interface PlacedModels {
  dispose: () => void
}

// Loads tree/rock/plant GLBs and places hero tree + hero rock + scatter
// (rock + plant clones) onto the given scene following the shared layout.
export async function placeRealModels(
  scene: THREE.Scene,
  layout: SceneLayout,
  opts: { treeHeight?: number; rockHeight?: number } = {}
): Promise<PlacedModels> {
  const [treeG, rockG, plantG] = await Promise.all([
    loadGLTF('models/tree.glb'),
    loadGLTF('models/rock.glb'),
    loadGLTF('models/plant.glb'),
  ])

  if (treeG) {
    const t = fitModel(treeG.scene, opts.treeHeight ?? 7)
    t.position.x = layout.tree.x
    t.position.z = layout.tree.z
    t.position.y += layout.tree.y
    t.rotation.y = layout.tree.rotY
    scene.add(t)
  }
  if (rockG) {
    const r = fitModel(rockG.scene, opts.rockHeight ?? 3.2)
    r.position.x = layout.rock.x
    r.position.z = layout.rock.z
    r.position.y += layout.rock.y
    r.rotation.y = layout.rock.rotY
    scene.add(r)
  }

  // scatter prototypes (clone shares geometry/material refs — cheap memory)
  const rockProto = rockG ? fitModel(rockG.scene.clone(true), 1) : null
  const plantProto = plantG ? fitModel(plantG.scene.clone(true), 1.1) : null
  for (const it of layout.scatter) {
    let proto: THREE.Object3D | null = null
    let h = 1
    if (it.kind === 'rock') { proto = rockProto; h = 1.1 }
    else if (it.kind === 'plant') { proto = plantProto; h = 1.0 }
    if (!proto) continue
    const c = proto.clone(true)
    c.scale.multiplyScalar(it.scale * h)
    c.position.set(it.x, it.y, it.z)
    c.rotation.y = it.rotY
    scene.add(c)
  }

  return {
    dispose() {
      for (const g of [treeG, rockG, plantG] as (GLTF | null)[]) {
        g?.scene.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.isMesh) {
            m.geometry?.dispose()
            const mat = m.material
            if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
            else (mat as THREE.Material)?.dispose()
          }
        })
      }
    },
  }
}
