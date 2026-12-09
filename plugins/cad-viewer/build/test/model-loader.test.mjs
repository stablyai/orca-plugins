import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { zipSync, strToU8 } from 'fflate'
import {
  detectFormat,
  disposeMaterial,
  disposeObject3D,
  formatDimensionsMm,
  formatLoadError,
  formatPartLabel,
  isZipBytes,
  loadCadDocument
} from '../src/model-loader.js'

const ASCII_STL_CUBE = `solid test_bracket
  facet normal 0 0 1
    outer loop
      vertex 0 0 10
      vertex 32 0 10
      vertex 32 28 10
    endloop
  endfacet
  facet normal 0 0 1
    outer loop
      vertex 0 0 0.6
      vertex 32 28 0.6
      vertex 0 28 0.6
    endloop
  endfacet
endsolid test_bracket
`

function makeBinaryStl() {
  const triangles = 2
  const buf = new ArrayBuffer(84 + triangles * 50)
  const view = new DataView(buf)
  view.setUint32(80, triangles, true)
  const tris = [
    [[0, 0, 0], [20, 0, 0], [20, 15, 0]],
    [[0, 0, 5], [20, 15, 5], [0, 15, 5]]
  ]
  let offset = 84
  for (const [a, b, c] of tris) {
    view.setFloat32(offset + 0, 0, true)
    view.setFloat32(offset + 4, 0, true)
    view.setFloat32(offset + 8, 1, true)
    const verts = [a, b, c]
    for (let i = 0; i < 3; i++) {
      view.setFloat32(offset + 12 + i * 12, verts[i][0], true)
      view.setFloat32(offset + 16 + i * 12, verts[i][1], true)
      view.setFloat32(offset + 20 + i * 12, verts[i][2], true)
    }
    offset += 50
  }
  return buf
}

test('detectFormat distinguishes ASCII STL, binary STL, and 3MF', () => {
  assert.equal(detectFormat({ content: { kind: 'text', text: ASCII_STL_CUBE } }), 'stl-ascii')
  assert.equal(detectFormat({ content: { kind: 'bytes', bytes: makeBinaryStl() }, fileType: 'stl' }), 'stl-bytes')
  const zip = zipSync({ '3D/3dmodel.model': strToU8('<model/>') })
  const zipBuf = zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength)
  assert.equal(isZipBytes(zipBuf), true)
  assert.equal(detectFormat({ content: { kind: 'bytes', bytes: zipBuf }, fileType: '3mf' }), '3mf')
})

test('formatPartLabel preserves named parts and prefixes object IDs', () => {
  assert.deepEqual(formatPartLabel('o1.1', 1), { baseId: 'o1.1', label: 'Object o1.1' })
  assert.deepEqual(formatPartLabel('Top Cover', 2), { baseId: 'Top Cover', label: 'Top Cover' })
  assert.deepEqual(formatPartLabel('', 3), { baseId: 'object-3', label: 'Object 3' })
})

test('formatDimensionsMm formats bounding box with unit scaling', () => {
  assert.equal(formatDimensionsMm({ x: 32, y: 28, z: 9.4 }, 1), '32.0 × 28.0 × 9.4 mm')
  assert.equal(formatDimensionsMm({ x: 1, y: 2, z: 0.5 }, 10), '10.0 × 20.0 × 5.0 mm')
})

test('loadCadDocument loads ASCII STL and binary STL with dimensions', () => {
  const ascii = loadCadDocument({ content: { kind: 'text', text: ASCII_STL_CUBE } })
  assert.equal(ascii.parts.length, 1)
  assert.equal(ascii.parts[0].id, 'test_bracket')
  assert.equal(ascii.parts[0].label, 'test_bracket')
  assert.equal(ascii.parts[0].details, '32.0 × 28.0 × 9.4 mm')

  const bin = loadCadDocument({ content: { kind: 'bytes', bytes: makeBinaryStl() }, fileType: 'stl' })
  assert.equal(bin.parts.length, 1)
  assert.equal(bin.parts[0].details, '20.0 × 15.0 × 5.0 mm')
})

