import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { disposeObject3D, loadCadDocument } from './model-loader.js'
import { OrientationTriad } from './triad.js'

const HOVER_EMISSIVE = new THREE.Color(0x283548)
const SELECT_EMISSIVE = new THREE.Color(0x1f4e8c)
const ZERO_COLOR = new THREE.Color(0x000000)
const CLICK_DRAG_THRESHOLD_PX = 4

let colorProbeCtx = null
function getColorProbeContext() {
  if (colorProbeCtx || typeof document === 'undefined') return colorProbeCtx
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  colorProbeCtx = canvas.getContext('2d', { willReadFrequently: true })
  return colorProbeCtx
}

function parseCssColor(raw, fallback) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  const ctx = getColorProbeContext()
  if (ctx) {
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = fallback
    if (value) ctx.fillStyle = value
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
  }
  try {
    return new THREE.Color(value || fallback)
  } catch {
    return new THREE.Color(fallback)
  }
}

function setMeshHighlight(mesh, mode) {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  for (const mat of materials) {
    if (!mat || !mat.emissive) continue
    if (!mat.userData.baseEmissive) {
      mat.userData.baseEmissive = mat.emissive.clone()
    }
    if (mode === 'selected') {
      mat.emissive.copy(mat.userData.baseEmissive).add(SELECT_EMISSIVE)
    } else if (mode === 'hover') {
      mat.emissive.copy(mat.userData.baseEmissive).add(HOVER_EMISSIVE)
    } else {
      mat.emissive.copy(mat.userData.baseEmissive ?? ZERO_COLOR)
    }
  }
}

export class CadViewer {
  constructor({ viewport, triadCanvas, tooltip, onSelect }) {
    this.viewport = viewport
    this.tooltip = tooltip
    this.onSelect = onSelect

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 10000)
    this.camera.up.set(0, 0, 1)

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.domElement.className = 'scene'
    this.viewport.prepend(this.renderer.domElement)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.screenSpacePanning = true

    this.triad = new OrientationTriad(triadCanvas)
    this.raycaster = new THREE.Raycaster()
    this.pointerNdc = new THREE.Vector2()

    this.modelRoot = null
    this.parts = []
    this.pickableMeshes = []
    this.hoveredPart = null
    this.selectedPartId = null
    this.hasFittedCamera = false
    this.grid = null
    this.gridSize = 200
    this.gridZ = 0
    this.pointerDownPos = null
    this.isPointerDown = false
    this.disposed = false
    this.rafId = null

