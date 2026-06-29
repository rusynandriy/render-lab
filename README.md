# Render Lab — THREE.js rendering-style comparison

A single mobile-friendly page that renders **one identical outdoor "planet surface" scene**
(rolling terrain, hero tree, hero boulder, ground scatter, sky) under **8 different
rendering / material approaches**, so you can flip between them and pick a direction
for a browser game. Touch-drag to orbit; tap the tabs to switch styles.

**Live:** https://rusynandriy.github.io/render-lab/

## Styles

| # | Style | Technique |
|---|-------|-----------|
| 1 | Low-Poly Flat | Flat vertex colors, hemisphere + sun. The "before" baseline. |
| 2 | PBR + HDRI IBL | Procedural geo, real PBR texture sets (albedo/normal/rough/AO) + HDRI image-based lighting, ACES tonemap. |
| 3 | Real CC0 Models | Detailed Poly Haven GLB models (fir sapling, boulder, anthurium) with their own PBR materials, HDRI lit. |
| 4 | Photoreal Terrain | Triplanar PBR terrain (grass↔rock by slope) + real models + HDRI + full post: N8AO, bloom, DoF, color grade, SMAA. |
| 5 | Cel / Toon | Banded toon shading + inverted-hull outline pass. |
| 6 | Painterly | Soft PBR under HDRI, then a Kuwahara brush filter + warm grade. |
| 7 | Matcap / Clay | Material-capture sculpt/clay look, baked procedurally (zero lighting cost). |
| 8 | Advanced Procedural | fbm-displaced terrain w/ slope vertex-colors, atmospheric-scattering sky, exp fog — no texture downloads. |

Bonus: **A/B split-screen slider** to compare any two styles side by side, plus a live FPS counter.

## Stack
Vite + TypeScript + three ^0.170, `postprocessing`, `n8ao`. OrbitControls / GLTFLoader (Draco) / RGBELoader.

## Assets
All CC0 from [Poly Haven](https://polyhaven.com) — HDRI, PBR texture sets (1k), and GLB models
(Draco-compressed). Full attribution in [`public/CREDITS.txt`](public/CREDITS.txt).

## Develop
```bash
npm install
npm run dev      # http://localhost:5173/render-lab/
npm run build    # → dist/
```

## Architecture
- `src/core/layout.ts` — shared deterministic scene layout (seeded scatter + terrain heightfield) so every style places objects identically.
- `src/core/proceduralScene.ts` + `geometry.ts` — shared geometry builders + material-factory assembly.
- `src/core/{assets,env,models,sky}.ts` — cached asset loaders, HDRI/IBL, GLB placement, sky helpers.
- `src/styles/*.ts` — each style is a self-contained module returning a scene (+ optional post composer) and a dispose fn.
- `src/main.ts` — renderer, touch OrbitControls, style switching, FPS, A/B split.
