import * as THREE from 'three'
import { terrainHeight, TERRAIN_SIZE, type SceneLayout, mulberry32 } from './layout'

export type Role = 'terrain' | 'trunk' | 'foliage' | 'rock' | 'plant' | 'grass'
export type MaterialFactory = (role: Role) => THREE.Material

// ---- Terrain ---------------------------------------------------------------
export function terrainGeometry(segments = 96): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segments, segments)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    pos.setY(i, terrainHeight(x, z))
  }
  geo.computeVertexNormals()
  // uv2 for aoMap
  geo.setAttribute('uv2', (geo.attributes.uv as THREE.BufferAttribute).clone())
  return geo
}

// ---- Noise-deformed rock ---------------------------------------------------
export function rockGeometry(seed = 1, detail = 2): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, detail)
  const rng = mulberry32(seed)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  // per-vertex pseudo-noise displacement
  const offs = Array.from({ length: 12 }, () => ({
    f: 1.2 + rng() * 3.5,
    a: 0.12 + rng() * 0.22,
    px: rng() * 6.28,
    py: rng() * 6.28,
    pz: rng() * 6.28,
  }))
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const n = v.clone().normalize()
    let d = 0
    for (const o of offs) {
      d += Math.sin(n.x * o.f + o.px) * Math.sin(n.y * o.f + o.py) * Math.sin(n.z * o.f + o.pz) * o.a
    }
    v.addScaledVector(n, d)
    // flatten the base a touch
    if (v.y < -0.3) v.y *= 0.7
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  geo.setAttribute('uv2', (geo.attributes.uv as THREE.BufferAttribute).clone())
  return geo
}

// ---- Hero tree (stylized, low-poly base geometry) --------------------------
export function treeGroup(factory: MaterialFactory): THREE.Group {
  const g = new THREE.Group()
  const trunkMat = factory('trunk')
  const foliageMat = factory('foliage')

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 3.4, 8, 3)
  // slight taper bend
  const tp = trunkGeo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i)
    tp.setX(i, tp.getX(i) + Math.pow((y + 1.7) / 3.4, 2) * 0.25)
  }
  trunkGeo.computeVertexNormals()
  trunkGeo.setAttribute('uv2', (trunkGeo.attributes.uv as THREE.BufferAttribute).clone())
  const trunk = new THREE.Mesh(trunkGeo, trunkMat)
  trunk.position.y = 1.7
  trunk.castShadow = trunk.receiveShadow = true
  g.add(trunk)

  // layered foliage — three offset icospheres for a fuller canopy
  const blobs = [
    { y: 4.2, r: 1.9, x: 0.2 },
    { y: 5.3, r: 1.5, x: -0.4 },
    { y: 3.6, r: 1.6, x: -0.7 },
    { y: 4.6, r: 1.4, x: 0.9 },
  ]
  for (const b of blobs) {
    const fg = new THREE.IcosahedronGeometry(b.r, 2)
    // jitter for organic silhouette
    const rng = mulberry32(Math.floor(b.y * 100))
    const fp = fg.attributes.position as THREE.BufferAttribute
    const vv = new THREE.Vector3()
    for (let i = 0; i < fp.count; i++) {
      vv.fromBufferAttribute(fp, i)
      vv.multiplyScalar(0.88 + rng() * 0.24)
      fp.setXYZ(i, vv.x, vv.y, vv.z)
    }
    fg.computeVertexNormals()
    fg.setAttribute('uv2', (fg.attributes.uv as THREE.BufferAttribute).clone())
    const m = new THREE.Mesh(fg, foliageMat)
    m.position.set(b.x, b.y, 0)
    m.castShadow = m.receiveShadow = true
    g.add(m)
  }
  return g
}

// ---- Plant (crossed billboards / fern fronds) ------------------------------
export function plantGeometry(): THREE.BufferGeometry {
  // a few crossed quads forming a leafy clump
  const geos: THREE.BufferGeometry[] = []
  for (let i = 0; i < 5; i++) {
    const blade = new THREE.PlaneGeometry(0.5, 1.1, 1, 3)
    blade.translate(0, 0.55, 0)
    // bend the blade
    const p = blade.attributes.position as THREE.BufferAttribute
    for (let j = 0; j < p.count; j++) {
      const y = p.getY(j)
      p.setZ(j, p.getZ(j) + Math.pow(y, 2) * 0.12)
    }
    blade.rotateY((i / 5) * Math.PI)
    blade.rotateZ((Math.random() - 0.5) * 0.3)
    geos.push(blade)
  }
  return mergeGeometries(geos)
}

// ---- Grass tuft ------------------------------------------------------------
export function grassGeometry(): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = []
  for (let i = 0; i < 6; i++) {
    const blade = new THREE.PlaneGeometry(0.08, 0.55, 1, 4)
    blade.translate(0, 0.27, 0)
    const p = blade.attributes.position as THREE.BufferAttribute
    for (let j = 0; j < p.count; j++) {
      const y = p.getY(j)
      p.setX(j, p.getX(j) + Math.pow(y / 0.55, 2) * 0.18)
    }
    blade.rotateY(Math.random() * Math.PI)
    blade.translate((Math.random() - 0.5) * 0.18, 0, (Math.random() - 0.5) * 0.18)
    geos.push(blade)
  }
  return mergeGeometries(geos)
}

// Minimal geometry merge (avoids importing BufferGeometryUtils for small sets).
export function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let total = 0
  for (const g of geos) total += (g.attributes.position as THREE.BufferAttribute).count
  const pos = new Float32Array(total * 3)
  const nor = new Float32Array(total * 3)
  const uv = new Float32Array(total * 2)
  let po = 0
  let uo = 0
  for (const g of geos) {
    const gi = g.index ? g.toNonIndexed() : g
    const p = gi.attributes.position as THREE.BufferAttribute
    gi.computeVertexNormals()
    const n = gi.attributes.normal as THREE.BufferAttribute
    const u = gi.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      pos[po] = p.getX(i)
      pos[po + 1] = p.getY(i)
      pos[po + 2] = p.getZ(i)
      nor[po] = n.getX(i)
      nor[po + 1] = n.getY(i)
      nor[po + 2] = n.getZ(i)
      uv[uo] = u ? u.getX(i) : 0
      uv[uo + 1] = u ? u.getY(i) : 0
      po += 3
      uo += 2
    }
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  out.setAttribute('uv2', new THREE.BufferAttribute(uv.slice(), 2))
  return out
}

// ---- Instanced scatter -----------------------------------------------------
export function buildScatter(
  layout: SceneLayout,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  kind: 'rock' | 'plant' | 'grass'
): THREE.InstancedMesh {
  const items = layout.scatter.filter((s) => s.kind === kind)
  const mesh = new THREE.InstancedMesh(geo, mat, items.length)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const s = new THREE.Vector3()
  const p = new THREE.Vector3()
  const e = new THREE.Euler()
  items.forEach((it, i) => {
    p.set(it.x, it.y, it.z)
    e.set(0, it.rotY, 0)
    q.setFromEuler(e)
    s.setScalar(it.scale)
    m.compose(p, q, s)
    mesh.setMatrixAt(i, m)
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.castShadow = kind === 'rock'
  mesh.receiveShadow = true
  return mesh
}
