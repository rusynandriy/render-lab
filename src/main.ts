import './style.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { STYLES } from './styles'
import type { RenderStyle, StyleInstance, StyleContext } from './core/types'
import { buildLayout, CAMERA_START, CAMERA_TARGET } from './core/layout'

// ---------- renderer / camera / controls ----------
const canvas = document.getElementById('c') as HTMLCanvasElement
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

let sizeW = window.innerWidth
let sizeH = window.innerHeight
renderer.setSize(sizeW, sizeH)

const camera = new THREE.PerspectiveCamera(50, sizeW / sizeH, 0.1, 2000)
camera.position.set(CAMERA_START.x, CAMERA_START.y, CAMERA_START.z)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.dampingFactor = 0.08
controls.target.set(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z)
controls.minDistance = 6
controls.maxDistance = 40
controls.maxPolarAngle = Math.PI * 0.495
controls.enablePan = false
controls.update()

const layout = buildLayout()
const ctx: StyleContext = { renderer, camera, layout, width: sizeW, height: sizeH }

// ---------- active-style wrapper ----------
interface Active {
  style: RenderStyle
  inst: StyleInstance
  tm: THREE.ToneMapping
  ex: number
}

async function buildStyle(style: RenderStyle): Promise<Active> {
  // baseline before build; each style overrides as needed
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  ctx.width = sizeW
  ctx.height = sizeH
  const inst = await style.build(ctx)
  return { style, inst, tm: renderer.toneMapping, ex: renderer.toneMappingExposure }
}

function disposeActive(a: Active | null) {
  if (!a) return
  try { a.inst.dispose() } catch (e) { console.warn(e) }
}

// ---------- UI scaffold ----------
const app = document.getElementById('app')!

const topbar = el('div', 'topbar', app)
el('div', 'brand', topbar).textContent = '◆ RENDER LAB'
const hud = el('div', 'hud', topbar)
const fpsEl = el('div', 'fps', hud)
fpsEl.innerHTML = '<b>--</b> fps'

const info = el('div', 'info', app)
const infoTitle = el('h2', '', info)
const infoDesc = el('p', '', info)
const infoPerf = el('span', 'perf', info)

const toolbar = el('div', 'toolbar', app)
const compareBtn = el('button', 'toggle', toolbar) as HTMLButtonElement
compareBtn.textContent = 'A / B compare'
const comparePick = el('div', 'compare-pick', toolbar)
el('div', 'lbl', comparePick).textContent = 'Compare against (right side)'

const splitLabelA = el('div', 'split-label', app)
splitLabelA.style.left = '12px'
const splitLabelB = el('div', 'split-label', app)
splitLabelB.style.right = '12px'
splitLabelB.style.textAlign = 'right'
const splitHandle = el('div', 'split-handle', app)

const tabs = el('div', 'tabs', app)

const loading = el('div', 'loading', app)
el('div', 'spinner', loading)

function el(tag: string, cls: string, parent?: HTMLElement): HTMLElement {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (parent) parent.appendChild(e)
  return e
}

// ---------- state ----------
let activeA: Active | null = null
let activeB: Active | null = null
let currentIndex = 0
let compareIndex = 3 // default compare to photoreal
let compareOn = false
let splitX = 0.5
let switching = false

// build tab buttons
const tabButtons: HTMLButtonElement[] = []
STYLES.forEach((s, i) => {
  const b = el('button', 'tab', tabs) as HTMLButtonElement
  b.innerHTML = `<span class="num">${i + 1}</span>${s.name}`
  b.onclick = () => selectStyle(i)
  tabButtons.push(b)
})

// build compare picker buttons
const pickButtons: HTMLButtonElement[] = []
STYLES.forEach((s, i) => {
  const b = el('button', '', comparePick) as HTMLButtonElement
  b.textContent = s.name
  b.onclick = () => setCompareStyle(i)
  pickButtons.push(b)
})

function setInfo(s: RenderStyle) {
  infoTitle.textContent = s.name
  infoDesc.textContent = s.description
  infoPerf.textContent = s.perf
}

function showLoading(v: boolean) {
  loading.classList.toggle('show', v)
}

// ---------- style switching ----------
async function selectStyle(i: number) {
  if (switching || i === currentIndex) return
  switching = true
  showLoading(true)
  currentIndex = i
  tabButtons.forEach((b, k) => b.classList.toggle('active', k === i))
  setInfo(STYLES[i])
  // give the spinner a frame to paint
  await raf()
  const next = await buildStyle(STYLES[i])
  disposeActive(activeA)
  activeA = next
  showLoading(false)
  switching = false
}

