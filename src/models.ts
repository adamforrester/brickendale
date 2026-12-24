import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Every creature and piece of furniture, built from a few rounded shapes.
 * One unit is one block. The origin is the middle of the floor and +z is the front.
 */
type V3 = [number, number, number]
const EYE = 0x33251f, GLINT = 0xfffffe

export class Kit {
  private parts: THREE.BufferGeometry[] = []
  /** Sleepy models have their eyes shut. */
  constructor(private sleepy = false) {}

  private add(g: THREE.BufferGeometry, [x, y, z]: V3, color: number, [rx, ry, rz]: V3 = [0, 0, 0]) {
    g = g.index ? g.toNonIndexed() : g
    g.deleteAttribute('uv')
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))
    const c = new THREE.Color(color), n = g.attributes.position.count
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.parts.push(g)
    return this
  }
  box([w, h, d]: V3, at: V3, color: number, turn?: V3, r = 0.05) {
    return this.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), at, color, turn)
  }
  ball([w, h, d]: V3, at: V3, color: number, turn?: V3) {
    if (this.sleepy && color === EYE) { h *= 0.22; w *= 1.25; d *= 1.15 }
    if (this.sleepy && color === GLINT) return this
    const big = Math.max(w, h, d), [a, b] = big < 0.13 ? [6, 5] : big < 0.24 ? [8, 6] : big < 0.4 ? [12, 8] : [18, 12]
    return this.add(new THREE.SphereGeometry(0.5, a, b).scale(w, h, d), at, color, turn)
  }
  cone(r: number, h: number, at: V3, color: number, turn?: V3, sides = 10) {
    return this.add(new THREE.ConeGeometry(r, h, sides), at, color, turn)
  }
  tube(r: number, h: number, at: V3, color: number, turn?: V3, r2 = r) {
    return this.add(new THREE.CylinderGeometry(r2, r, h, 14), at, color, turn)
  }
  shape(g: THREE.BufferGeometry, at: V3, color: number, turn?: V3) { return this.add(g, at, color, turn) }
  /** The same part on the left and right. */
  pair(f: (side: 1 | -1) => void) { f(1); f(-1); return this }
  /** Big shiny eyes and rosy cheeks: every creature looks friendly. */
  face(y: number, z: number, gap: number, size = 0.1, cheeks = true) {
    return this.pair((s) => {
      this.ball([size, size * 1.15, size * 0.6], [s * gap, y, z], EYE)
      this.ball([size * 0.36, size * 0.36, size * 0.3], [s * gap + size * 0.16, y + size * 0.25, z + size * 0.25], GLINT)
      if (cheeks) this.ball([size * 0.95, size * 0.55, size * 0.4], [s * (gap + size * 0.75), y - size * 0.95, z - size * 0.2], 0xff9c9c)
    })
  }
  /** Adds something already made, such as a hat. */
  join(g: THREE.BufferGeometry, [x, y, z]: V3, size = 1) { this.parts.push(g.scale(size, size, size).translate(x, y, z)); return this }
  done() { return mergeGeometries(this.parts) }
}

const CREAM = 0xfff6e6, WOOD = 0xc98645, DARK = 0x9a6233, GREEN = 0x4fa845

export function petals(kit: Kit, x: number, y: number, z: number, color: number, r = 0.075) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    kit.ball([r * 1.5, r * 0.9, r * 1.5], [x + Math.cos(a) * r, y, z + Math.sin(a) * r], color)
  }
  kit.ball([r * 1.2, r * 1.2, r * 1.2], [x, y + r * 0.35, z], 0xffd43b)
}

export function starShape(r: number, depth: number) {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, d = i % 2 ? r * 0.52 : r
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d)
  }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }).translate(0, 0, -depth / 2)
}

function wedge() {
  const s = new THREE.Shape([[-0.5, 0], [0.5, 0], [0.5, 0.12], [-0.5, 1]].map(([x, y]) => new THREE.Vector2(x, y)))
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(-Math.PI / 2)
}

function door(open: boolean) {
  const kit = new Kit()
  kit.pair((s) => kit.box([0.12, 1, 0.3], [s * 0.44, 0.5, 0], CREAM)).box([1, 0.12, 0.3], [0, 0.94, 0], CREAM)
  const panel = new Kit().box([0.76, 0.87, 0.12], [0.38, 0.435, 0], 0x3c9be8)
    .box([0.5, 0.26, 0.15], [0.38, 0.64, 0], 0x67b6f5).box([0.5, 0.26, 0.15], [0.38, 0.27, 0], 0x67b6f5)
    .ball([0.1, 0.1, 0.26], [0.67, 0.45, 0], 0xffcb2e).done()
  if (open) panel.rotateY(-1.75)
  panel.translate(-0.38, 0, open ? 0.08 : 0)
  return mergeGeometries([kit.done(), panel])
}

