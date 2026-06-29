import * as THREE from 'three'
import type { SceneLayout } from './layout'

export interface StyleContext {
  renderer: THREE.WebGLRenderer
  camera: THREE.PerspectiveCamera
  layout: SceneLayout
  width: number
  height: number
}

export interface StyleInstance {
  scene: THREE.Scene
  // Optional custom render (for styles with their own post-processing composer).
  // If absent, the app uses renderer.render(scene, camera).
  render?: (renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) => void
  // Per-frame update (animation, time uniforms).
  update?: (dt: number, elapsed: number) => void
  resize?: (w: number, h: number) => void
  dispose: () => void
}

export interface RenderStyle {
  id: string
  name: string
  description: string
  perf: string
  build: (ctx: StyleContext) => Promise<StyleInstance>
}
