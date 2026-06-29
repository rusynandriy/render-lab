import * as THREE from 'three'
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  DepthOfFieldEffect,
  VignetteEffect,
  BrightnessContrastEffect,
  HueSaturationEffect,
} from 'postprocessing'
import { N8AOPostPass } from 'n8ao'
import type { RenderStyle, StyleInstance, StyleContext } from '../core/types'
import { disposeAll } from '../core/proceduralScene'
import { setupHDRI } from '../core/env'
import { loadTexture } from '../core/assets'
import { terrainGeometry, grassGeometry, buildScatter } from '../core/geometry'
import { placeRealModels } from '../core/models'

export const photoreal: RenderStyle = {
  id: 'photoreal',
  name: 'Photoreal Terrain',
  description: 'Triplanar PBR terrain (grass↔rock by slope) + HDRI IBL + full post: N8AO, bloom, DoF, color grade, SMAA.',
  perf: 'Triplanar + post · heavy',
  async build(ctx: StyleContext): Promise<StyleInstance> {
    const { renderer, camera } = ctx
    // tonemapping handled in post stack — keep renderer linear
    renderer.toneMapping = THREE.NoToneMapping
    renderer.toneMappingExposure = 1

    const scene = new THREE.Scene()
    const env = await setupHDRI(renderer, scene, { background: true })
    scene.fog = new THREE.FogExp2(0xbcd0e0, 0.006)

    const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = []

    // Terrain albedo loaded LINEAR for manual triplanar gamma control
    const [grassDiffLin, rockDiffLin, grassNor, grassRough, rockRough] = await Promise.all([
      loadTexture('textures/grass_diff.jpg', 'linear'),
      loadTexture('textures/rock_diff.jpg', 'linear'),
      loadTexture('textures/grass_nor.jpg', 'linear'),
      loadTexture('textures/grass_rough.jpg', 'linear'),
      loadTexture('textures/rock_rough.jpg', 'linear'),
    ])
    for (const t of [grassDiffLin, rockDiffLin, grassNor, grassRough, rockRough]) {
      if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; disposables.push(t) }
    }

    // --- Triplanar splat terrain material ---
    const terGeo = terrainGeometry(220)
    const terMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      metalness: 0,
      normalMap: grassNor,
      roughnessMap: grassRough,
    })
    terMat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrass = { value: grassDiffLin }
      shader.uniforms.uRock = { value: rockDiffLin }
      shader.uniforms.uGrassR = { value: grassRough }
      shader.uniforms.uRockR = { value: rockRough }
      shader.uniforms.uGScale = { value: 0.06 }
      shader.uniforms.uRScale = { value: 0.11 }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;`)
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>\n  vWPos = (modelMatrix * vec4(transformed,1.0)).xyz;\n  vWNrm = normalize(mat3(modelMatrix) * objectNormal);`
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;\nuniform sampler2D uGrass;\nuniform sampler2D uRock;\nuniform sampler2D uGrassR;\nuniform sampler2D uRockR;\nuniform float uGScale;\nuniform float uRScale;\n` +
            `vec4 tri(sampler2D t, vec3 p, vec3 n, float s){\n  vec3 b = pow(abs(n), vec3(4.0)); b /= (b.x+b.y+b.z+1e-5);\n  return texture2D(t,p.zy*s)*b.x + texture2D(t,p.xz*s)*b.y + texture2D(t,p.xy*s)*b.z;\n}`
        )
        .replace(
          '#include <map_fragment>',
          `\n  vec3 wn = normalize(vWNrm);\n  float slope = 1.0 - clamp(wn.y, 0.0, 1.0);\n  float rmask = smoothstep(0.30, 0.62, slope);\n  // height-based dirt/rock variation\n  rmask = clamp(rmask + smoothstep(6.0, 11.0, vWPos.y) * 0.5, 0.0, 1.0);\n  vec3 g = tri(uGrass, vWPos, wn, uGScale).rgb;\n  vec3 r = tri(uRock, vWPos, wn, uRScale).rgb;\n  vec3 albedo = mix(g, r, rmask);\n  albedo = pow(albedo, vec3(2.2)); // sRGB->linear\n  diffuseColor.rgb *= albedo;\n`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `\n  float roughnessFactor = roughness;\n  vec3 wn2 = normalize(vWNrm);\n  float sl = 1.0 - clamp(wn2.y,0.0,1.0);\n  float rm = smoothstep(0.30,0.62,sl);\n  float gr = tri(uGrassR, vWPos, wn2, uGScale).g;\n  float rr = tri(uRockR, vWPos, wn2, uRScale).g;\n  roughnessFactor *= mix(gr, rr, rm);\n`
        )
    }
    const terrain = new THREE.Mesh(terGeo, terMat)
    terrain.receiveShadow = true
    scene.add(terrain)
    disposables.push(terGeo, terMat)

    // Grass billboards for ground cover
    const grassGeo = grassGeometry()
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x6a9a46, roughness: 0.9, side: THREE.DoubleSide })
    grassMat.envMapIntensity = 1.1
    scene.add(buildScatter(ctx.layout, grassGeo, grassMat, 'grass'))
    disposables.push(grassGeo, grassMat)

    // Real CC0 GLB hero tree + boulder + plant/rock scatter on the triplanar terrain
    const placed = await placeRealModels(scene, ctx.layout)

    const sun = new THREE.DirectionalLight(0xfff0d6, 2.0)
    sun.position.set(16, 22, 9)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.far = 100
    const sc = sun.shadow.camera as THREE.OrthographicCamera
    sc.left = sc.bottom = -36
    sc.right = sc.top = 36
    sun.shadow.bias = -0.0003
    scene.add(sun)

    // --- Post stack ---
    const composer = new EffectComposer(renderer, { multisampling: 0 })
    composer.addPass(new RenderPass(scene, camera))

    const n8 = new N8AOPostPass(scene, camera, ctx.width, ctx.height)
    n8.configuration.aoRadius = 3.0
    n8.configuration.distanceFalloff = 1.0
    n8.configuration.intensity = 3.5
    n8.configuration.color = new THREE.Color(0, 0, 0)
    composer.addPass(n8)

    const bloom = new BloomEffect({ intensity: 0.55, luminanceThreshold: 0.75, luminanceSmoothing: 0.3, mipmapBlur: true })
    const dof = new DepthOfFieldEffect(camera, { focusDistance: 0.018, focalLength: 0.05, bokehScale: 3.0 })
    const grade = new HueSaturationEffect({ saturation: 0.12 })
    const bc = new BrightnessContrastEffect({ brightness: -0.02, contrast: 0.14 })
    const vignette = new VignetteEffect({ darkness: 0.5, offset: 0.32 })
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })
    const smaa = new SMAAEffect()
    composer.addPass(new EffectPass(camera, dof, bloom, bc, grade, vignette, tone, smaa))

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
        placed.dispose()
        env.dispose()
        composer.dispose()
      },
    }
  },
}
