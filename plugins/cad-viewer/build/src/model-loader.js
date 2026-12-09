import * as THREE from 'three'
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { unzipSync, strFromU8 } from 'fflate'

const UNIT_TO_MM = {
  micron: 0.001,
  millimeter: 1,
  centimeter: 10,
  meter: 1000,
  inch: 25.4,
  foot: 304.8
}

const NEUTRAL_STL_COLOR = 0xb0b8c4
const MAX_PART_LABEL_LENGTH = 120

export function collectTexturesFromMaterial(material, out = new Set()) {
  const materials = Array.isArray(material) ? material : material ? [material] : []
  for (const mat of materials) {
    if (!mat || typeof mat !== 'object') continue
    for (const value of Object.values(mat)) {
      if (value && value.isTexture && typeof value.dispose === 'function') {
        out.add(value)
      }
    }
  }
  return out
}

export function disposeMaterial(material, keepTextures = null) {
  const materials = Array.isArray(material) ? material : material ? [material] : []
  for (const mat of materials) {
    if (!mat) continue
    for (const value of Object.values(mat)) {
      if (
        value &&
        value.isTexture &&
        typeof value.dispose === 'function' &&
        (!keepTextures || !keepTextures.has(value))
      ) {
        value.dispose()
      }
    }
    if (typeof mat.dispose === 'function') mat.dispose()
  }
}

export function disposeObject3D(root) {
  if (!root) return
  const disposedMaterials = new Set()
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose()
    }
    const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : []
    for (const mat of materials) {
      if (mat && !disposedMaterials.has(mat)) {
        disposedMaterials.add(mat)
        disposeMaterial(mat)
      }
    }
  })
}

function clampLabel(text) {
  const cleaned = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : ''
  if (cleaned.length <= MAX_PART_LABEL_LENGTH) return cleaned
  return `${cleaned.slice(0, MAX_PART_LABEL_LENGTH - 1)}\u2026`
}

export function isZipBytes(bytes) {
  if (!(bytes instanceof ArrayBuffer) || bytes.byteLength < 4) return false
  const view = new Uint8Array(bytes, 0, 4)
  return view[0] === 0x50 && view[1] === 0x4b && view[2] === 0x03 && view[3] === 0x04
}

export function detectFormat(doc) {
  const content = doc?.content
  if (!content) return null
  if (content.kind === 'text') return 'stl-ascii'
  if (content.kind === 'bytes') {
    const fileType = typeof doc.fileType === 'string' ? doc.fileType.toLowerCase().replace(/^\./, '') : ''
    if (fileType === '3mf' || isZipBytes(content.bytes)) return '3mf'
    return 'stl-bytes'
  }
  return null
}

export function formatPartLabel(rawName, fallbackIndex) {
  const trimmed = clampLabel(rawName)
  if (!trimmed) {
    return { baseId: `object-${fallbackIndex}`, label: `Object ${fallbackIndex}` }
  }
  if (/^o\d+(?:\.\d+)*$/i.test(trimmed) || /^\d+$/.test(trimmed)) {
    return { baseId: trimmed, label: clampLabel(`Object ${trimmed}`) }
  }
  return { baseId: trimmed, label: trimmed }
}

export function formatDimensionsMm(size, unitScale = 1) {
  const sx = Math.abs(size.x * unitScale)
  const sy = Math.abs(size.y * unitScale)
  const sz = Math.abs(size.z * unitScale)
  return `${sx.toFixed(1)} \u00d7 ${sy.toFixed(1)} \u00d7 ${sz.toFixed(1)} mm`
}

