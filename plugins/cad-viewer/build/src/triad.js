import * as THREE from 'three'

const AXES = [
  { label: 'X', dir: new THREE.Vector3(1, 0, 0), color: '#e05252' },
  { label: 'Y', dir: new THREE.Vector3(0, 1, 0), color: '#3fa66a' },
  { label: 'Z', dir: new THREE.Vector3(0, 0, 1), color: '#4a8be6' }
]

export class OrientationTriad {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.invQuat = new THREE.Quaternion()
    this.tmp = new THREE.Vector3()
    this.dark = false
    this.resize()
  }

  setDark(dark) {
    this.dark = dark
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const size = 72
    this.canvas.width = Math.round(size * dpr)
    this.canvas.height = Math.round(size * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  render(camera) {
    const ctx = this.ctx
    const cx = 36
    const cy = 36
    const radius = 23

    ctx.clearRect(0, 0, 72, 72)

    this.invQuat.copy(camera.quaternion).invert()
    const projected = AXES.map((axis) => {
      this.tmp.copy(axis.dir).applyQuaternion(this.invQuat)
      return {
        label: axis.label,
        color: axis.color,
        x: cx + this.tmp.x * radius,
        y: cy - this.tmp.y * radius,
        z: this.tmp.z
      }
    })

    projected.sort((a, b) => a.z - b.z)

    ctx.beginPath()
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2)
    ctx.fillStyle = this.dark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.35)'
    ctx.fill()

    for (const item of projected) {
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(item.x, item.y)
      ctx.strokeStyle = item.color
      ctx.lineWidth = item.z >= 0 ? 2 : 1.4
      ctx.globalAlpha = item.z >= 0 ? 1 : 0.55
      ctx.stroke()

      ctx.beginPath()
      ctx.arc(item.x, item.y, 7.5, 0, Math.PI * 2)
      ctx.fillStyle = item.color
      ctx.fill()

      ctx.globalAlpha = 1
      ctx.fillStyle = '#ffffff'
      ctx.font = '600 9px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(item.label, item.x, item.y + 0.5)
    }
    ctx.globalAlpha = 1
  }
}
