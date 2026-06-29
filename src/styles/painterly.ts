import * as THREE from 'three'
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  Effect,
  ToneMappingEffect,
  ToneMappingMode,
  HueSaturationEffect,
  VignetteEffect,
  BloomEffect,
} from 'postprocessing'
import type { RenderStyle, StyleInstance, StyleContext } from '../core/types'
import { assembleScene, disposeAll } from '../core/proceduralScene'
import { setupHDRI } from '../core/env'
import { loadPBRSet, setRepeat } from '../core/assets'
import type { Role } from '../core/geometry'

// 4-sector Kuwahara — flattens detail into soft "brush" patches → painterly look.
const KUWAHARA_FRAG = /* glsl */ `
#define RADIUS 3
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 mean[4];
  vec3 sigma[4];
  for (int k = 0; k < 4; k++) { mean[k] = vec3(0.0); sigma[k] = vec3(0.0); }
  const float n = float((RADIUS + 1) * (RADIUS + 1));

  for (int j = -RADIUS; j <= 0; j++) for (int i = -RADIUS; i <= 0; i++) {
    vec3 c = texture2D(inputBuffer, uv + vec2(float(i), float(j)) * texelSize).rgb;
    mean[0] += c; sigma[0] += c * c;
  }
  for (int j = -RADIUS; j <= 0; j++) for (int i = 0; i <= RADIUS; i++) {
    vec3 c = texture2D(inputBuffer, uv + vec2(float(i), float(j)) * texelSize).rgb;
    mean[1] += c; sigma[1] += c * c;
  }
  for (int j = 0; j <= RADIUS; j++) for (int i = 0; i <= RADIUS; i++) {
    vec3 c = texture2D(inputBuffer, uv + vec2(float(i), float(j)) * texelSize).rgb;
    mean[2] += c; sigma[2] += c * c;
  }
  for (int j = 0; j <= RADIUS; j++) for (int i = -RADIUS; i <= 0; i++) {
    vec3 c = texture2D(inputBuffer, uv + vec2(float(i), float(j)) * texelSize).rgb;
    mean[3] += c; sigma[3] += c * c;
  }

  float minVar = 1e9;
  vec3 result = inputColor.rgb;
  for (int k = 0; k < 4; k++) {
    vec3 m = mean[k] / n;
    vec3 v = abs(sigma[k] / n - m * m);
    float var = v.r + v.g + v.b;
    if (var < minVar) { minVar = var; result = m; }
  }
  outputColor = vec4(result, inputColor.a);
}
`

class KuwaharaEffect extends Effect {
  constructor() {
    super('KuwaharaEffect', KUWAHARA_FRAG)
  }
}

const COLORS: Record<Role, number> = {
  terrain: 0x6f9a48,
  trunk: 0x7d5836,
  foliage: 0x4d7e38,
  rock: 0x938f88,
  plant: 0x5d9a44,
  grass: 0x7aa84e,
}

export const painterly: RenderStyle = {
  id: 'painterly',
  name: 'Painterly',
  description: 'Soft PBR base under HDRI, then a Kuwahara brush filter + warm grade — hand-painted, like a concept-art still.',
  perf: 'IBL + Kuwahara · medium',
  async build(ctx: StyleContext): Promise<StyleInstance> {
    const { renderer, camera } = ctx
    renderer.toneMapping = THREE.NoToneMapping

    const scene = new THREE.Scene()
    const env = await setupHDRI(renderer, scene, { background: true, backgroundBlur: 0.4 })

    const bark = await loadPBRSet('bark')
    setRepeat(bark, 2)
    const extra: THREE.Material[] = []
    const factory = (role: Role): THREE.Material => {
      let mat: THREE.MeshStandardMaterial
      if (role === 'trunk') mat = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, roughness: 0.95 })
      else mat = new THREE.MeshStandardMaterial({ color: COLORS[role], roughness: 0.95, metalness: 0, ...(role === 'plant' || role === 'grass' ? { side: THREE.DoubleSide } : {}) })
      mat.envMapIntensity = 1.2
      extra.push(mat)
      return mat
    }

    const { group, disposables } = assembleScene(ctx.layout, factory, { terrainSegments: 80 })
    scene.add(group)

    const sun = new THREE.DirectionalLight(0xfff0d0, 1.5)
    sun.position.set(12, 18, 8)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.far = 90
    const sc = sun.shadow.camera as THREE.OrthographicCamera
    sc.left = sc.bottom = -34
    sc.right = sc.top = 34
    scene.add(sun)

    const composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })
    composer.addPass(new EffectPass(camera, tone))
    composer.addPass(new EffectPass(camera, new KuwaharaEffect()))
    composer.addPass(
      new EffectPass(
        camera,
        new BloomEffect({ intensity: 0.35, luminanceThreshold: 0.8, mipmapBlur: true }),
        new HueSaturationEffect({ saturation: 0.2, hue: 0.0 }),
        new VignetteEffect({ darkness: 0.45, offset: 0.3 })
      )
    )

    return {
      scene,
      render() {
        composer.render()
      },
      resize(w, h) {
        composer.setSize(w, h)
      },
      dispose() {
        disposeAll(disposables)
        extra.forEach((m) => m.dispose())
        env.dispose()
        for (const t of Object.values(bark)) t?.dispose()
        composer.dispose()
      },
    }
  },
}