export const SHAPES: Record<string, () => THREE.BufferGeometry> = {
  roof() {
    const kit = new Kit().shape(wedge(), [0, 0, 0], 0xe0624f)
    const slope = Math.atan(0.88)
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4
      kit.box([1, 0.09, 0.37], [0, 1.02 - t * 0.88, -0.5 + t], i % 2 ? 0xd9574a : 0xef7a66, [slope - 0.1, 0, 0], 0.03)
    }
    return kit.done()
  },
  door: () => door(false),
  doorOpen: () => door(true),
  window() {
    const kit = new Kit().box([0.8, 0.8, 0.07], [0, 0.5, 0], 0xaee4f8)
      .box([0.1, 0.42, 0.02], [-0.2, 0.56, 0.04], 0xe4f8ff, [0, 0, -0.5], 0.01).box([0.1, 0.42, 0.02], [-0.2, 0.56, -0.04], 0xe4f8ff, [0, 0, 0.5], 0.01)
    kit.pair((s) => kit.box([0.13, 1, 0.24], [s * 0.435, 0.5, 0], CREAM).box([1, 0.13, 0.24], [0, 0.5 + s * 0.435, 0], CREAM))
    return kit.box([0.07, 0.8, 0.14], [0, 0.5, 0], CREAM).box([0.8, 0.07, 0.14], [0, 0.5, 0], CREAM).done()
  },
  fence: () => new Kit().box([0.2, 0.74, 0.2], [0, 0.37, 0], CREAM).cone(0.15, 0.14, [0, 0.8, 0], CREAM, [0, Math.PI / 4, 0], 4).done(),
  fencePicture() { // for the tray: a lone post doesn't look like a fence
    const kit = new Kit()
    kit.pair((s) => kit.box([0.16, 0.74, 0.16], [s * 0.36, 0.37, 0], CREAM).cone(0.12, 0.12, [s * 0.36, 0.8, 0], CREAM, [0, Math.PI / 4, 0], 4))
    return kit.box([1.1, 0.13, 0.09], [0, 0.56, 0], CREAM).box([1.1, 0.13, 0.09], [0, 0.26, 0], CREAM).done()
  },
  fenceArm: () => new Kit().box([0.11, 0.13, 0.46], [0, 0.56, 0.28], CREAM).box([0.11, 0.13, 0.46], [0, 0.26, 0.28], CREAM).done(),
  lamp: () => new Kit().tube(0.17, 0.09, [0, 0.05, 0], 0x6b5a78).tube(0.05, 0.6, [0, 0.35, 0], 0x6b5a78)
    .ball([0.42, 0.42, 0.42], [0, 0.74, 0], 0xffe58a).tube(0.1, 0.07, [0, 0.96, 0], 0x6b5a78).done(),
  flowers() {
    const kit = new Kit()
    for (const [x, z, h, c] of [[-0.22, 0.12, 0.42, 0xff8fb4], [0.2, 0.2, 0.34, 0xffffff], [0.06, -0.2, 0.52, 0xf0504a]]) {
      kit.tube(0.025, h, [x, h / 2, z], GREEN).ball([0.2, 0.05, 0.1], [x + 0.07, h * 0.35, z], GREEN, [0, 0, 0.5])
      petals(kit, x, h, z, c)
    }
    return kit.done()
  },
  table() {
    const kit = new Kit().box([0.96, 0.13, 0.96], [0, 0.6, 0], WOOD)
    for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) kit.box([0.13, 0.56, 0.13], [x, 0.28, z], DARK)
    return kit.done()
  },
  chair() {
    const kit = new Kit().box([0.62, 0.11, 0.6], [0, 0.36, 0], WOOD).box([0.5, 0.08, 0.46], [0, 0.44, 0.02], 0xf0504a).box([0.62, 0.56, 0.11], [0, 0.66, -0.26], WOOD)
    for (const x of [-0.24, 0.24]) for (const z of [-0.23, 0.23]) kit.box([0.1, 0.34, 0.1], [x, 0.17, z], DARK)
    return kit.done()
  },
  bed: () => new Kit().box([0.84, 0.2, 0.98], [0, 0.18, 0], WOOD).box([0.84, 0.62, 0.12], [0, 0.33, -0.43], DARK)
    .box([0.76, 0.18, 0.86], [0, 0.35, 0.03], 0xffffff).box([0.8, 0.2, 0.56], [0, 0.37, 0.2], 0x7cc7e8).box([0.52, 0.14, 0.22], [0, 0.49, -0.24], 0xfff1b8, undefined, 0.07).done(),
  sofa() {
    const kit = new Kit().box([0.98, 0.26, 0.8], [0, 0.2, 0.05], 0x7a6cf0, undefined, 0.07).box([0.98, 0.72, 0.24], [0, 0.42, -0.36], 0x7a6cf0, undefined, 0.09).box([0.7, 0.14, 0.62], [0, 0.37, 0.1], 0x9c90f7, undefined, 0.06)
    return kit.pair((s) => kit.box([0.17, 0.44, 0.8], [s * 0.41, 0.3, 0.06], 0x6a5be0, undefined, 0.07).box([0.1, 0.1, 0.1], [s * 0.38, 0.05, 0.36], DARK)).done()
  },
  bookcase() {
    const kit = new Kit().box([0.96, 1, 0.06], [0, 0.5, -0.4], DARK, undefined, 0.02)
    kit.pair((s) => kit.box([0.08, 1, 0.5], [s * 0.44, 0.5, -0.2], WOOD, undefined, 0.02))
    for (const y of [0.04, 0.5, 0.96]) kit.box([0.96, 0.08, 0.5], [0, y, -0.2], WOOD, undefined, 0.02)
    ;[0xf0504a, 0x3c9be8, 0xffcb2e, 0x5cb838, 0xff8fb4, 0x7a6cf0, 0x35b5a0].forEach((c, i) => {
      kit.box([0.09, 0.3 - (i % 3) * 0.04, 0.3], [-0.33 + i * 0.105, 0.23 - (i % 3) * 0.02, -0.2], c, undefined, 0.015)
      if (i < 5) kit.box([0.09, 0.3 - (i % 2) * 0.06, 0.3], [0.33 - i * 0.105, 0.69 - (i % 2) * 0.03, -0.2], c, undefined, 0.015)
    })
    return kit.ball([0.17, 0.17, 0.17], [-0.3, 0.62, -0.15], 0xff9632).done()
  },
  drawers() {
    const kit = new Kit().box([0.94, 0.76, 0.66], [0, 0.43, -0.14], WOOD).box([0.98, 0.07, 0.72], [0, 0.785, -0.13], DARK, undefined, 0.02)
    for (const y of [0.24, 0.55]) kit.box([0.8, 0.25, 0.04], [0, y, 0.2], 0xe0a45c, undefined, 0.02).pair((s) => kit.ball([0.08, 0.08, 0.08], [s * 0.2, y, 0.23], 0xffcb2e))
    return kit.done()
  },
  cooker() {
    const kit = new Kit().box([0.94, 0.88, 0.84], [0, 0.44, -0.05], 0xfffaf0).box([0.66, 0.4, 0.04], [0, 0.32, 0.37], 0x4a4f63, undefined, 0.03).box([0.5, 0.24, 0.03], [0, 0.32, 0.385], 0xffa94d, undefined, 0.03).box([0.6, 0.05, 0.06], [0, 0.56, 0.41], 0x8fa3b8, undefined, 0.02)
    kit.pair((s) => { kit.pair((q) => kit.tube(0.15, 0.03, [s * 0.22, 0.89, -0.05 + q * 0.19], 0x4a4f63)); kit.tube(0.045, 0.05, [s * 0.15, 0.72, 0.38], 0xf0504a, [Math.PI / 2, 0, 0]).tube(0.045, 0.05, [s * 0.34, 0.72, 0.38], 0x3c9be8, [Math.PI / 2, 0, 0]) })
    return kit.done()
  },
  bath() {
    const kit = new Kit().box([0.94, 0.14, 0.94], [0, 0.17, 0], 0xffffff)
    kit.pair((s) => kit.box([0.13, 0.44, 0.96], [s * 0.42, 0.3, 0], 0xffffff).box([0.96, 0.44, 0.13], [0, 0.3, s * 0.42], 0xffffff).ball([0.13, 0.13, 0.13], [s * 0.36, 0.06, 0.36], 0xffcb2e).ball([0.13, 0.13, 0.13], [s * 0.36, 0.06, -0.36], 0xffcb2e))
    kit.box([0.76, 0.05, 0.76], [0, 0.4, 0], 0x8fd6f2, undefined, 0.02).tube(0.035, 0.2, [0, 0.6, -0.42], 0x8fa3b8).tube(0.03, 0.16, [0, 0.69, -0.35], 0x8fa3b8, [Math.PI / 2, 0, 0])
    for (const [x, z, r] of [[-0.2, -0.2, 0.2], [0.22, 0.18, 0.18], [-0.24, 0.22, 0.14], [0.2, -0.22, 0.13]]) kit.ball([r, r, r], [x, 0.44, z], 0xf2fbff)
    return kit.done()
  },
  toilet() {
    const W = 0xffffff
    return new Kit().box([0.6, 0.42, 0.24], [0, 0.62, -0.34], W, undefined, 0.06).box([0.64, 0.07, 0.28], [0, 0.85, -0.34], 0x9fdcf5, undefined, 0.03).tube(0.19, 0.3, [0, 0.15, 0.02], W, undefined, 0.24)
      .ball([0.58, 0.3, 0.68], [0, 0.35, 0.06], W).shape(new THREE.TorusGeometry(0.22, 0.05, 8, 20).rotateX(Math.PI / 2).scale(1, 1, 1.15), [0, 0.45, 0.08], 0x9fdcf5).ball([0.36, 0.05, 0.42], [0, 0.45, 0.08], 0xaee4f8).ball([0.1, 0.05, 0.06], [0.18, 0.72, -0.21], 0xffcb2e).done()
  },
  // Toys. The parts that move are models of their own; a picture shows both together.
  trampoline() {
    const kit = new Kit().shape(new THREE.TorusGeometry(0.42, 0.075, 8, 24).rotateX(Math.PI / 2), [0, 0.3, 0], 0x3c9be8)
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; kit.tube(0.035, 0.28, [Math.sin(a) * 0.42, 0.14, Math.cos(a) * 0.42], 0xffcb2e).ball([0.17, 0.1, 0.17], [Math.sin(a) * 0.42, 0.34, Math.cos(a) * 0.42], 0xffffff) }
    return kit.done()
  },
  trampolineMove: () => new Kit().tube(0.38, 0.04, [0, 0.31, 0], 0x4a4f73).shape(starShape(0.2, 0.01), [0, 0.32, 0], 0xffcb2e, [-Math.PI / 2, 0, 0]).done(),
  slide() {
    const kit = new Kit().box([0.6, 0.08, 0.32], [0, 0.82, -0.3], 0xffcb2e), slope = Math.atan2(0.72, 0.64)
    kit.box([0.52, 0.06, 0.97], [0, 0.45, 0.16], 0xf0504a, [slope, 0, 0], 0.02).box([0.52, 0.06, 0.16], [0, 0.09, 0.45], 0xf0504a, undefined, 0.02)
    kit.pair((s) => kit.box([0.07, 0.15, 1], [s * 0.28, 0.5, 0.17], 0xffcb2e, [slope, 0, 0], 0.03).box([0.08, 1.12, 0.08], [s * 0.28, 0.56, -0.43], 0x3c9be8).box([0.08, 0.8, 0.08], [s * 0.28, 0.4, -0.18], 0x3c9be8).ball([0.13, 0.13, 0.13], [s * 0.28, 1.14, -0.43], 0xffcb2e))
    for (const y of [0.2, 0.42, 0.64]) kit.box([0.5, 0.06, 0.07], [0, y, -0.43], CREAM, undefined, 0.02)
    return kit.done()
  },
  swing() {
    const kit = new Kit().tube(0.05, 1, [0, 1.4, 0], 0xf0504a, [0, 0, Math.PI / 2])
    return kit.pair((s) => kit.pair((q) => kit.tube(0.045, 1.46, [s * 0.44, 0.7, q * 0.2], 0x3c9be8, [-q * 0.28, 0, 0])).ball([0.17, 0.17, 0.17], [s * 0.46, 1.4, 0], 0xffcb2e).box([0.06, 0.06, 0.34], [s * 0.44, 0.5, 0], 0x3c9be8)).done()
  },
  swingMove() {
    const kit = new Kit().box([0.56, 0.07, 0.32], [0, 0.305, 0], 0xffcb2e, undefined, 0.03)
    return kit.pair((s) => kit.tube(0.018, 1.09, [s * 0.26, 0.85, 0], CREAM)).done()
  },
  musicbox() {
    const kit = new Kit().box([0.78, 0.4, 0.62], [0, 0.24, 0.02], 0xb784f0).box([0.84, 0.07, 0.68], [0, 0.05, 0.02], 0xffcb2e, undefined, 0.02).box([0.84, 0.07, 0.68], [0, 0.44, 0.02], 0xffcb2e, undefined, 0.02)
      .box([0.78, 0.56, 0.08], [0, 0.72, -0.36], 0xb784f0, [-0.22, 0, 0]).box([0.6, 0.4, 0.03], [0, 0.72, -0.305], 0xaee4f8, [-0.22, 0, 0], 0.03).shape(starShape(0.12, 0.03), [0, 0.25, 0.34], 0xfff1b8)
    return kit.tube(0.03, 0.12, [0.44, 0.25, 0.02], 0x8fa3b8, [0, 0, Math.PI / 2]).tube(0.025, 0.16, [0.5, 0.31, 0.02], 0x8fa3b8).ball([0.09, 0.09, 0.09], [0.5, 0.4, 0.02], 0xf0504a).done()
  },
  musicboxMove() { // a little dancer
    const kit = new Kit().tube(0.12, 0.04, [0, 0.49, 0.04], 0xfff1b8).tube(0.02, 0.12, [0, 0.55, 0.04], 0xffd9e8).cone(0.17, 0.2, [0, 0.67, 0.04], 0xff8fc4, undefined, 12).ball([0.12, 0.16, 0.1], [0, 0.78, 0.04], 0xff8fc4).ball([0.15, 0.15, 0.15], [0, 0.92, 0.04], 0xf5d3a6).ball([0.17, 0.12, 0.16], [0, 0.96, 0.02], 0x7a4a2e).ball([0.08, 0.08, 0.08], [0, 1.05, 0.02], 0x7a4a2e)
    return kit.pair((s) => kit.ball([0.2, 0.045, 0.045], [s * 0.13, 0.86, 0.05], 0xf5d3a6, [0, 0, s * 0.7]).ball([0.022, 0.028, 0.02], [s * 0.032, 0.92, 0.112], EYE)).done()
  },
  toadstool() {
    const kit = new Kit().tube(0.17, 0.45, [0, 0.22, 0], CREAM, undefined, 0.13).ball([0.86, 0.56, 0.86], [0, 0.56, 0], 0xf0504a)
    for (const [x, y, z] of [[0, 0.83, 0.06], [0.26, 0.72, 0.16], [-0.2, 0.73, 0.22], [0.05, 0.65, 0.36], [-0.3, 0.68, -0.12], [0.1, 0.74, -0.27]]) kit.ball([0.15, 0.1, 0.15], [x, y, z], 0xffffff)
    return kit.done()
  },
  bones() { // a smiling dinosaur skull on a little stand
    const kit = new Kit().box([0.8, 0.14, 0.7], [0, 0.07, 0], 0x8f5b3a).box([0.56, 0.44, 0.42], [0, 0.52, -0.08], 0xfff1d6, undefined, 0.14)
      .box([0.42, 0.2, 0.34], [0, 0.44, 0.24], 0xfff1d6, undefined, 0.08).box([0.4, 0.09, 0.38], [0, 0.24, 0.18], 0xf0dcb4)
    kit.pair((s) => kit.ball([0.15, 0.17, 0.08], [s * 0.15, 0.6, 0.13], 0x5a4032).cone(0.08, 0.2, [s * 0.18, 0.8, -0.1], 0xf0dcb4))
    for (const x of [-0.15, -0.05, 0.05, 0.15]) kit.cone(0.035, 0.08, [x, 0.32, 0.38], 0xffffff, [Math.PI, 0, 0], 5)
    return kit.cone(0.05, 0.16, [0, 0.6, 0.34], 0xf0dcb4).done()
  },
  magic() {
    const kit = new Kit().tube(0.04, 0.6, [0, 0.3, 0], 0x3aa88a).ball([0.34, 0.07, 0.16], [0.14, 0.2, 0], 0x3aa88a, [0, 0, 0.5]).ball([0.34, 0.07, 0.16], [-0.14, 0.28, 0], 0x3aa88a, [0, 0, -0.5])
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      kit.ball([0.26, 0.1, 0.18], [Math.cos(a) * 0.2, 0.66, Math.sin(a) * 0.2], i % 2 ? 0xb784f0 : 0x7fd4ff, [0, -a, 0.5])
    }
    return kit.ball([0.22, 0.22, 0.22], [0, 0.7, 0], 0xffe45c).done()
  },
  star: () => new Kit().tube(0.24, 0.1, [0, 0.05, 0], 0xb784f0).tube(0.05, 0.3, [0, 0.2, 0], 0xb784f0)
    .shape(starShape(0.38, 0.14), [0, 0.64, 0], 0xffd43b).done(),
  seaweed() {
    const kit = new Kit()
    for (const [x, z, n, c] of [[-0.18, 0.1, 5, 0x3aa88a], [0.16, 0.16, 4, 0x57c98a], [0.04, -0.2, 6, 0x2f8f7a]]) {
      for (let i = 0; i < n; i++) kit.ball([0.17, 0.24, 0.09], [x + Math.sin(i * 1.3 + x * 9) * 0.06, 0.09 + i * 0.15, z], c, [0, i * 0.6, 0])
    }
    return kit.done()
  },
  shell() {
    const kit = new Kit()
    for (let i = -3; i <= 3; i++) kit.ball([0.14, 0.5 - Math.abs(i) * 0.035, 0.14], [Math.sin(i * 0.36) * 0.24, 0.05 + Math.cos(i * 0.36) * 0.22, 0], i % 2 ? 0xffc9b8 : 0xff9f98, [0, 0, -i * 0.36])
    return kit.ball([0.26, 0.12, 0.2], [0, 0.06, 0], 0xff9f98).done()
  },
  cottage() { // the surprise-building button
    const kit = new Kit().box([0.86, 0.46, 0.7], [0, 0.24, 0], 0xfff3dd).box([0.2, 0.32, 0.05], [0, 0.17, 0.36], 0x3c9be8)
    kit.pair((s) => kit.box([0.15, 0.15, 0.05], [s * 0.27, 0.27, 0.36], 0x9fdcf5).box([1, 0.1, 0.56], [0, 0.64, s * 0.2], 0xd9574a, [s * 0.75, 0, 0]))
    return kit.box([0.8, 0.2, 0.36], [0, 0.54, 0], 0xfff3dd).shape(starShape(0.2, 0.08), [0.34, 0.98, 0.2], 0xffcb2e, [0, 0.7, 0.2]).done()
  },
  egg() {
    const kit = new Kit().ball([0.7, 0.88, 0.7], [0, 0.46, 0], 0xfff3dc)
    for (const [a, y, s, c] of [[0.3, 0.6, 0.2, 0xff8fb4], [1.5, 0.45, 0.22, 0x7cc7e8], [-0.8, 0.4, 0.21, 0xffcb2e], [2.8, 0.6, 0.2, 0xb784f0], [4, 0.36, 0.22, 0x6cc96a], [0.6, 0.27, 0.17, 0x6cc96a]]) {
      const r = 0.345 * Math.sqrt(Math.max(0, 1 - ((y - 0.46) / 0.44) ** 2))
      kit.ball([s, s, 0.05], [Math.sin(a) * r, y, Math.cos(a) * r], c, [0, a, 0])
    }
    return kit.done()
  },
  chest() {
    const kit = new Kit().box([0.88, 0.42, 0.66], [0, 0.23, 0], WOOD).tube(0.33, 0.88, [0, 0.45, 0], 0xdb9a55, [0, 0, Math.PI / 2])
    for (const x of [-0.34, 0, 0.34]) kit.tube(0.345, 0.1, [x, 0.45, 0], 0xffcb2e, [0, 0, Math.PI / 2]).box([0.1, 0.42, 0.7], [x, 0.22, 0], 0xffcb2e, undefined, 0.02)
    return kit.box([0.2, 0.22, 0.1], [0, 0.42, 0.35], 0xfff1b8).box([0.05, 0.1, 0.04], [0, 0.41, 0.4], 0x5a4032, undefined, 0.01).done()
  },
}

