import * as THREE from 'three'
import { loadHDRI } from './assets'

export interface EnvHandle {
  envMap: THREE.Texture | null
  dispose: () => void
}

// Loads the HDRI, runs it through PMREM, applies as scene.environment (IBL).
// Optionally sets it as the visible background (blurred if requested).
export async function setupHDRI(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  opts: { background?: boolean; backgroundBlur?: number; intensity?: number } = {}
): Promise<EnvHandle> {
  const hdr = await loadHDRI('hdri/sky.hdr')
  if (!hdr) {
    // graceful fallback: neutral room environment
    const pmrem = new THREE.PMREMGenerator(renderer)
    const env = pmrem.fromScene(new THREE.Scene()).texture
    scene.environment = env
    scene.background = new THREE.Color(0x223044)
    pmrem.dispose()
    return { envMap: env, dispose: () => env.dispose() }
  }
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const envRT = pmrem.fromEquirectangular(hdr)
  const envMap = envRT.texture
  scene.environment = envMap
  if (opts.intensity !== undefined) scene.environmentIntensity = opts.intensity
  if (opts.background) {
    scene.background = hdr
    scene.backgroundBlurriness = opts.backgroundBlur ?? 0
  }
  pmrem.dispose()
  return {
    envMap,
    dispose() {
      envMap.dispose()
      hdr.dispose()
    },
  }
}
