import * as THREE from 'three'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

const BASE = import.meta.env.BASE_URL // '/render-lab/'

export function assetUrl(p: string): string {
  return BASE + p.replace(/^\//, '')
}

const texLoader = new THREE.TextureLoader()
const rgbeLoader = new RGBELoader()
const dracoLoader = new DRACOLoader()
dracoLoader.setDecoderPath(assetUrl('draco/'))
const gltfLoader = new GLTFLoader()
gltfLoader.setDRACOLoader(dracoLoader)

const texCache = new Map<string, Promise<THREE.Texture | null>>()
const hdrCache = new Map<string, Promise<THREE.DataTexture | null>>()
const gltfCache = new Map<string, Promise<GLTF | null>>()

export type TexKind = 'color' | 'linear'

export function loadTexture(path: string, kind: TexKind = 'linear'): Promise<THREE.Texture | null> {
  const key = path + ':' + kind
  if (!texCache.has(key)) {
    texCache.set(
      key,
      new Promise((resolve) => {
        texLoader.load(
          assetUrl(path),
          (tex) => {
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping
            tex.colorSpace = kind === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace
            tex.anisotropy = 8
            resolve(tex)
          },
          undefined,
          () => {
            console.warn('[assets] missing texture', path)
            resolve(null)
          }
        )
      })
    )
  }
  return texCache.get(key)!
}

export function loadHDRI(path: string): Promise<THREE.DataTexture | null> {
  if (!hdrCache.has(path)) {
    hdrCache.set(
      path,
      new Promise((resolve) => {
        rgbeLoader.load(
          assetUrl(path),
          (tex) => {
            tex.mapping = THREE.EquirectangularReflectionMapping
            resolve(tex)
          },
          undefined,
          () => {
            console.warn('[assets] missing HDRI', path)
            resolve(null)
          }
        )
      })
    )
  }
  return hdrCache.get(path)!
}

export function loadGLTF(path: string): Promise<GLTF | null> {
  if (!gltfCache.has(path)) {
    gltfCache.set(
      path,
      new Promise((resolve) => {
        gltfLoader.load(
          assetUrl(path),
          (g) => resolve(g),
          undefined,
          () => {
            console.warn('[assets] missing model', path)
            resolve(null)
          }
        )
      })
    )
  }
  return gltfCache.get(path)!
}

// Convenience: load a full PBR set. Any missing map resolves to null.
export interface PBRSet {
  map: THREE.Texture | null
  normalMap: THREE.Texture | null
  roughnessMap: THREE.Texture | null
  aoMap: THREE.Texture | null
  displacementMap: THREE.Texture | null
}

export async function loadPBRSet(
  prefix: string,
  opts: { disp?: boolean } = {}
): Promise<PBRSet> {
  const [map, normalMap, roughnessMap, aoMap, displacementMap] = await Promise.all([
    loadTexture(`textures/${prefix}_diff.jpg`, 'color'),
    loadTexture(`textures/${prefix}_nor.jpg`, 'linear'),
    loadTexture(`textures/${prefix}_rough.jpg`, 'linear'),
    loadTexture(`textures/${prefix}_ao.jpg`, 'linear'),
    opts.disp ? loadTexture(`textures/${prefix}_disp.jpg`, 'linear') : Promise.resolve(null),
  ])
  return { map, normalMap, roughnessMap, aoMap, displacementMap }
}

export function setRepeat(set: Partial<PBRSet>, repeat: number) {
  for (const t of Object.values(set)) {
    if (t) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(repeat, repeat)
    }
  }
}