test('loadCadDocument rejects empty files cleanly', () => {
  assert.throws(() => loadCadDocument({ content: { kind: 'text', text: '   ' } }), /empty/i)
  assert.throws(() => loadCadDocument({ content: { kind: 'bytes', bytes: new ArrayBuffer(0) }, fileType: '3mf' }), /empty/i)
})

test('formatPartLabel caps overly long untrusted names to 120 chars', () => {
  const longName = 'part_' + 'x'.repeat(250)
  const { baseId, label } = formatPartLabel(longName, 1)
  assert.equal(baseId.length, 120)
  assert.equal(label.length, 120)
  assert.ok(label.endsWith('\u2026'))

  const longStl = ASCII_STL_CUBE.replace('test_bracket', 'solid_' + 'y'.repeat(200))
  const loaded = loadCadDocument({ content: { kind: 'text', text: longStl } })
  assert.equal(loaded.parts[0].label.length, 120)
})

test('disposeObject3D and disposeMaterial dispose geometries, materials, and textures', () => {
  let geoDisposed = 0
  let matDisposed = 0
  let mapDisposed = 0
  let normalDisposed = 0
  let keptDisposed = 0

  const texMap = new THREE.Texture()
  texMap.dispose = () => { mapDisposed += 1 }
  const texNormal = new THREE.Texture()
  texNormal.dispose = () => { normalDisposed += 1 }
  const texKept = new THREE.Texture()
  texKept.dispose = () => { keptDisposed += 1 }

  const mat = new THREE.MeshStandardMaterial({ map: texMap, normalMap: texNormal })
  mat.dispose = () => { matDisposed += 1 }
  const geo = new THREE.BoxGeometry(1, 1, 1)
  geo.dispose = () => { geoDisposed += 1 }

  const group = new THREE.Group()
  group.add(new THREE.Mesh(geo, mat))
  disposeObject3D(group)

  assert.equal(geoDisposed, 1)
  assert.equal(matDisposed, 1)
  assert.equal(mapDisposed, 1)
  assert.equal(normalDisposed, 1)

  const mat2 = new THREE.MeshStandardMaterial({ map: texKept })
  let mat2Disposed = 0
  mat2.dispose = () => { mat2Disposed += 1 }
  disposeMaterial(mat2, new Set([texKept]))
  assert.equal(mat2Disposed, 1)
  assert.equal(keptDisposed, 0)
})

test('loadCadDocument recomputes unit normals for zero-normal ASCII and binary STLs', () => {
  const zeroAscii = ASCII_STL_CUBE.replaceAll('facet normal 0 0 1', 'facet normal 0 0 0')
  const asciiLoaded = loadCadDocument({ content: { kind: 'text', text: zeroAscii } })
  const asciiNorm = asciiLoaded.parts[0].mesh.geometry.getAttribute('normal')
  assert.ok(asciiNorm && asciiNorm.count > 0)
  for (let i = 0; i < asciiNorm.count; i++) {
    const len = Math.hypot(asciiNorm.getX(i), asciiNorm.getY(i), asciiNorm.getZ(i))
    assert.ok(Math.abs(len - 1) < 1e-4, `expected unit normal at ${i}, got ${len}`)
  }

  const binBuf = makeBinaryStl()
  const dv = new DataView(binBuf)
  // Zero out stored normals in both triangles (84 + 0..11 and 134 + 0..11)
  for (const off of [84, 134]) {
    dv.setFloat32(off + 0, 0, true)
    dv.setFloat32(off + 4, 0, true)
    dv.setFloat32(off + 8, 0, true)
  }
  const binLoaded = loadCadDocument({ content: { kind: 'bytes', bytes: binBuf }, fileType: 'stl' })
  const binNorm = binLoaded.parts[0].mesh.geometry.getAttribute('normal')
  assert.ok(binNorm && binNorm.count > 0)
  for (let i = 0; i < binNorm.count; i++) {
    const len = Math.hypot(binNorm.getX(i), binNorm.getY(i), binNorm.getZ(i))
    assert.ok(Math.abs(len - 1) < 1e-4, `expected unit normal at ${i}, got ${len}`)
  }

  assert.equal(
    formatLoadError(new RangeError('Offset is outside the bounds of the DataView')),
    'File is empty or not a valid 3MF/STL model.'
  )
})
