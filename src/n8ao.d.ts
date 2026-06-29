declare module 'n8ao' {
  import { Pass } from 'postprocessing'
  import * as THREE from 'three'
  export class N8AOPostPass extends Pass {
    constructor(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number)
    configuration: {
      aoRadius: number
      distanceFalloff: number
      intensity: number
      color: THREE.Color
      [k: string]: unknown
    }
    setSize(w: number, h: number): void
  }
  export class N8AOPass extends Pass {
    constructor(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number)
  }
}
