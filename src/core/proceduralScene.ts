import * as THREE from 'three'
import type { SceneLayout } from './layout'
import {
  terrainGeometry,
  rockGeometry,
  treeGroup,
  plantGeometry,
  grassGeometry,
  buildScatter,
  type MaterialFactory,
} from './geometry'

export interface ProceduralScene {
  group: THREE.Group
  disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[]
}

export interface AssembleOpts {
  terrainSegments?: number
  grass?: boolean
  rockDetail?: number
}

// Assembles terrain + hero tree + hero rock + instanced scatter from a material
// factory. Every procedural style shares this so geometry & placement are identical.
export function assembleScene(
  layout: SceneLayout,
  factory: MaterialFactory,
  opts: AssembleOpts = {}
): ProceduralScene {
  const group = new THREE.Group()
  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = []
  const track = <T extends THREE.BufferGeometry | THREE.Material>(x: T): T => {
    disposables.push(x)
    return x
  }

  // Terrain
  const terGeo = track(terrainGeometry(opts.terrainSegments ?? 96))
  const terMat = track(factory('terrain'))
  const terrain = new THREE.Mesh(terGeo, terMat)
  terrain.receiveShadow = true
  group.add(terrain)

  // Hero tree
  const tree = treeGroup(factory)
  tree.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      disposables.push((o as THREE.Mesh).geometry)
      const mm = (o as THREE.Mesh).material
      if (Array.isArray(mm)) mm.forEach((m) => disposables.push(m))
      else disposables.push(mm)
    }
  })
  tree.position.set(layout.tree.x, layout.tree.y, layout.tree.z)
  tree.rotation.y = layout.tree.rotY
  tree.scale.setScalar(layout.tree.scale * 1.0)
  group.add(tree)

  // Hero rock
  const rockGeo = track(rockGeometry(7, opts.rockDetail ?? 3))
  const rockMat = track(factory('rock'))
  const rock = new THREE.Mesh(rockGeo, rockMat)
  rock.position.set(layout.rock.x, layout.rock.y + 0.7, layout.rock.z)
  rock.scale.set(2.4, 1.8, 2.2)
  rock.rotation.y = layout.rock.rotY
  rock.castShadow = rock.receiveShadow = true
  group.add(rock)

  // Scatter — instanced
  const scRockGeo = track(rockGeometry(11, 1))
  const scRockMat = track(factory('rock'))
  group.add(buildScatter(layout, scRockGeo, scRockMat, 'rock'))

  const plantGeo = track(plantGeometry())
  const plantMat = track(factory('plant'))
  group.add(buildScatter(layout, plantGeo, plantMat, 'plant'))

  if (opts.grass !== false) {
    const grassGeo = track(grassGeometry())
    const grassMat = track(factory('grass'))
    group.add(buildScatter(layout, grassGeo, grassMat, 'grass'))
  }

  return { group, disposables }
}

export function disposeAll(disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[]) {
  for (const d of disposables) {
    if ((d as any).dispose) (d as any).dispose()
  }
}