function read3mfUnitScale(buffer) {
  try {
    const files = unzipSync(new Uint8Array(buffer))
    const modelKey = Object.keys(files).find((k) => /\.model$/i.test(k))
    if (!modelKey) return 1
    const head = strFromU8(files[modelKey].subarray(0, 2048))
    const match = /\bunit\s*=\s*["']([a-z]+)["']/i.exec(head)
    return match ? (UNIT_TO_MM[match[1].toLowerCase()] ?? 1) : 1
  } catch {
    return 1
  }
}

function extractAsciiStlName(text) {
  const match = /^\s*solid[ \t]+([^\r\n]+)/i.exec(text)
  const name = clampLabel(match ? match[1] : '')
  return name || 'STL Model'
}

function cloneMaterialForPart(material) {
  if (Array.isArray(material)) return material.map((m) => cloneMaterialForPart(m))
  if (material && typeof material.clone === 'function') {
    const cloned = material.clone()
    if (cloned.color && !cloned.emissive) {
      const replacement = new THREE.MeshStandardMaterial({
        color: cloned.color.clone(),
        map: cloned.map ?? null,
        vertexColors: Boolean(cloned.vertexColors),
        roughness: 0.45,
        metalness: 0.12,
        side: THREE.DoubleSide
      })
      const kept = collectTexturesFromMaterial(replacement)
      disposeMaterial(cloned, kept)
      return replacement
    }
    cloned.side = THREE.DoubleSide
    return cloned
  }
  return new THREE.MeshStandardMaterial({
    color: NEUTRAL_STL_COLOR,
    roughness: 0.45,
    metalness: 0.15,
    side: THREE.DoubleSide
  })
}

function resolvePartName(mesh, root) {
  let node = mesh
  while (node && node !== root) {
    if (typeof node.name === 'string' && node.name.trim()) return node.name.trim()
    node = node.parent
  }
  return ''
}

function hasValidNormals(geometry) {
  const normal = geometry.getAttribute('normal')
  if (!normal || normal.count === 0) return false
  for (let i = 0; i < normal.count; i++) {
    const x = normal.getX(i)
    const y = normal.getY(i)
    const z = normal.getZ(i)
    const lenSq = x * x + y * y + z * z
    if (!Number.isFinite(lenSq) || lenSq < 1e-6) return false
  }
  return true
}

function collectParts(root, unitScale, fallbackName = '') {
  root.updateMatrixWorld(true)
  const parts = []
  const seenIds = new Map()
  const replacedOriginals = new Set()
  const keptMaterials = new Set()
  const keptTextures = new Set()
  const box = new THREE.Box3()
  const size = new THREE.Vector3()
  let index = 0

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return
    const pos = obj.geometry.getAttribute('position')
    if (!pos || pos.count === 0) return

    index += 1
    if (!hasValidNormals(obj.geometry)) {
      obj.geometry.computeVertexNormals()
    }
    const prevMaterials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : []
    for (const mat of prevMaterials) {
      if (mat) replacedOriginals.add(mat)
    }
    obj.material = cloneMaterialForPart(obj.material)
    const nextMaterials = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const mat of nextMaterials) {
      if (mat) {
        keptMaterials.add(mat)
        collectTexturesFromMaterial(mat, keptTextures)
      }
    }

    const rawName = resolvePartName(obj, root) || fallbackName
    const { baseId, label } = formatPartLabel(rawName, index)
    const count = seenIds.get(baseId) ?? 0
    seenIds.set(baseId, count + 1)
    const id = count === 0 ? baseId : `${baseId}#${count + 1}`

    box.setFromObject(obj)
    box.getSize(size)
    const details = formatDimensionsMm(size, unitScale)
    const part = { id, label, details, mesh: obj }
    obj.userData.cadPart = part
    parts.push(part)
  })

  for (const orig of replacedOriginals) {
    if (!keptMaterials.has(orig)) {
      disposeMaterial(orig, keptTextures)
    }
  }

  return parts
}

export function formatLoadError(error) {
  const raw = error instanceof Error ? error.message : ''
  if (!raw || error instanceof RangeError || /dataview|offset is outside|typed array|invalid zip|unexpected end/i.test(raw)) {
    return 'File is empty or not a valid 3MF/STL model.'
  }
  return raw
}

export function loadCadDocument(doc) {
  const format = detectFormat(doc)
  if (!format) {
    throw new Error('Unsupported or empty CAD document.')
  }

  let root
  let unitScale = 1
  let fallbackName = ''

  if (format === '3mf') {
    const buffer = doc.content.bytes
    if (!buffer || buffer.byteLength === 0) {
      throw new Error('This .3mf file is empty.')
    }
    unitScale = read3mfUnitScale(buffer)
    const loader = new ThreeMFLoader()
    root = loader.parse(buffer)
  } else {
    const loader = new STLLoader()
    let geometry
    if (format === 'stl-ascii') {
      const text = doc.content.text ?? ''
      if (!text.trim()) throw new Error('This .stl file is empty.')
      fallbackName = extractAsciiStlName(text)
      geometry = loader.parse(text)
    } else {
      const buffer = doc.content.bytes
      if (!buffer || buffer.byteLength === 0) {
        throw new Error('This .stl file is empty.')
      }
      geometry = loader.parse(buffer)
      fallbackName = 'STL Model'
    }
    const material = new THREE.MeshStandardMaterial({
      color: NEUTRAL_STL_COLOR,
      roughness: 0.45,
      metalness: 0.15,
      side: THREE.DoubleSide
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = fallbackName
    root = new THREE.Group()
    root.add(mesh)
  }

  const parts = collectParts(root, unitScale, fallbackName)
  if (parts.length === 0) {
    disposeObject3D(root)
    throw new Error('No 3D geometry found in this file.')
  }

  root.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(root)
  return { root, parts, bounds, unitScale }
}