async function setCompareStyle(i: number) {
  if (switching) return
  compareIndex = i
  pickButtons.forEach((b, k) => b.classList.toggle('sel', k === i))
  splitLabelB.textContent = STYLES[i].name + ' ▸'
  if (compareOn) {
    switching = true
    showLoading(true)
    await raf()
    const next = await buildStyle(STYLES[i])
    disposeActive(activeB)
    activeB = next
    // re-apply primary so renderer state is sane afterwards
    showLoading(false)
    switching = false
  }
}

compareBtn.onclick = async () => {
  compareOn = !compareOn
  compareBtn.classList.toggle('on', compareOn)
  comparePick.classList.toggle('show', compareOn)
  splitHandle.classList.toggle('show', compareOn)
  splitLabelA.classList.toggle('show', compareOn)
  splitLabelB.classList.toggle('show', compareOn)
  controls.enabled = true
  splitLabelA.textContent = '◂ ' + STYLES[currentIndex].name
  splitLabelB.textContent = STYLES[compareIndex].name + ' ▸'
  pickButtons.forEach((b, k) => b.classList.toggle('sel', k === compareIndex))
  if (compareOn && !activeB) {
    switching = true
    showLoading(true)
    await raf()
    activeB = await buildStyle(STYLES[compareIndex])
    showLoading(false)
    switching = false
  }
  updateSplitHandle()
}

// ---------- split drag ----------
function updateSplitHandle() {
  splitHandle.style.left = `${splitX * 100}%`
}
function startDrag(e: PointerEvent) {
  e.preventDefault()
  const move = (ev: PointerEvent) => {
    splitX = Math.min(0.92, Math.max(0.08, ev.clientX / sizeW))
    updateSplitHandle()
  }
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}
splitHandle.addEventListener('pointerdown', startDrag)
updateSplitHandle()

// ---------- render loop ----------
function renderActive(a: Active) {
  renderer.toneMapping = a.tm
  renderer.toneMappingExposure = a.ex
  if (a.inst.render) a.inst.render(renderer, camera)
  else renderer.render(a.inst.scene, camera)
}

function renderSplit() {
  if (!activeA || !activeB) return
  const splitPx = Math.round(splitX * sizeW)
  renderer.setScissorTest(true)
  // left = A
  renderer.setViewport(0, 0, sizeW, sizeH)
  renderer.setScissor(0, 0, splitPx, sizeH)
  renderer.toneMapping = activeA.tm
  renderer.toneMappingExposure = activeA.ex
  renderer.render(activeA.inst.scene, camera)
  // right = B
  renderer.setScissor(splitPx, 0, sizeW - splitPx, sizeH)
  renderer.toneMapping = activeB.tm
  renderer.toneMappingExposure = activeB.ex
  renderer.render(activeB.inst.scene, camera)
  renderer.setScissorTest(false)
}

let last = performance.now()
let frames = 0
let fpsAccum = 0
const clock = new THREE.Clock()

function loop() {
  requestAnimationFrame(loop)
  const dt = clock.getDelta()
  const elapsed = clock.elapsedTime
  controls.update()

  if (!switching) {
    if (compareOn && activeA && activeB) {
      renderSplit()
    } else if (activeA) {
      activeA.inst.update?.(dt, elapsed)
      renderActive(activeA)
    }
  }

  // fps
  const now = performance.now()
  frames++
  fpsAccum += now - last
  last = now
  if (fpsAccum >= 500) {
    const fps = Math.round((frames * 1000) / fpsAccum)
    fpsEl.innerHTML = `<b>${fps}</b> fps`
    frames = 0
    fpsAccum = 0
  }
}

// ---------- resize ----------
function onResize() {
  sizeW = window.innerWidth
  sizeH = window.innerHeight
  renderer.setSize(sizeW, sizeH)
  camera.aspect = sizeW / sizeH
  camera.updateProjectionMatrix()
  ctx.width = sizeW
  ctx.height = sizeH
  activeA?.inst.resize?.(sizeW, sizeH)
  activeB?.inst.resize?.(sizeW, sizeH)
  updateSplitHandle()
}
window.addEventListener('resize', onResize)

// helpers
function raf(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => r()))
}

// ---------- boot ----------
async function boot() {
  showLoading(true)
  tabButtons[0].classList.add('active')
  setInfo(STYLES[0])
  splitLabelB.textContent = STYLES[compareIndex].name + ' ▸'
  pickButtons[compareIndex].classList.add('sel')
  await raf()
  activeA = await buildStyle(STYLES[0])
  currentIndex = 0
  showLoading(false)
  loop()
}
boot()