const CREATURE_KITS: Record<string, (k: Kit) => void> = {
  Bunny(k) {
    k.ball([0.5, 0.44, 0.54], [0, 0.24, -0.06], CREAM).ball([0.42, 0.38, 0.38], [0, 0.5, 0.14], CREAM).ball([0.17, 0.17, 0.17], [0, 0.26, -0.35], 0xffffff)
      .pair((s) => k.ball([0.12, 0.42, 0.09], [s * 0.1, 0.82, 0.08], CREAM, [0, 0, -s * 0.16]).ball([0.06, 0.3, 0.05], [s * 0.103, 0.82, 0.115], 0xffb3c4, [0, 0, -s * 0.16]).ball([0.14, 0.1, 0.24], [s * 0.13, 0.05, 0.12], 0xffffff))
      .face(0.53, 0.31, 0.1).ball([0.06, 0.045, 0.04], [0, 0.47, 0.335], 0xff8fa8)
  },
  Chick(k) {
    k.ball([0.52, 0.52, 0.5], [0, 0.32, 0], 0xffd84a).cone(0.065, 0.13, [0, 0.36, 0.29], 0xff9632, [Math.PI / 2, 0, 0]).face(0.43, 0.22, 0.11)
      .pair((s) => k.ball([0.1, 0.26, 0.3], [s * 0.26, 0.3, -0.03], 0xffc62e, [0.3, 0, s * 0.25]).ball([0.12, 0.05, 0.18], [s * 0.1, 0.03, 0.06], 0xff9632))
      .cone(0.04, 0.16, [0, 0.62, 0], 0xffc62e, [-0.4, 0, 0])
  },
  Frog(k) {
    k.ball([0.58, 0.42, 0.54], [0, 0.24, 0], 0x6cc94f).ball([0.44, 0.26, 0.36], [0, 0.19, 0.12], 0xd6f2a8)
      .pair((s) => k.ball([0.2, 0.2, 0.2], [s * 0.15, 0.46, 0.1], 0x6cc94f).ball([0.13, 0.14, 0.08], [s * 0.15, 0.48, 0.18], EYE).ball([0.05, 0.05, 0.03], [s * 0.15 + 0.02, 0.51, 0.215], GLINT)
        .ball([0.22, 0.2, 0.34], [s * 0.27, 0.12, -0.08], 0x58b43d).ball([0.16, 0.05, 0.16], [s * 0.2, 0.03, 0.2], 0x58b43d).ball([0.08, 0.05, 0.04], [s * 0.2, 0.31, 0.24], 0xff9c9c))
      .box([0.2, 0.025, 0.03], [0, 0.29, 0.27], 0x3f7f2c, undefined, 0.01)
  },
  Hedgehog(k) {
    k.ball([0.46, 0.38, 0.56], [0, 0.23, 0.04], 0xf2cfa0).ball([0.58, 0.5, 0.54], [0, 0.3, -0.1], 0x8a5f45)
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, t = 0.25 + (i / 26) * 1.25, x = Math.sin(t) * Math.cos(a), y = Math.cos(t), z = Math.sin(t) * Math.sin(a)
      if (z > 0.55 && y < 0.6) continue
      const up = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z)), e = new THREE.Euler().setFromQuaternion(up)
      k.cone(0.06, 0.17, [x * 0.3, 0.3 + y * 0.27, -0.1 + z * 0.28], i % 2 ? 0x6e4a35 : 0xa87a5a, [e.x, e.y, e.z], 6)
    }
    k.cone(0.1, 0.18, [0, 0.21, 0.35], 0xf2cfa0, [Math.PI / 2, 0, 0]).ball([0.09, 0.08, 0.08], [0, 0.22, 0.44], 0x33261f).face(0.3, 0.27, 0.11, 0.085)
      .pair((s) => k.ball([0.11, 0.07, 0.15], [s * 0.14, 0.03, 0.16], 0xd9ab78))
  },
  Snail(k) {
    k.ball([0.26, 0.15, 0.76], [0, 0.08, 0.04], 0xf5d28e).ball([0.24, 0.32, 0.22], [0, 0.23, 0.32], 0xf5d28e).tube(0.27, 0.24, [0, 0.35, -0.08], 0xe87fa8, [0, 0, Math.PI / 2])
      .pair((s) => k.tube(0.2, 0.05, [s * 0.12, 0.35, -0.08], 0xffb7d0, [0, 0, Math.PI / 2]).tube(0.11, 0.06, [s * 0.14, 0.35, -0.08], 0xb784f0, [0, 0, Math.PI / 2])
        .tube(0.02, 0.2, [s * 0.07, 0.45, 0.34], 0xf5d28e).ball([0.09, 0.09, 0.09], [s * 0.07, 0.56, 0.34], EYE).ball([0.03, 0.03, 0.03], [s * 0.07 + 0.015, 0.58, 0.38], GLINT).ball([0.07, 0.04, 0.03], [s * 0.08, 0.22, 0.41], 0xff9c9c))
  },
  Ladybird(k) {
    k.ball([0.58, 0.44, 0.6], [0, 0.26, -0.04], 0xee4438).box([0.025, 0.05, 0.42], [0, 0.465, -0.07], 0x33251f, undefined, 0.01).ball([0.36, 0.32, 0.26], [0, 0.25, 0.26], 0x4a3a44)
      .pair((s) => k.ball([0.13, 0.05, 0.13], [s * 0.14, 0.445, 0.04], 0x33251f, [0, 0, -s * 0.5]).ball([0.13, 0.05, 0.13], [s * 0.16, 0.42, -0.18], 0x33251f, [-0.4, 0, -s * 0.6])
        .ball([0.12, 0.13, 0.07], [s * 0.09, 0.3, 0.365], 0xffffff).ball([0.065, 0.075, 0.05], [s * 0.085, 0.3, 0.395], EYE)
        .tube(0.014, 0.18, [s * 0.09, 0.45, 0.3], 0x33251f, [0.3, 0, -s * 0.4]).ball([0.06, 0.06, 0.06], [s * 0.125, 0.54, 0.33], 0xffcb2e).ball([0.08, 0.05, 0.04], [s * 0.13, 0.2, 0.36], 0xff9c9c).ball([0.1, 0.07, 0.12], [s * 0.2, 0.04, 0.1], 0x33251f))
  },
  Fox(k) {
    k.ball([0.4, 0.38, 0.5], [0, 0.25, -0.06], 0xf08a3c).ball([0.46, 0.38, 0.38], [0, 0.5, 0.14], 0xf08a3c).cone(0.13, 0.2, [0, 0.43, 0.36], 0xfff6e6, [Math.PI / 2, 0, 0]).ball([0.07, 0.06, 0.06], [0, 0.44, 0.46], 0x33261f)
      .ball([0.26, 0.26, 0.46], [0, 0.3, -0.42], 0xf08a3c, [0.6, 0, 0]).ball([0.19, 0.19, 0.22], [0, 0.42, -0.59], 0xfff6e6)
      .pair((s) => k.cone(0.1, 0.22, [s * 0.15, 0.74, 0.1], 0xf08a3c, [0, 0, -s * 0.2], 4).cone(0.055, 0.13, [s * 0.15, 0.72, 0.15], 0x5a3a2e, [0, 0, -s * 0.2], 4).box([0.11, 0.14, 0.12], [s * 0.12, 0.07, 0.1], 0x5a3a2e))
      .face(0.54, 0.31, 0.12)
  },
  Penguin(k) {
    k.ball([0.5, 0.68, 0.46], [0, 0.38, 0], 0x3f5478).ball([0.38, 0.5, 0.26], [0, 0.33, 0.13], 0xffffff).pair((s) => k.ball([0.19, 0.2, 0.12], [s * 0.08, 0.52, 0.17], 0xffffff)
      .ball([0.09, 0.36, 0.2], [s * 0.26, 0.36, 0], 0x35486a, [0, 0, s * 0.3]).ball([0.17, 0.07, 0.22], [s * 0.12, 0.03, 0.1], 0xffa632))
      .face(0.55, 0.225, 0.1, 0.085).cone(0.06, 0.13, [0, 0.47, 0.27], 0xffa632, [Math.PI / 2, 0, 0]).tube(0.2, 0.07, [0, 0.37, 0.02], 0xf0504a, undefined, 0.215)
  },
  Turtle(k) {
    k.ball([0.66, 0.5, 0.68], [0, 0.26, -0.06], 0x3f9d57).tube(0.35, 0.07, [0, 0.17, -0.06], 0xe8d08a).ball([0.3, 0.28, 0.28], [0, 0.32, 0.36], 0x9ddb72).face(0.35, 0.475, 0.075, 0.08)
      .pair((s) => k.ball([0.17, 0.14, 0.2], [s * 0.26, 0.06, 0.16], 0x9ddb72).ball([0.17, 0.14, 0.2], [s * 0.26, 0.06, -0.26], 0x9ddb72).ball([0.17, 0.06, 0.17], [s * 0.18, 0.42, -0.06], 0x6cc96a, [0, 0, -s * 0.7]))
      .ball([0.2, 0.06, 0.2], [0, 0.49, -0.06], 0x6cc96a).ball([0.16, 0.06, 0.16], [0, 0.42, -0.27], 0x6cc96a, [-0.8, 0, 0]).ball([0.16, 0.06, 0.16], [0, 0.43, 0.13], 0x6cc96a, [0.7, 0, 0])
  },
  'Little dinosaur'(k) {
    k.ball([0.46, 0.46, 0.5], [0, 0.28, -0.06], 0x4fc3a1).ball([0.32, 0.34, 0.2], [0, 0.26, 0.11], 0xd8f5c8).ball([0.42, 0.36, 0.42], [0, 0.62, 0.12], 0x4fc3a1).ball([0.32, 0.2, 0.24], [0, 0.55, 0.28], 0x6fd6b6)
      .ball([0.22, 0.2, 0.44], [0, 0.16, -0.38], 0x4fc3a1, [0.25, 0, 0]).face(0.68, 0.3, 0.12)
      .pair((s) => k.ball([0.16, 0.14, 0.24], [s * 0.15, 0.06, 0.04], 0x3aa98a).ball([0.09, 0.09, 0.18], [s * 0.2, 0.37, 0.16], 0x3aa98a).ball([0.03, 0.03, 0.02], [s * 0.05, 0.59, 0.395], 0x2c7a65))
    for (const [y, z] of [[0.82, 0.04], [0.68, -0.12], [0.5, -0.29], [0.33, -0.42]]) k.cone(0.07, 0.14, [0, y, z], 0xff9c4a, [-0.7, 0, 0], 4)
  },
  Unicorn(k) {
    k.ball([0.4, 0.38, 0.6], [0, 0.37, -0.08], 0xffffff).ball([0.24, 0.42, 0.24], [0, 0.56, 0.17], 0xffffff, [0.4, 0, 0]).ball([0.32, 0.32, 0.4], [0, 0.74, 0.27], 0xffffff).ball([0.24, 0.2, 0.18], [0, 0.68, 0.43], 0xffd9e8)
      .cone(0.05, 0.28, [0, 1, 0.32], 0xffcb2e, [0.25, 0, 0]).face(0.78, 0.41, 0.125, 0.085, false)
      .pair((s) => k.cone(0.05, 0.14, [s * 0.12, 0.93, 0.2], 0xffffff, [0, 0, -s * 0.2]).box([0.11, 0.24, 0.12], [s * 0.11, 0.12, 0.1], 0xffffff).box([0.11, 0.24, 0.12], [s * 0.11, 0.12, -0.24], 0xffffff).box([0.12, 0.07, 0.13], [s * 0.11, 0.035, 0.1], 0xb784f0).box([0.12, 0.07, 0.13], [s * 0.11, 0.035, -0.24], 0xb784f0))
    ;[0xff7fc0, 0xffa94d, 0xffe066, 0x69db9a, 0x74c0fc, 0xb784f0].forEach((c, i) => {
      k.ball([0.13, 0.15, 0.13], [0, 0.93 - i * 0.085, 0.14 - i * 0.045], c)
      if (i < 4) k.ball([0.12, 0.15, 0.12], [0, 0.44 - i * 0.09, -0.4 - i * 0.025], c)
    })
  },
  'Baby dragon'(k) {
    k.ball([0.46, 0.46, 0.5], [0, 0.28, -0.04], 0x9a6bea).ball([0.32, 0.36, 0.2], [0, 0.26, 0.13], 0xffe3a3).ball([0.46, 0.4, 0.42], [0, 0.64, 0.12], 0x9a6bea).ball([0.32, 0.2, 0.22], [0, 0.56, 0.29], 0xb891f5)
      .ball([0.18, 0.18, 0.46], [0, 0.15, -0.38], 0x9a6bea, [0.25, 0, 0]).cone(0.1, 0.16, [0, 0.24, -0.62], 0xffcb2e, [-1.2, 0, 0], 4).face(0.7, 0.3, 0.13)
      .pair((s) => k.cone(0.05, 0.18, [s * 0.13, 0.88, 0.05], 0xffcb2e, [-0.3, 0, -s * 0.3]).ball([0.44, 0.34, 0.05], [s * 0.36, 0.5, -0.18], 0xff9ec7, [0, s * 0.5, s * 0.6]).ball([0.16, 0.13, 0.22], [s * 0.15, 0.06, 0.06], 0x7f50d4).ball([0.09, 0.09, 0.16], [s * 0.2, 0.36, 0.17], 0x7f50d4).ball([0.03, 0.03, 0.02], [s * 0.06, 0.6, 0.395], 0x5f38a8))
    for (const [y, z] of [[0.84, -0.03], [0.62, -0.16], [0.44, -0.28]]) k.cone(0.06, 0.13, [0, y, z], 0xffcb2e, [-0.7, 0, 0], 4)
  },
  Lamb(k) {
    k.ball([0.5, 0.44, 0.6], [0, 0.34, -0.08], 0xffffff)
    for (let i = 0; i < 20; i++) { // woolly curls
      const t = Math.acos(1 - ((i + 0.5) / 20) * 1.5), a = i * 2.4
      k.ball([0.2, 0.2, 0.2], [Math.sin(t) * Math.cos(a) * 0.21, 0.36 + Math.cos(t) * 0.19, -0.08 + Math.sin(t) * Math.sin(a) * 0.26], i % 2 ? 0xffffff : 0xfff6e6)
    }
    k.ball([0.32, 0.34, 0.32], [0, 0.53, 0.24], 0xf2cfb0).ball([0.32, 0.2, 0.28], [0, 0.69, 0.16], 0xffffff).ball([0.08, 0.05, 0.04], [0, 0.48, 0.4], 0xff8fa8).face(0.56, 0.37, 0.1, 0.085)
      .pair((s) => k.ball([0.2, 0.09, 0.12], [s * 0.22, 0.6, 0.2], 0xf2cfb0, [0, 0, -s * 0.45]).box([0.1, 0.2, 0.1], [s * 0.13, 0.1, 0.1], 0x8a6a58).box([0.1, 0.2, 0.1], [s * 0.13, 0.1, -0.24], 0x8a6a58))
  },
  Butterfly(k) {
    k.ball([0.22, 0.44, 0.22], [0, 0.3, 0], 0x7a5bd0).ball([0.36, 0.34, 0.34], [0, 0.6, 0.06], 0x9478e8).face(0.62, 0.21, 0.09, 0.09)
      .pair((s) => k.ball([0.42, 0.46, 0.05], [s * 0.3, 0.56, -0.1], 0xff8fc4, [0, s * 0.35, -s * 0.35]).ball([0.32, 0.32, 0.05], [s * 0.25, 0.24, -0.1], 0xffb347, [0, s * 0.35, s * 0.4])
        .ball([0.2, 0.22, 0.07], [s * 0.33, 0.6, -0.1], 0xffe066, [0, s * 0.35, -s * 0.35]).ball([0.13, 0.13, 0.07], [s * 0.28, 0.23, -0.1], 0xfff6e6, [0, s * 0.35, 0])
        .tube(0.014, 0.2, [s * 0.09, 0.82, 0.08], 0x5a3fa8, [0.2, 0, -s * 0.45]).ball([0.07, 0.07, 0.07], [s * 0.135, 0.91, 0.1], 0xffcb2e).ball([0.09, 0.06, 0.13], [s * 0.07, 0.05, 0.04], 0x5a3fa8))
  },
  Seal(k) {
    k.ball([0.52, 0.42, 0.72], [0, 0.23, -0.1], 0x9fb4c9).ball([0.36, 0.3, 0.4], [0, 0.2, 0.12], 0xe4eef6).ball([0.42, 0.42, 0.42], [0, 0.46, 0.17], 0x9fb4c9).ball([0.22, 0.14, 0.14], [0, 0.42, 0.36], 0xe4eef6).ball([0.09, 0.07, 0.06], [0, 0.47, 0.43], 0x33404f)
      .face(0.53, 0.34, 0.12, 0.11)
      .pair((s) => k.ball([0.34, 0.07, 0.2], [s * 0.3, 0.07, 0.1], 0x7f97b0, [0, s * 0.5, -s * 0.12]).ball([0.2, 0.07, 0.28], [s * 0.1, 0.12, -0.5], 0x7f97b0, [0.3, -s * 0.5, 0]).tube(0.008, 0.14, [s * 0.14, 0.41, 0.4], 0xffffff, [0, 0, Math.PI / 2 - s * 0.15]))
  },
  'Polar bear cub'(k) {
    k.ball([0.52, 0.46, 0.56], [0, 0.28, -0.08], 0xffffff).ball([0.48, 0.42, 0.4], [0, 0.52, 0.14], 0xffffff).ball([0.24, 0.17, 0.16], [0, 0.45, 0.34], 0xf3ece0).ball([0.1, 0.07, 0.06], [0, 0.5, 0.415], 0x33251f).ball([0.13, 0.13, 0.13], [0, 0.34, -0.37], 0xffffff)
      .face(0.57, 0.31, 0.12, 0.095)
      .pair((s) => k.ball([0.16, 0.16, 0.1], [s * 0.18, 0.72, 0.1], 0xffffff).ball([0.09, 0.09, 0.05], [s * 0.18, 0.72, 0.145], 0xffc2cf).ball([0.18, 0.16, 0.22], [s * 0.17, 0.07, 0.12], 0xf3ece0).ball([0.18, 0.16, 0.2], [s * 0.17, 0.07, -0.26], 0xf3ece0))
      .box([0.3, 0.08, 0.05], [0, 0.35, 0.21], 0x3c9be8, [0.35, 0, 0]).tube(0.21, 0.08, [0, 0.36, 0.05], 0x3c9be8, [0.2, 0, 0], 0.2)
  },
  Parrot(k) {
    k.ball([0.42, 0.52, 0.4], [0, 0.33, -0.02], 0xee4b3f).ball([0.28, 0.36, 0.2], [0, 0.29, 0.12], 0xffd84a).ball([0.4, 0.38, 0.38], [0, 0.6, 0.03], 0xee4b3f)
      .pair((s) => k.ball([0.17, 0.2, 0.08], [s * 0.1, 0.61, 0.18], 0xffffff).ball([0.1, 0.36, 0.26], [s * 0.22, 0.34, -0.05], 0x3c9be8, [0.25, 0, s * 0.2]).ball([0.08, 0.2, 0.18], [s * 0.245, 0.24, -0.13], 0x5cb838, [0.35, 0, s * 0.2]).ball([0.12, 0.05, 0.17], [s * 0.1, 0.03, 0.07], 0x8a7a70))
      .face(0.63, 0.215, 0.1, 0.085, false).ball([0.13, 0.17, 0.17], [0, 0.54, 0.24], 0x4a4450).cone(0.055, 0.12, [0, 0.47, 0.29], 0x4a4450, [Math.PI - 0.2, 0, 0])
      .ball([0.12, 0.09, 0.42], [0, 0.14, -0.33], 0x3c9be8, [0.45, 0, 0]).ball([0.09, 0.08, 0.34], [0.07, 0.13, -0.28], 0xffcb2e, [0.45, -0.2, 0])
    for (const [z, h] of [[0.06, 0.16], [-0.02, 0.2], [-0.1, 0.16]]) k.ball([0.07, h, 0.08], [0, 0.8, z], 0xffcb2e, [-0.4, 0, 0])
  },
  'Little monkey'(k) {
    const FUR = 0xa06a42, SKIN = 0xf5d3a6
    k.ball([0.38, 0.42, 0.36], [0, 0.27, -0.03], FUR).ball([0.25, 0.3, 0.16], [0, 0.25, 0.1], SKIN).ball([0.46, 0.42, 0.4], [0, 0.6, 0.05], FUR).ball([0.3, 0.2, 0.16], [0, 0.52, 0.2], SKIN)
      .pair((s) => k.ball([0.19, 0.22, 0.12], [s * 0.085, 0.63, 0.19], SKIN).ball([0.17, 0.19, 0.08], [s * 0.26, 0.6, 0.02], FUR).ball([0.1, 0.12, 0.06], [s * 0.265, 0.6, 0.05], SKIN)
        .ball([0.1, 0.32, 0.12], [s * 0.21, 0.28, 0.05], FUR, [-0.5, 0, s * 0.3]).ball([0.11, 0.09, 0.11], [s * 0.25, 0.17, 0.14], SKIN).ball([0.15, 0.1, 0.22], [s * 0.13, 0.05, 0.08], SKIN).ball([0.025, 0.03, 0.02], [s * 0.025, 0.56, 0.285], 0x6b4423))
      .face(0.63, 0.25, 0.085, 0.085).box([0.13, 0.02, 0.02], [0, 0.49, 0.28], 0x6b4423, undefined, 0.01)
      .shape(new THREE.TorusGeometry(0.17, 0.035, 7, 16, Math.PI * 1.5), [0, 0.34, -0.32], FUR, [0, Math.PI / 2, 0])
  },
  Crab(k) {
    const SHELL = 0xff7a4d
    k.ball([0.66, 0.36, 0.46], [0, 0.25, 0], SHELL).ball([0.5, 0.18, 0.36], [0, 0.17, 0.06], 0xffc9a3).box([0.16, 0.025, 0.03], [0, 0.23, 0.235], 0xa83e20, undefined, 0.01)
      .pair((s) => {
        k.tube(0.03, 0.18, [s * 0.12, 0.45, 0.1], SHELL).ball([0.15, 0.16, 0.13], [s * 0.12, 0.56, 0.11], 0xffffff).ball([0.09, 0.1, 0.06], [s * 0.12, 0.565, 0.165], EYE).ball([0.035, 0.035, 0.03], [s * 0.12 + 0.015, 0.595, 0.19], GLINT).ball([0.08, 0.05, 0.04], [s * 0.18, 0.27, 0.215], 0xff9c9c)
          .ball([0.12, 0.12, 0.2], [s * 0.36, 0.28, 0.16], SHELL, [0, s * 0.5, 0]).ball([0.24, 0.24, 0.18], [s * 0.42, 0.38, 0.28], 0xff6238).cone(0.06, 0.17, [s * 0.36, 0.52, 0.3], 0xff6238, [0, 0, s * 0.25], 6).cone(0.06, 0.17, [s * 0.49, 0.51, 0.3], 0xff6238, [0, 0, -s * 0.35], 6)
        for (const z of [-0.14, 0, 0.12]) k.ball([0.2, 0.08, 0.08], [s * 0.36, 0.09, z], 0xe85f35, [0, 0, -s * 0.6])
      })
  },
  Octopus(k) {
    const SKIN = 0xb673e6
    k.ball([0.56, 0.6, 0.52], [0, 0.52, -0.02], SKIN).face(0.47, 0.24, 0.12, 0.12).box([0.09, 0.03, 0.03], [0, 0.37, 0.24], 0x6f3a9c, undefined, 0.014)
    for (const [x, y, z, r] of [[0.13, 0.75, 0.1, 0.11], [-0.16, 0.7, 0.08, 0.08], [0, 0.8, -0.06, 0.09]]) k.ball([r, r * 0.6, r], [x, y, z], 0xd6a6f7)
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a)
      k.ball([0.17, 0.2, 0.17], [x * 0.2, 0.19, z * 0.2], SKIN).ball([0.15, 0.12, 0.15], [x * 0.31, 0.08, z * 0.31], i % 2 ? SKIN : 0xc78cf0).ball([0.1, 0.1, 0.1], [x * 0.4, 0.09, z * 0.4], 0xd6a6f7)
    }
  },
}

export function creatureKit(name: string, sleepy = false) {
  const kit = new Kit(sleepy)
  CREATURE_KITS[name](kit)
  return kit
}

