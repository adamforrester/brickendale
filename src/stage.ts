import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BLOCKS } from './blocks'
import type { Cell, World } from './world'

const TILT = Math.atan(1 / Math.SQRT2) // true isometric
const MAX_PPU = 120
const CRUMBS = 60

interface Anim { kind: 'pop' | 'shake'; start: number }
interface Crumb { p: THREE.Vector3; v: THREE.Vector3; start: number; size: number }

/** Lambert material whose colours and patterns are drawn per block in the shader, so they stay crisp at any zoom. */
function blockMaterial() {
  const material = new THREE.MeshLambertMaterial()
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aTop; attribute vec3 aBody; attribute vec2 aInfo;
        varying vec3 vTop; varying vec3 vBody; varying vec2 vInfo; varying vec3 vP; varying vec3 vN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTop = aTop; vBody = aBody; vInfo = aInfo; vP = position; vN = normal;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTop; varying vec3 vBody; varying vec2 vInfo; varying vec3 vP; varying vec3 vN;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 4375.85); }
        float line(float v, float w) { float d = abs(fract(v + 0.5) - 0.5); float f = fwidth(v); return 1.0 - smoothstep(w, w + f, d); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 n = abs(vN);
          bool cap = vN.y > 0.6;
          vec2 uv = cap ? vP.xz : (n.x > n.z ? vP.zy : vP.xy);
          uv += 0.5;
          int kind = int(vInfo.x + 0.5);
          float seed = vInfo.y;
          vec3 c = cap ? vTop : vBody;
          if (kind == 1) {
            float edge = 0.70 + 0.07 * sin(uv.x * 12.566) + 0.03 * sin(uv.x * 25.13 + 1.0);
            if (!cap) {
              float f = fwidth(uv.y);
              c = mix(vBody, vTop, smoothstep(edge - f, edge + f, uv.y));
              c *= 1.0 - 0.13 * smoothstep(edge - 0.09, edge - 0.09 + f, uv.y) * (1.0 - smoothstep(edge - f, edge, uv.y));
            }
          } else if (kind == 2) {
            vec2 g = uv * 5.0; vec2 k = floor(g);
            float r = h2(k + floor(seed * 40.0));
            vec2 q = abs(fract(g) - 0.5);
            c *= 1.0 - 0.10 * step(0.80, r) * step(max(q.x, q.y), 0.34);
          } else if (kind == 3) {
            c *= 1.0 - 0.24 * line(uv.y * 3.0, 0.045);
            c *= 1.0 - 0.05 * step(0.5, h2(vec2(floor(uv.y * 3.0), floor(seed * 40.0))));
          } else if (kind == 4) {
            if (cap) c *= 1.0 - 0.22 * line(length(uv - 0.5) * 5.0, 0.13);
            else c *= 1.0 - 0.18 * line(uv.x * 4.0 + 0.06 * sin(uv.y * 9.0), 0.12);
          } else if (kind == 5) {
            vec2 g = uv * 3.0; vec2 k = floor(g);
            vec2 q = fract(g) - 0.5 - 0.3 * (vec2(h2(k + seed), h2(k + seed + 7.0)) - 0.5);
            float f = fwidth(g.x);
            c *= 1.0 + 0.22 * (1.0 - smoothstep(0.26 - f, 0.26 + f, length(q)));
          } else if (kind == 6) {
            float row = floor(uv.y * 4.0);
            float m = max(line(uv.y * 4.0, 0.06), line(uv.x * 2.0 + 0.5 * mod(row, 2.0), 0.035));
            c = mix(c, vec3(0.90, 0.72, 0.62), m * 0.75);
          }
          diffuseColor.rgb = c * (0.985 + 0.03 * seed);
        }`)
  }
  return material
}

class BlockMesh extends THREE.InstancedMesh {
  declare geometry: THREE.BufferGeometry
  constructor(source: THREE.BufferGeometry, material: THREE.Material, capacity: number) {
    const geometry = source.clone()
    for (const [name, size] of [['aTop', 3], ['aBody', 3], ['aInfo', 2]] as const) {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size)
      attribute.setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute(name, attribute)
    }
    super(geometry, material, capacity)
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.frustumCulled = false
    this.count = 0
  }
  paint(slot: number, block: number, seed: number) {
    const def = BLOCKS[block - 1]
    const a = this.geometry.attributes
    a.aTop.setXYZ(slot, ...rgb(def.top)); a.aBody.setXYZ(slot, ...rgb(def.body))
    a.aInfo.setXY(slot, def.pattern, seed)
  }
  upload() {
    this.instanceMatrix.needsUpdate = true
    for (const name of ['aTop', 'aBody', 'aInfo']) this.geometry.attributes[name].needsUpdate = true
  }
}

const cache = new Map<number, [number, number, number]>()
function rgb(hex: number) {
  let c = cache.get(hex)
  if (!c) cache.set(hex, c = new THREE.Color(hex).toArray() as [number, number, number])
  return c
}

function frameGeometry() {
  const s = 1.04, t = 0.07, parts: THREE.BufferGeometry[] = []
  for (const a of [-s / 2, s / 2]) for (const b of [-s / 2, s / 2]) {
    parts.push(new THREE.BoxGeometry(s + t, t, t).translate(0, a, b))
    parts.push(new THREE.BoxGeometry(t, s + t, t).translate(a, 0, b))
    parts.push(new THREE.BoxGeometry(t, t, s + t).translate(a, b, 0))
  }
  return mergeGeometries(parts)
}

export class Stage {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400)
  private sun = new THREE.DirectionalLight(0xfff3dc, 2.5)
  private blocks: BlockMesh
  private crumbMesh: BlockMesh
  private frame = new THREE.Group()
  private box: THREE.BufferGeometry
  private material = blockMaterial()

  private target: THREE.Vector3
  private glide: THREE.Vector3 | null = null
  private yaw = Math.PI / 4
  private yawGoal = Math.PI / 4
  private shadowYaw = NaN
  private ppu = 30 // screen pixels per world unit
  private width = 1
  private height = 1

  private slots = new Map<number, number>()
  private anims = new Map<number, Anim>()
  private crumbs: Crumb[] = []
  private queued = false
  private last = 0
  private calm = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(private canvas: HTMLCanvasElement, private world: World) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.autoUpdate = false // redrawn only when blocks or the light move
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    this.box = new RoundedBoxGeometry(1, 1, 1, 1, 0.075)
    this.blocks = new BlockMesh(this.box, this.material, world.cells.length)
    this.blocks.castShadow = this.blocks.receiveShadow = true
    this.crumbMesh = new BlockMesh(this.box, this.material, CRUMBS)
    this.scene.add(this.blocks, this.crumbMesh, new THREE.HemisphereLight(0xffffff, 0xd8b48a, 1.75))

    this.target = new THREE.Vector3(world.w / 2, 5, world.d / 2)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.normalBias = 0.04
    this.sun.shadow.bias = -0.0004
    Object.assign(this.sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 1, far: 110 })
    this.sun.target.position.set(world.w / 2, 4, world.d / 2)
    this.scene.add(this.sun, this.sun.target)

    const table = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ color: 0x7a3d10, opacity: 0.2 }))
    table.rotation.x = -Math.PI / 2
    table.receiveShadow = true
    this.scene.add(table)

    const frame = frameGeometry()
    const solid = new THREE.Mesh(frame, new THREE.MeshBasicMaterial({ color: 0xffffff }))
    const behind = new THREE.Mesh(frame, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthTest: false }))
    this.frame.add(solid, behind)
    this.frame.visible = false
    this.scene.add(this.frame)

    canvas.addEventListener('webglcontextrestored', () => this.invalidate())
  }

  /** Draws each block's picture for the tray, using the real block so the two always match. */
  icons(size = 144) {
    const scene = new THREE.Scene()
    const mesh = new BlockMesh(this.box, this.material, 1)
    mesh.count = 1
    mesh.setMatrixAt(0, new THREE.Matrix4())
    const sun = new THREE.DirectionalLight(0xfff3dc, 2.5)
    sun.position.set(-0.45, 1.5, 0.8)
    scene.add(mesh, sun, new THREE.HemisphereLight(0xffffff, 0xd8b48a, 1.75))
    const camera = new THREE.OrthographicCamera(-0.86, 0.86, 0.86, -0.86, 0.1, 20)
    camera.position.set(4, 4, 4)
    camera.lookAt(0, 0, 0)
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(size, size, false)
    const urls = BLOCKS.map((_, i) => {
      mesh.paint(0, i + 1, 0.5)
      mesh.upload()
      this.renderer.render(scene, camera)
      return this.canvas.toDataURL()
    })
    mesh.geometry.dispose()
    mesh.dispose()
    return urls
  }

  resize() {
    const first = this.width === 1
    this.width = Math.max(1, this.canvas.clientWidth)
    this.height = Math.max(1, this.canvas.clientHeight)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.setSize(this.width, this.height, false)
    this.ppu = first ? Math.max(30, this.fitAll()) : this.clampZoom(this.ppu)
    this.invalidate()
  }

  private fitAll() { return Math.min(this.width / 37, this.height / 31) }
  private clampZoom(ppu: number) { return Math.min(MAX_PPU, Math.max(Math.min(this.fitAll(), 30), ppu)) }

  /** Rebuilds the visible blocks. Fully buried ones are skipped. */
  rebuild() {
    const { world: w } = this
    const m = new THREE.Matrix4()
    this.slots.clear()
    let n = 0
    for (let y = 0; y <= w.cut; y++) for (let z = 0; z < w.d; z++) for (let x = 0; x < w.w; x++) {
      const block = w.get(x, y, z)
      if (!block) continue
      if (this.buried(x, y, z)) continue
      this.blocks.setMatrixAt(n, m.makeTranslation(x + 0.5, y + 0.5, z + 0.5))
      this.blocks.paint(n, block, seedOf(x, y, z))
      this.slots.set(w.index(x, y, z), n++)
    }
    this.blocks.count = n
    this.blocks.upload()
    this.renderer.shadowMap.needsUpdate = true
    this.invalidate()
  }

  /** Diagonals count too: a block can peek through the gap between its neighbours' rounded edges. */
  private buried(x: number, y: number, z: number) {
    for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (y + dy >= 0 && !this.world.visible(x + dx, y + dy, z + dz)) return false
    }
    return true
  }

  animate(c: Cell, kind: Anim['kind']) {
    if (this.calm.matches && kind === 'pop') return
    this.anims.set(this.world.index(c.x, c.y, c.z), { kind, start: performance.now() })
    this.invalidate()
  }

  burst(c: Cell, block: number) {
    if (this.calm.matches) return
    const now = performance.now()
    for (let i = 0; i < 9; i++) {
      this.crumbs.push({
        p: new THREE.Vector3(c.x + 0.2 + Math.random() * 0.6, c.y + 0.3 + Math.random() * 0.6, c.z + 0.2 + Math.random() * 0.6),
        v: new THREE.Vector3((Math.random() - 0.5) * 5, 3 + Math.random() * 4, (Math.random() - 0.5) * 5),
        start: now, size: 0.14 + Math.random() * 0.14,
      })
    }
    // Repaint every crumb slot when the list shifts, so colours follow their crumbs.
    this.crumbBlocks.push(...Array<number>(9).fill(block))
    while (this.crumbs.length > CRUMBS) { this.crumbs.shift(); this.crumbBlocks.shift() }
    this.invalidate()
  }
  private crumbBlocks: number[] = []

  setFrame(c: Cell | null) {
    this.frame.visible = !!c
    if (c) this.frame.position.set(c.x + 0.5, c.y + 0.5, c.z + 0.5)
    this.invalidate()
  }

  // --- camera -------------------------------------------------------------

  private right() { return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)) }
  private away() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)) }

  /** Moves the world with the finger. */
  pan(dx: number, dy: number) {
    this.glide = null
    this.target.addScaledVector(this.right(), -dx / this.ppu)
    this.target.addScaledVector(this.away(), dy / this.ppu / Math.sin(TILT))
    this.keepInWorld(this.target)
    this.invalidate()
  }

  /** Zooms while keeping the point under (x, y) still. */
  zoom(factor: number, x = this.width / 2, y = this.height / 2) {
    const next = this.clampZoom(this.ppu * factor)
    const shift = 1 / this.ppu - 1 / next
    this.target.addScaledVector(this.right(), (x - this.width / 2) * shift)
    this.target.addScaledVector(this.away(), -(y - this.height / 2) * shift / Math.sin(TILT))
    this.keepInWorld(this.target)
    this.ppu = next
    this.invalidate()
  }

  turn(quarters: number) {
    this.yawGoal += quarters * Math.PI / 2
    if (this.calm.matches) this.yaw = this.yawGoal
    this.invalidate()
  }

  private keepInWorld(v: THREE.Vector3) {
    v.x = Math.min(this.world.w, Math.max(0, v.x))
    v.z = Math.min(this.world.d, Math.max(0, v.z))
  }

  private place(camera: THREE.OrthographicCamera, yaw: number) {
    const hw = this.width / 2 / this.ppu, hh = this.height / 2 / this.ppu
    camera.left = -hw; camera.right = hw; camera.top = hh; camera.bottom = -hh
    const flat = Math.cos(TILT)
    camera.position.set(Math.sin(yaw) * flat, Math.sin(TILT), Math.cos(yaw) * flat).multiplyScalar(150).add(this.target)
    camera.lookAt(this.target)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  ray(x: number, y: number) {
    this.place(this.camera, this.yaw)
    const caster = new THREE.Raycaster()
    caster.setFromCamera(new THREE.Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2), this.camera)
    return caster.ray
  }

  /** Where a world point lands on screen, in CSS pixels. */
  project(p: { x: number; y: number; z: number }) {
    this.place(this.camera, this.yaw)
    const v = new THREE.Vector3(p.x, p.y, p.z).project(this.camera)
    return { x: (v.x + 1) / 2 * this.width, y: (1 - v.y) / 2 * this.height }
  }

  /** Quarter turns from the starting view, for screen-relative arrow keys. */
  get quarter() { return ((Math.round((this.yawGoal - Math.PI / 4) / (Math.PI / 2)) % 4) + 4) % 4 }

  /** Glides so a cell is comfortably in view, if it isn't already. */
  reveal(c: Cell) {
    const s = this.project({ x: c.x + 0.5, y: c.y + 0.5, z: c.z + 0.5 })
    const mx = Math.min(140, this.width * 0.25), my = Math.min(170, this.height * 0.3)
    if (s.x > mx && s.x < this.width - mx && s.y > my && s.y < this.height - my) return
    const goal = this.target.clone()
      .addScaledVector(this.right(), (s.x - this.width / 2) / this.ppu)
      .addScaledVector(this.away(), -(s.y - this.height / 2) / this.ppu / Math.sin(TILT))
    this.keepInWorld(goal)
    if (this.calm.matches) this.target.copy(goal)
    else this.glide = goal
    this.invalidate()
  }

  get stats() {
    const { calls, triangles } = this.renderer.info.render
    return { blocks: this.blocks.count, calls, triangles }
  }

  // --- drawing ------------------------------------------------------------

  /** Frames are drawn only when something changed, to spare an iPad's battery. */
  invalidate() {
    if (this.queued) return
    this.queued = true
    requestAnimationFrame((t) => this.draw(t))
  }

  private draw(t: number) {
    this.queued = false
    const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000))
    this.last = t
    const now = performance.now()
    let busy = false

    const turnLeft = this.yawGoal - this.yaw
    if (Math.abs(turnLeft) > 0.002) { this.yaw += turnLeft * (1 - Math.exp(-dt * 11)); busy = true } else this.yaw = this.yawGoal
    if (this.glide) {
      this.target.lerp(this.glide, 1 - Math.exp(-dt * 10))
      if (this.target.distanceTo(this.glide) < 0.02) this.glide = null
      busy = true
    }

    const m = new THREE.Matrix4(), scale = new THREE.Vector3(), pos = new THREE.Vector3(), still = new THREE.Quaternion()
    for (const [index, anim] of this.anims) {
      const slot = this.slots.get(index)
      const k = (now - anim.start) / 320
      if (slot === undefined || k >= 1) this.anims.delete(index)
      if (slot === undefined) continue
      const { w, d } = this.world
      pos.set(index % w + 0.5, Math.floor(index / (w * d)) + 0.5, Math.floor(index / w) % d + 0.5)
      scale.set(1, 1, 1)
      if (k < 1 && anim.kind === 'pop') {
        const s = 1 - Math.exp(-k * 6) * Math.cos(k * 11) * 0.55
        scale.set(2 - s, s, 2 - s).multiplyScalar(Math.min(1, 0.55 + k * 2))
        pos.y -= (1 - scale.y) / 2
      } else if (k < 1) pos.addScaledVector(this.right(), Math.sin(k * 22) * 0.09 * (1 - k))
      this.blocks.setMatrixAt(slot, m.compose(pos, still, scale))
      this.blocks.instanceMatrix.needsUpdate = true
      this.renderer.shadowMap.needsUpdate = true
      busy = true
    }

    while (this.crumbs.length && now - this.crumbs[0].start > 600) { this.crumbs.shift(); this.crumbBlocks.shift() }
    this.crumbs.forEach((c, i) => {
      c.v.y -= 20 * dt
      c.p.addScaledVector(c.v, dt)
      scale.setScalar(c.size * Math.max(0.01, 1 - (now - c.start) / 600))
      this.crumbMesh.setMatrixAt(i, m.compose(c.p, still, scale))
      this.crumbMesh.paint(i, this.crumbBlocks[i], 0.5)
    })
    this.crumbMesh.count = this.crumbs.length
    if (this.crumbs.length) { this.crumbMesh.upload(); busy = true }

    this.place(this.camera, this.yaw)
    // The light stays over the player's left shoulder, as if turning a toy on a table.
    this.sun.position.set(-0.75, 1.5, 0.45).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).multiplyScalar(32).add(this.sun.target.position)
    if (this.yaw !== this.shadowYaw) this.renderer.shadowMap.needsUpdate = true
    this.shadowYaw = this.yaw
    this.renderer.render(this.scene, this.camera)
    if (busy) this.invalidate()
  }
}

function seedOf(x: number, y: number, z: number) {
  const s = Math.sin(x * 12.9898 + y * 37.719 + z * 78.233) * 43758.5453
  return s - Math.floor(s)
}