    this._setupLights()
    this.applyTheme()
    this._bindEvents()
    this._resize()
    this.requestRender()
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x808898, 0.85)
    this.hemiLight.position.set(0, 0, 1)
    this.scene.add(this.hemiLight)

    this.keyLight = new THREE.DirectionalLight(0xfffaf2, 1.35)
    this.keyLight.position.set(1.2, -1.4, 1.8)
    this.scene.add(this.keyLight)

    this.fillLight = new THREE.DirectionalLight(0xdce8ff, 0.65)
    this.fillLight.position.set(-1.5, 0.8, 0.7)
    this.scene.add(this.fillLight)

    this.rimLight = new THREE.DirectionalLight(0xffffff, 0.5)
    this.rimLight.position.set(0.2, 1.6, 1.1)
    this.scene.add(this.rimLight)
  }

  _rebuildGrid() {
    if (this.grid) {
      this.scene.remove(this.grid)
      disposeObject3D(this.grid)
      this.grid = null
    }
    const dark = document.documentElement.classList.contains('dark')
    const major = dark ? 0x3a3f4a : 0xcbd2dc
    const minor = dark ? 0x252932 : 0xe4e8ef
    const grid = new THREE.GridHelper(this.gridSize, 20, major, minor)
    // Rotate Three.js XZ grid onto the CAD XY build plane.
    grid.rotation.x = Math.PI / 2
    grid.position.z = this.gridZ
    grid.material.transparent = true
    grid.material.opacity = dark ? 0.5 : 0.65
    this.grid = grid
    this.scene.add(grid)
  }

  applyTheme() {
    const dark = document.documentElement.classList.contains('dark')
    const cssBg = getComputedStyle(document.documentElement).getPropertyValue('--orca-background')
    this.scene.background = parseCssColor(cssBg, dark ? '#0f1115' : '#f7f8fa')
    this.hemiLight.intensity = dark ? 0.75 : 0.9
    this.triad.setDark(dark)
    this._rebuildGrid()
    this.requestRender()
  }

  clearModel() {
    if (this.modelRoot) {
      this.scene.remove(this.modelRoot)
      disposeObject3D(this.modelRoot)
      this.modelRoot = null
    }
    this.parts = []
    this.pickableMeshes = []
    this.hoveredPart = null
    this.selectedPartId = null
    this.renderer.domElement.style.cursor = 'grab'
    this._hideTooltip()
    this.requestRender()
  }

  loadDocument(doc) {
    const { root, parts, bounds } = loadCadDocument(doc)

    if (this.modelRoot) {
      this.scene.remove(this.modelRoot)
      disposeObject3D(this.modelRoot)
    }

    this.modelRoot = root
    this.parts = parts
    this.pickableMeshes = parts.map((p) => p.mesh)
    this.hoveredPart = null
    this._hideTooltip()
    this.scene.add(root)

    if (!this.hasFittedCamera) {
      this._fitCameraToBounds(bounds)
      this.hasFittedCamera = true
    }

    if (this.selectedPartId !== null) {
      const matched = this.parts.find((p) => p.id === this.selectedPartId) ?? null
      if (matched) {
        setMeshHighlight(matched.mesh, 'selected')
        this.onSelect({ id: matched.id, label: matched.label, details: matched.details })
      } else {
        this.selectedPartId = null
        this.onSelect(null)
      }
    }
    this.requestRender()
  }

  _fitCameraToBounds(bounds) {
    const center = bounds.getCenter(new THREE.Vector3())
    const size = bounds.getSize(new THREE.Vector3())
    const maxDim = Math.max(size.x, size.y, size.z, 1)

    const fovRad = THREE.MathUtils.degToRad(this.camera.fov)
    const distance = (maxDim / (2 * Math.tan(fovRad / 2))) * 1.65

    this.controls.target.copy(center)
    this.camera.position.set(
      center.x + distance * 0.72,
      center.y - distance * 0.85,
      center.z + distance * 0.58
    )
    this.camera.near = Math.max(maxDim * 0.001, 0.01)
    this.camera.far = Math.max(maxDim * 100, 1000)
    this.camera.updateProjectionMatrix()

    this.controls.minDistance = Math.max(maxDim * 0.05, 0.05)
    this.controls.maxDistance = Math.max(maxDim * 20, 500)
    this.controls.update()

    this.gridSize = Math.max(Math.ceil((maxDim * 3) / 10) * 10, 20)
    this.gridZ = bounds.min.z - maxDim * 0.002
    this._rebuildGrid()
  }

  _bindEvents() {
    const el = this.renderer.domElement
    this._onPointerDown = (e) => {
      if (e.button !== 0) return
      this.isPointerDown = true
      this.pointerDownPos = { x: e.clientX, y: e.clientY }
    }
    this._onPointerMove = (e) => {
      if (this.isPointerDown) {
        this._clearHover()
        return
      }
      this._updateHover(e)
    }
    this._onPointerUp = (e) => {
      if (e.button !== 0) return
      const down = this.pointerDownPos
      this.isPointerDown = false
      this.pointerDownPos = null
      if (!down) return
      const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y)
      if (dist <= CLICK_DRAG_THRESHOLD_PX) {
        this._handleClick(e)
      }
    }
    this._onPointerLeave = () => {
      this.isPointerDown = false
      this.pointerDownPos = null
      this._clearHover()
    }

    el.addEventListener('pointerdown', this._onPointerDown)
    el.addEventListener('pointermove', this._onPointerMove)
    el.addEventListener('pointerup', this._onPointerUp)
    el.addEventListener('pointerleave', this._onPointerLeave)

    this._onControlsEvent = () => this.requestRender()
    this.controls.addEventListener('start', this._onControlsEvent)
    this.controls.addEventListener('change', this._onControlsEvent)

    this.resizeObserver = new ResizeObserver(() => this._resize())
    this.resizeObserver.observe(this.viewport)
  }

  _pickPart(event) {
    if (this.pickableMeshes.length === 0) return null
    const rect = this.renderer.domElement.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    const hits = this.raycaster.intersectObjects(this.pickableMeshes, false)
    return hits.length > 0 ? (hits[0].object.userData.cadPart ?? null) : null
  }

  _updateHover(event) {
    const hit = this._pickPart(event)
    if (hit !== this.hoveredPart) {
      if (this.hoveredPart && this.hoveredPart.id !== this.selectedPartId) {
        setMeshHighlight(this.hoveredPart.mesh, 'none')
      }
      this.hoveredPart = hit
      if (hit && hit.id !== this.selectedPartId) {
        setMeshHighlight(hit.mesh, 'hover')
      }
      this.requestRender()
    }

    if (hit) {
      this.renderer.domElement.style.cursor = 'pointer'
      this._showTooltip(hit.label, event.clientX, event.clientY)
    } else {
      this.renderer.domElement.style.cursor = 'grab'
      this._hideTooltip()
    }
  }

  _clearHover() {
    if (this.hoveredPart) {
      if (this.hoveredPart.id !== this.selectedPartId) {
        setMeshHighlight(this.hoveredPart.mesh, 'none')
      }
      this.hoveredPart = null
      this.requestRender()
    }
    this.renderer.domElement.style.cursor = 'grab'
    this._hideTooltip()
  }

  _handleClick(event) {
    const hit = this._pickPart(event)
    const prevSelected = this.selectedPartId
      ? (this.parts.find((p) => p.id === this.selectedPartId) ?? null)
      : null

    if (prevSelected && prevSelected !== hit) {
      setMeshHighlight(prevSelected.mesh, prevSelected === this.hoveredPart ? 'hover' : 'none')
    }

    if (hit) {
      this.selectedPartId = hit.id
      setMeshHighlight(hit.mesh, 'selected')
      this.onSelect({ id: hit.id, label: hit.label, details: hit.details })
      this.requestRender()
    } else if (this.selectedPartId !== null) {
      this.selectedPartId = null
      this.onSelect(null)
      this.requestRender()
    }
  }

  _showTooltip(label, clientX, clientY) {
    const el = this.tooltip
    el.textContent = label
    el.hidden = false
    const pad = 12
    const rect = el.getBoundingClientRect()
    const left = Math.min(clientX + pad, window.innerWidth - rect.width - 8)
    const top = Math.max(8, clientY - rect.height - 8)
    el.style.left = `${Math.max(8, left)}px`
    el.style.top = `${top}px`
  }

  _hideTooltip() {
    this.tooltip.hidden = true
  }

  _resize() {
    if (this.disposed) return
    const width = Math.max(this.viewport.clientWidth, 1)
    const height = Math.max(this.viewport.clientHeight, 1)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(width, height, false)
    this.triad.resize()
    this.requestRender()
  }

  requestRender() {
    if (this.disposed || this.rafId !== null) return
    this.rafId = requestAnimationFrame(() => this._renderFrame())
  }

  _renderFrame() {
    this.rafId = null
    if (this.disposed) return
    const moved = this.controls.update()
    this.renderer.render(this.scene, this.camera)
    this.triad.render(this.camera)
    if (moved) {
      this.requestRender()
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    this.resizeObserver.disconnect()
    const el = this.renderer.domElement
    el.removeEventListener('pointerdown', this._onPointerDown)
    el.removeEventListener('pointermove', this._onPointerMove)
    el.removeEventListener('pointerup', this._onPointerUp)
    el.removeEventListener('pointerleave', this._onPointerLeave)
    this.controls.removeEventListener('start', this._onControlsEvent)
    this.controls.removeEventListener('change', this._onControlsEvent)
    this.controls.dispose()
    disposeObject3D(this.modelRoot)
    disposeObject3D(this.grid)
    this.renderer.dispose()
  }
}
