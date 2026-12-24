import * as THREE from 'three'
import { Kit, petals, starShape } from './models'

/**
 * The little things of little.ts, at their real size. Small things stand on the
 * origin and fit in half a block; wall things hang with their back at the
 * origin, facing +z; a rug lies on one block. `look` is the version shown.
 */
const WOOD = 0xc98645, DARK = 0x9a6233, CREAM = 0xfff6e6, GREEN = 0x4fa845
const BRIGHT = [0xf0504a, 0x3c9be8, 0xffcb2e, 0x5cb838, 0x7a6cf0]

function frame(k: Kit, color: number, back: number) {
  return k.box([0.46, 0.46, 0.04], [0, 0, 0.02], color, undefined, 0.02).box([0.37, 0.37, 0.02], [0, 0, 0.04], back, undefined, 0.01)
}

export const TRINKETS: Record<string, (look: number) => THREE.BufferGeometry> = {
  Teddy() {
    const k = new Kit(), fur = 0xb9783f, pale = 0xf2cf9b
    k.ball([0.24, 0.24, 0.2], [0, 0.13, 0], fur).ball([0.15, 0.16, 0.08], [0, 0.13, 0.08], pale).ball([0.24, 0.21, 0.2], [0, 0.33, 0], fur).ball([0.12, 0.09, 0.09], [0, 0.3, 0.09], pale)
    k.pair((s) => k.ball([0.1, 0.1, 0.07], [s * 0.1, 0.42, 0], fur).ball([0.1, 0.09, 0.16], [s * 0.09, 0.05, 0.1], fur).ball([0.08, 0.15, 0.09], [s * 0.13, 0.19, 0.04], fur, [0.3, 0, s * 0.5]))
    return k.face(0.36, 0.09, 0.05, 0.035, false).ball([0.04, 0.03, 0.03], [0, 0.325, 0.135], 0x33251f).box([0.11, 0.05, 0.03], [0, 0.235, 0.1], 0xf0504a, undefined, 0.015).done()
  },
  Cake(look) {
    const k = new Kit(), icing = [0xff9cc4, 0x8f5b3a, 0x9fdcf5][look]
    k.tube(0.2, 0.025, [0, 0.013, 0], 0xffffff).tube(0.16, 0.13, [0, 0.09, 0], 0xffe2a8).tube(0.168, 0.06, [0, 0.165, 0], icing)
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.ball([0.05, 0.05, 0.05], [Math.sin(a) * 0.13, 0.2, Math.cos(a) * 0.13], 0xffffff).ball([0.05, 0.08, 0.04], [Math.sin(a) * 0.16, 0.14, Math.cos(a) * 0.16], icing) }
    return k.tube(0.014, 0.1, [0, 0.24, 0], 0xf0504a).ball([0.035, 0.055, 0.035], [0, 0.31, 0], 0xffcb2e).done()
  },
  Picture(look) {
    const k = frame(new Kit(), [DARK, 0xffcb2e, 0xf0504a, WOOD, 0x7a6cf0][look], [0xbfe6f8, 0xffe9b8, 0xfff6e6, 0x9fdcf5, 0x2c3568][look])
    if (look === 0) k.ball([0.1, 0.1, 0.02], [0.09, 0.09, 0.05], 0xffcb2e).ball([0.26, 0.16, 0.02], [-0.05, -0.12, 0.05], GREEN).ball([0.22, 0.12, 0.022], [0.09, -0.13, 0.05], 0x86c844)
    if (look === 1) k.ball([0.2, 0.17, 0.03], [0, -0.02, 0.05], 0xf08a3c).pair((s) => k.cone(0.045, 0.09, [s * 0.07, 0.08, 0.05], 0xf08a3c).ball([0.025, 0.035, 0.02], [s * 0.04, 0, 0.066], 0x33251f)).ball([0.03, 0.02, 0.02], [0, -0.035, 0.068], 0xff7fb5)
    if (look === 2) k.shape(heart(0.12), [0, 0, 0.045], 0xf0504a)
    if (look === 3) k.box([0.2, 0.06, 0.02], [0, -0.07, 0.05], DARK, undefined, 0.02).cone(0.085, 0.17, [0.02, 0.05, 0.05], 0xffffff, undefined, 4).box([0.35, 0.07, 0.022], [0, -0.14, 0.05], 0x3c9be8, undefined, 0.005)
    if (look === 4) { k.cone(0.05, 0.1, [0, 0.11, 0.05], 0xf0504a).tube(0.05, 0.14, [0, -0.01, 0.05], 0xffffff).cone(0.04, 0.09, [0, -0.12, 0.05], 0xffa62e, [Math.PI, 0, 0]); for (const [x, y] of [[-0.12, 0.1], [0.12, 0.02], [-0.1, -0.1], [0.11, 0.13]]) k.ball([0.025, 0.025, 0.02], [x, y, 0.05], 0xffe58a) }
    return k.done()
  },
  Rug(look) {
    const k = new Kit()
    if (look === 4) { BRIGHT.concat(0xff8fb4).forEach((c, i) => k.box([0.96, 0.03, 0.17], [0, 0.015, -0.4 + i * 0.16], c, undefined, 0.01)); return k.done() }
    const [a, b] = [[0xf0504a, CREAM], [0x3c9be8, 0xffffff], [0x5cb838, 0xffe58a], [0xff8fb4, 0xffffff]][look]
    return k.box([1, 0.03, 1], [0, 0.015, 0], a, undefined, 0.01).box([0.8, 0.012, 0.8], [0, 0.034, 0], b, undefined, 0.005).box([0.62, 0.012, 0.62], [0, 0.04, 0], a, undefined, 0.005).shape(starShape(0.16, 0.001).rotateX(-Math.PI / 2).scale(1, 0.2, 1), [0, 0.048, 0], b).done()
  },
  Plant(look) {
    const k = new Kit().tube(0.1, 0.15, [0, 0.075, 0], [0xd9694f, 0x3c9be8, 0xffcb2e][look], undefined, 0.13).tube(0.115, 0.02, [0, 0.15, 0], 0x6b4a30)
    if (look === 1) { k.ball([0.17, 0.27, 0.17], [0, 0.28, 0], GREEN).ball([0.09, 0.13, 0.09], [0.11, 0.29, 0], GREEN, [0, 0, -0.4]); return petals(k, 0, 0.42, 0, 0xff8fb4, 0.035), k.done() }
    for (let i = 0; i < 7; i++) { const a = i * 0.9; k.ball([0.08, 0.28, 0.05], [Math.sin(a) * 0.08, 0.28, Math.cos(a) * 0.08], i % 2 ? GREEN : 0x6cc25a, [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5]) }
    if (look === 2) for (let i = 0; i < 3; i++) { const a = i * 2.1; petals(k, Math.sin(a) * 0.09, 0.4, Math.cos(a) * 0.09, [0xf0504a, 0xffffff, 0x7a6cf0][i], 0.04) }
    return k.done()
  },
  'Little lamp'(look) {
    return new Kit().tube(0.09, 0.03, [0, 0.015, 0], WOOD).tube(0.022, 0.2, [0, 0.12, 0], WOOD).tube(0.15, 0.17, [0, 0.29, 0], [0xffe58a, 0xff9cc4, 0x9fdcf5, 0xb8e986][look], undefined, 0.085).ball([0.04, 0.04, 0.04], [0, 0.385, 0], WOOD).done()
  },
  Books() {
    const k = new Kit()
    ;[[0.3, 0x3c9be8, 0.1], [0.27, 0xf0504a, -0.15], [0.24, 0xffcb2e, 0.25]].forEach(([w, c, turn], i) => k.box([w, 0.065, w * 0.75], [0, 0.035 + i * 0.068, 0], c, [0, turn, 0], 0.012).box([w * 0.96, 0.042, w * 0.75], [0.012, 0.035 + i * 0.068, 0.008], 0xfffaf0, [0, turn, 0], 0.005))
    return k.done()
  },
  Teapot() {
    const k = new Kit(), c = 0x9fdcf5
    k.ball([0.23, 0.2, 0.23], [-0.03, 0.11, -0.03], c).ball([0.045, 0.045, 0.045], [-0.03, 0.225, -0.03], 0xf0504a).tube(0.02, 0.13, [0.11, 0.14, -0.03], c, [0, 0, -0.8]).shape(new THREE.TorusGeometry(0.05, 0.015, 6, 12), [-0.15, 0.12, -0.03], c)
    return k.tube(0.042, 0.07, [0.1, 0.035, 0.14], 0xffffff, undefined, 0.055).tube(0.045, 0.006, [0.1, 0.069, 0.14], DARK).done()
  },
  'Fish bowl'(look) {
    const k = new Kit().ball([0.36, 0.3, 0.36], [0, 0.16, 0], 0xaee4f8).tube(0.105, 0.035, [0, 0.31, 0], 0xe4f8ff).tube(0.1, 0.03, [0, 0.015, 0], 0xf6dc9c), c = [0xff8a1f, 0xf0504a, 0xffcb2e][look]
    for (const a of [0, 2.1, 4.2]) k.ball([0.11, 0.075, 0.05], [Math.sin(a) * 0.165, 0.17, Math.cos(a) * 0.165], c, [0, a, 0]).cone(0.035, 0.05, [Math.sin(a - 0.4) * 0.172, 0.17, Math.cos(a - 0.4) * 0.172], c, [0, a, -Math.PI / 2], 4).ball([0.014, 0.02, 0.014], [Math.sin(a + 0.16) * 0.19, 0.18, Math.cos(a + 0.16) * 0.19], 0x33251f)
    return k.done()
  },
  Clock(look) {
    const k = new Kit().tube(0.22, 0.05, [0, 0, 0.025], [0xf0504a, WOOD, 0x3c9be8][look], [Math.PI / 2, 0, 0]).tube(0.175, 0.02, [0, 0, 0.05], 0xfffaf0, [Math.PI / 2, 0, 0])
    for (let i = 0; i < 12; i++) k.ball([0.02, 0.02, 0.012], [Math.sin(i * 0.5236) * 0.145, Math.cos(i * 0.5236) * 0.145, 0.062], DARK)
    return k.box([0.02, 0.12, 0.012], [0, 0.05, 0.066], 0x33251f, undefined, 0.005).box([0.09, 0.02, 0.012], [0.04, 0, 0.066], 0x33251f, undefined, 0.005).done()
  },
  'Fruit bowl'() {
    const k = new Kit().tube(0.09, 0.09, [0, 0.05, 0], WOOD, undefined, 0.19)
    k.ball([0.12, 0.12, 0.12], [-0.07, 0.14, 0.05], 0xf0504a).ball([0.12, 0.12, 0.12], [0.07, 0.14, 0.05], 0xff9632).ball([0.12, 0.12, 0.12], [0, 0.14, -0.08], 0x86c844).ball([0.09, 0.09, 0.09], [0, 0.2, 0.01], 0x7a4fc0)
    for (const y of [0, 0.35]) k.ball([0.22, 0.05, 0.05], [0.03, 0.2 + y * 0.05, -0.02 + y * 0.1], 0xffcb2e, [0, 0.5, 0.25])
    return k.done()
  },
  'Toy car'() {
    const k = new Kit().box([0.2, 0.1, 0.38], [0, 0.1, 0], 0xf0504a, undefined, 0.04).box([0.17, 0.1, 0.19], [0, 0.19, -0.03], 0x9fdcf5, undefined, 0.035).box([0.18, 0.025, 0.2], [0, 0.24, -0.03], 0xf0504a, undefined, 0.01)
    k.pair((s) => { for (const z of [-0.11, 0.11]) k.tube(0.055, 0.05, [s * 0.1, 0.055, z], 0x3a3a48, [0, 0, Math.PI / 2]).tube(0.025, 0.056, [s * 0.1, 0.055, z], 0xffcb2e, [0, 0, Math.PI / 2]); k.ball([0.05, 0.05, 0.03], [s * 0.06, 0.11, 0.19], 0xffe58a) })
    return k.done()
  },
  Ball(look) {
    const k = new Kit(), c = [0xf0504a, 0x3c9be8, 0xff8fb4, 0x5cb838][look]
    for (let i = 0; i < 6; i++) k.shape(new THREE.SphereGeometry(0.15, 5, 14, i * Math.PI / 3, Math.PI / 3), [0, 0.15, 0], i % 2 ? 0xffffff : c, [0.35, 0, 0.35])
    return k.done()
  },
  'Toy bricks'() {
    const k = new Kit()
    return k.box([0.15, 0.15, 0.15], [-0.09, 0.075, 0.04], 0xf0504a, [0, 0.2, 0], 0.02).box([0.15, 0.15, 0.15], [0.09, 0.075, 0], 0x3c9be8, [0, -0.15, 0], 0.02).box([0.15, 0.15, 0.15], [0, 0.225, 0.02], 0xffcb2e, [0, 0.5, 0], 0.02).cone(0.1, 0.11, [0, 0.355, 0.02], 0x5cb838, [0, 0.5, 0], 4).done()
  },
  Duck() {
    const k = new Kit().ball([0.2, 0.15, 0.28], [0, 0.085, 0], 0xffcb2e).ball([0.16, 0.15, 0.15], [0, 0.21, 0.08], 0xffcb2e).cone(0.05, 0.1, [0, 0.13, -0.14], 0xffcb2e, [-0.9, 0, 0]).ball([0.09, 0.03, 0.08], [0, 0.2, 0.17], 0xff8a1f)
    return k.pair((s) => k.ball([0.04, 0.08, 0.15], [s * 0.095, 0.1, -0.01], 0xffb81f).ball([0.028, 0.034, 0.02], [s * 0.045, 0.24, 0.145], 0x33251f)).done()
  },
  Radio() {
    const k = new Kit().box([0.36, 0.22, 0.14], [0, 0.12, 0], 0x35b5a0, undefined, 0.04).tube(0.065, 0.02, [-0.09, 0.11, 0.07], 0xfff6e6, [Math.PI / 2, 0, 0]).tube(0.035, 0.03, [-0.09, 0.11, 0.07], DARK, [Math.PI / 2, 0, 0])
    k.box([0.13, 0.05, 0.02], [0.08, 0.16, 0.07], 0xffe58a, undefined, 0.01).tube(0.007, 0.2, [0.14, 0.31, -0.03], 0x8fa3b8, [0, 0, -0.35])
    for (const x of [0.04, 0.12]) k.ball([0.04, 0.04, 0.03], [x, 0.08, 0.075], 0xf0504a)
    return k.done()
  },
  Flags(look) {
    const k = new Kit()
    for (let i = 0; i < 4; i++) {
      const x = -0.19 + i * 0.125, y = 0.08 - Math.sin((i + 0.5) / 4 * Math.PI) * 0.07
      if (look) k.shape(starShape(0.05, 0.005), [x, y, 0.035], 0xffdf6b)
      else k.cone(0.06, 0.13, [x, y - 0.05, 0.025], BRIGHT[i], [Math.PI, 0, 0], 3)
      k.box([0.13, 0.014, 0.014], [x, y + 0.02, 0.02], CREAM, [0, 0, [-0.35, -0.1, 0.1, 0.35][i]], 0.005)
    }
    return k.done()
  },
  Mirror(look) {
    const k = new Kit(), c = [0xffcb2e, 0xff8fb4, 0x7a6cf0][look]
    return k.ball([0.42, 0.48, 0.07], [0, 0, 0.02], c).ball([0.32, 0.38, 0.05], [0, 0, 0.045], 0xd4f1fb).box([0.03, 0.17, 0.01], [-0.05, 0.03, 0.071], 0xffffff, [0, 0, -0.5], 0.004).done()
  },
}

function heart(r: number) {
  const s = new THREE.Shape().moveTo(0, -r)
  s.bezierCurveTo(-r * 1.9, r * 0.1, -r * 0.9, r * 1.5, 0, r * 0.45)
  s.bezierCurveTo(r * 0.9, r * 1.5, r * 1.9, r * 0.1, 0, -r)
  return new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: false })
}
