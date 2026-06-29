import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import type { RenderStyle, StyleInstance, StyleContext } from '../core/types'
import { assembleScene, disposeAll } from '../core/proceduralScene'
import { terrainHeight, TERRAIN_SIZE } from '../core/layout'
import type { Role } from '../core/geometry'

// cheap 2D value-noise fbm for extra terrain micro-relief
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y)
  const xf = x - xi, yf = y - yi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1)
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
}
function fbm(x: number, y: number) {
  let f = 0, amp = 0.5, freq = 1
  for (let i = 0; i < 5; i++) { f += amp * vnoise(x * freq, y * freq); freq *= 2; amp *= 0.5 }
  return f
}

export const procedural: RenderStyle = {
  id: 'procedural',
  name: 'Advanced Procedural',
  description: 'fbm-displaced terrain w/ slope vertex-colours, atmospheric-scattering sky, exp fog. Zero texture downloads.',
  perf: 'Procedural + sky · medium',
  async build(ctx: StyleContext): Promise<StyleInstance> {
    const { renderer } = ctx
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.85

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0xbcd2e0, 0.0042)

    // Atmospheric scattering sky
    const sky = new Sky()
    sky.scale.setScalar(10000)
    const u = sky.material.uniforms
    u.turbidity.value = 4
    u.rayleigh.value = 1.6
    u.mieCoefficient.value = 0.004
    u.mieDirectionalG.value = 0.8
    const sunPos = new THREE.Vector3()
    const elev = 32, azi = 135
    const phi = THREE.MathUtils.degToRad(90 - elev)
    const theta = THREE.MathUtils.degToRad(azi)
    sunPos.setFromSphericalCoords(1, phi, theta)
    u.sunPosition.value.copy(sunPos)
    scene.add(sky)

    const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = []

    // --- fbm terrain with slope-based vertex colours ---
    const seg = 200
    const terGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, seg, seg)
    terGeo.rotateX(-Math.PI / 2)
    const pos = terGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i)
      const h = terrainHeight(x, z) + (fbm(x * 0.18, z * 0.18) - 0.5) * 2.6
      pos.setY(i, h)
    }
    terGeo.computeVertexNormals()
    // vertex colours: grass on flats, rock on slopes, snow-ish on tops
    const colors = new Float32Array(pos.count * 3)
    const nrm = terGeo.attributes.normal as THREE.BufferAttribute
    const grass = new THREE.Color(0x5d7e3a)
    const rock = new THREE.Color(0x6a665d)
    const dry = new THREE.Color(0x8a7d4f)
    const tmp = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const slope = 1 - Math.max(0, nrm.getY(i))
      const h = pos.getY(i)
      tmp.copy(grass).lerp(dry, THREE.MathUtils.clamp((h - 1) / 6, 0, 1))
      tmp.lerp(rock, THREE.MathUtils.smoothstep(slope, 0.3, 0.65))
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b
    }
    terGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const terMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: false })
    const terrain = new THREE.Mesh(terGeo, terMat)
    terrain.receiveShadow = true
    scene.add(terrain)
    disposables.push(terGeo, terMat)

    // tree/rock/scatter via procedural materials
    const COLORS: Record<Role, number> = {
      terrain: 0x5d7e3a, trunk: 0x6b4a2f, foliage: 0x40682e, rock: 0x6a665d, plant: 0x4f8038, grass: 0x6f9444,
    }
    const extra: THREE.Material[] = []
    const factory = (role: Role): THREE.Material => {
      const mat = new THREE.MeshStandardMaterial({ color: COLORS[role], roughness: 0.9, metalness: 0, ...(role === 'plant' || role === 'grass' ? { side: THREE.DoubleSide } : {}) })
      extra.push(mat)
      return mat
    }
    const assembled = assembleScene(ctx.layout, factory, { terrainSegments: 4 })
    assembled.group.remove(assembled.group.children[0]) // drop placeholder terrain
    scene.add(assembled.group)

    // lighting matched to sky sun
    const sun = new THREE.DirectionalLight(0xfff2dd, 2.6)
    sun.position.copy(sunPos).multiplyScalar(50)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.far = 140
    const sc = sun.shadow.camera as THREE.OrthographicCamera
    sc.left = sc.bottom = -36
    sc.right = sc.top = 36
    sun.shadow.bias = -0.0004
    scene.add(sun)
    scene.add(new THREE.HemisphereLight(0xaecbe6, 0x55503a, 0.9))

    return {
      scene,
      dispose() {
        disposeAll(disposables)
        extra.forEach((m) => m.dispose())
        sky.material.dispose()
        sky.geometry.dispose()
      },
    }
  },
}
