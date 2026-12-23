import * as THREE from 'three'
import { starShape } from './models'

const GLOW = [0x3f7f8f, 0x2f9e8f, 0x6a5be0, 0xf0a020] // unopened, then by stars
const CONFETTI = [0xf0504a, 0xffcb2e, 0x3c9be8, 0x6cc96a, 0xb784f0, 0xffffff]

/** The moment of opening: the find fills the screen, wobbles when tapped, then bursts into a prize. */
export class Reveal {
  scene = new THREE.Scene()
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60)
  private back = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ color: GLOW[0], transparent: true, opacity: 0 }))
  private rays: THREE.Mesh
  private holder = new THREE.Group()
  private bits: THREE.InstancedMesh
  private flying: { p: THREE.Vector3; v: THREE.Vector3; spin: number }[] = []
  private born = performance.now()
  private knocked = -9999
  private opened = 0
  private last = this.born

  constructor(find: THREE.Object3D, private calm: boolean) {
    const fan = new THREE.Shape()
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      fan.moveTo(0, 0)
      fan.lineTo(Math.cos(a) * 30, Math.sin(a) * 30)
      fan.lineTo(Math.cos(a + 0.26) * 30, Math.sin(a + 0.26) * 30)
    }
    this.rays = new THREE.Mesh(new THREE.ShapeGeometry(fan), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }))
    this.bits = new THREE.InstancedMesh(starShape(0.09, 0.03), new THREE.MeshLambertMaterial(), 60)
    this.bits.count = 0
    this.bits.frustumCulled = false
    CONFETTI.forEach((_, i) => { for (let n = i; n < 60; n += CONFETTI.length) this.bits.setColorAt(n, new THREE.Color(CONFETTI[i])) })
    this.camera.position.set(0, 4, 12)
    this.camera.lookAt(0, 0, 0)
    for (const [mesh, depth] of [[this.back, -20], [this.rays, -18]] as const) {
      mesh.quaternion.copy(this.camera.quaternion)
      mesh.position.set(0, 0, depth).applyQuaternion(this.camera.quaternion)
    }
    const sun = new THREE.DirectionalLight(0xfff3dc, 2.4)
    sun.position.set(-3, 6, 6)
    this.holder.add(find)
    this.scene.add(this.back, this.rays, this.holder, this.bits, sun, new THREE.HemisphereLight(0xffffff, 0xe0c0a0, 1.8))
  }

  knock() { this.knocked = performance.now() }

  open(prize: THREE.Object3D, stars: number) {
    this.holder.clear()
    this.holder.add(prize)
    this.opened = performance.now()
    ;(this.back.material as THREE.MeshBasicMaterial).color.set(GLOW[stars])
    if (this.calm) return
    for (let i = 0; i < 20 * stars; i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 4
      this.flying.push({ p: new THREE.Vector3(0, 0, 0), v: new THREE.Vector3(Math.cos(a) * s, 2 + Math.random() * 5, Math.sin(a) * s), spin: Math.random() * 6 })
    }
  }

  update(aspect: number) {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000), calm = this.calm
    this.last = now
    const half = aspect > 1 ? 1.35 : 1.15 / aspect
    this.camera.left = -half * aspect; this.camera.right = half * aspect; this.camera.top = half; this.camera.bottom = -half
    this.camera.updateProjectionMatrix()
    const age = now - this.born
    ;(this.back.material as THREE.MeshBasicMaterial).opacity = Math.min(0.93, age / 250)
    ;(this.rays.material as THREE.MeshBasicMaterial).opacity = this.opened ? 0.2 : 0.07
    if (!calm) this.rays.rotateZ(dt * 0.15)

    const h = this.holder, k = (now - this.knocked) / 400
    const grow = calm ? 1 : spring((now - (this.opened || this.born)) / 500)
    h.scale.setScalar(grow * (this.opened ? 1.15 : 1.25))
    h.position.y = -0.55
    h.rotation.set(0, this.opened ? Math.sin(now / 900) * 0.5 : -0.35, 0)
    if (calm) h.rotation.y = 0.25
    else if (!this.opened) h.rotation.z = k < 1 ? Math.sin(k * 25) * 0.28 * (1 - k) : Math.sin(now / 260) * 0.035
    else h.position.y += Math.abs(Math.sin(now / 330)) * 0.12

    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1)
    this.flying.forEach((b, i) => {
      b.v.y -= 7 * dt
      b.p.addScaledVector(b.v, dt)
      b.spin += dt * 5
      this.bits.setMatrixAt(i, m.compose(b.p, q.setFromEuler(new THREE.Euler(b.spin, b.spin * 0.7, 0)), one))
    })
    this.bits.count = this.flying.length
    this.bits.instanceMatrix.needsUpdate = true
  }

  dispose() { this.bits.geometry.dispose(); this.bits.dispose(); this.rays.geometry.dispose(); this.back.geometry.dispose() }
}

function spring(k: number) { return k >= 1 ? 1 : 1 - Math.exp(-k * 5) * Math.cos(k * 10) }
