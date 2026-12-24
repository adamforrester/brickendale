import * as THREE from 'three'
import { creatureKit, Kit, petals, starShape } from './models'
import { COLORS, HAIRS, SKINS, type Look, type Styled } from './wear'

/**
 * People and everything that can be worn. Clothes are made once, around their
 * own origin, then scaled to fit whoever is wearing them.
 */
export type Pose = 'stand' | 'doze' | 'sit' | 'lie'

/** Where things go: top of the head and its width, the eyes, the neck and its radius, and the back. */
interface Fit { top: [number, number, number]; eyes: [number, number, number]; neck: [number, number, number]; back: [number, number] }
const FITS: Record<string, Fit> = {
  Bunny: { top: [0.67, 0.13, 0.4], eyes: [0.53, 0.31, 0.1], neck: [0.35, 0.09, 0.18], back: [0.4, -0.25] },
  Chick: { top: [0.55, 0, 0.42], eyes: [0.43, 0.22, 0.11], neck: [0.25, 0, 0.25], back: [0.42, -0.21] },
  Frog: { top: [0.43, -0.03, 0.4], eyes: [0.48, 0.19, 0.15], neck: [0.17, 0.02, 0.27], back: [0.32, -0.22] },
  Hedgehog: { top: [0.54, -0.04, 0.42], eyes: [0.3, 0.27, 0.11], neck: [0.17, 0.12, 0.23], back: [0.42, -0.34] },
  Snail: { top: [0.38, 0.32, 0.24], eyes: [0.56, 0.35, 0.07], neck: [0.15, 0.28, 0.11], back: [0.46, -0.33] },
  Ladybird: { top: [0.4, 0.23, 0.32], eyes: [0.3, 0.4, 0.085], neck: [0.13, 0.22, 0.17], back: [0.36, -0.3] },
  Fox: { top: [0.68, 0.11, 0.4], eyes: [0.54, 0.31, 0.12], neck: [0.34, 0.09, 0.17], back: [0.4, -0.23] },
  Penguin: { top: [0.7, 0, 0.38], eyes: [0.55, 0.24, 0.1], neck: [0.38, 0.02, 0.22], back: [0.46, -0.19] },
  Turtle: { top: [0.45, 0.35, 0.3], eyes: [0.35, 0.475, 0.075], neck: [0.21, 0.31, 0.14], back: [0.46, -0.3] },
  'Little dinosaur': { top: [0.79, 0.1, 0.4], eyes: [0.68, 0.3, 0.12], neck: [0.45, 0.07, 0.18], back: [0.42, -0.25] },
  Unicorn: { top: [0.89, 0.2, 0.32], eyes: [0.78, 0.42, 0.125], neck: [0.52, 0.16, 0.14], back: [0.52, -0.16] },
  'Baby dragon': { top: [0.83, 0.1, 0.42], eyes: [0.7, 0.3, 0.13], neck: [0.45, 0.08, 0.19], back: [0.44, -0.24] },
  Lamb: { top: [0.76, 0.16, 0.34], eyes: [0.56, 0.37, 0.1], neck: [0.38, 0.17, 0.18], back: [0.44, -0.33] },
  Butterfly: { top: [0.78, 0.04, 0.36], eyes: [0.63, 0.24, 0.1], neck: [0.44, 0.02, 0.13], back: [0.34, -0.2] },
  Seal: { top: [0.66, 0.16, 0.36], eyes: [0.53, 0.35, 0.11], neck: [0.32, 0.13, 0.2], back: [0.42, -0.2] },
  'Polar bear cub': { top: [0.71, 0.12, 0.42], eyes: [0.56, 0.32, 0.11], neck: [0.36, 0.1, 0.2], back: [0.42, -0.27] },
  Parrot: { top: [0.76, 0.02, 0.36], eyes: [0.62, 0.2, 0.11], neck: [0.42, 0.02, 0.18], back: [0.4, -0.2] },
  'Little monkey': { top: [0.8, 0.06, 0.4], eyes: [0.62, 0.26, 0.09], neck: [0.41, 0.05, 0.16], back: [0.36, -0.2] },
  Crab: { top: [0.42, 0, 0.36], eyes: [0.56, 0.16, 0.12], neck: [0.13, 0.1, 0.24], back: [0.3, -0.24] },
  Octopus: { top: [0.8, -0.02, 0.44], eyes: [0.47, 0.25, 0.12], neck: [0.27, 0, 0.24], back: [0.44, -0.24] },
}
const PERSON_FIT: Fit = { top: [0.85, -0.01, 0.46], eyes: [0.64, 0.2, 0.1], neck: [0.455, 0, 0.13], back: [0.4, -0.12] }

const pick = (list: number[], n: number | undefined, or = 0) => list[n ?? or] ?? list[or]
const RAINBOW = [0xf0504a, 0xff9632, 0xffcb2e, 0x5cb838, 0x3c9be8, 0x7a6cf0]

function ring(r: number, thick: number) { return new THREE.TorusGeometry(r, thick, 7, 22) }

/** Hats sit on the origin and suit a head 0.4 wide. */
const HATS: ((k: Kit, c: number) => void)[] = [
  () => {},
  (k, c) => k.ball([0.44, 0.34, 0.44], [0, 0, 0], c).ball([0.34, 0.05, 0.3], [0, 0.01, 0.26], c).ball([0.06, 0.05, 0.06], [0, 0.17, 0], 0xffffff),
  (k, c) => {
    k.tube(0.19, 0.12, [0, 0.05, 0], c, undefined, 0.2)
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, x = Math.sin(a) * 0.17, z = Math.cos(a) * 0.17; k.cone(0.06, 0.13, [x, 0.16, z], c, undefined, 5).ball([0.06, 0.06, 0.06], [x, 0.24, z], i % 2 ? 0xffffff : 0xff7fb5) }
  },
  (k, c) => k.tube(0.27, 0.04, [0, 0.02, 0], c).tube(0.165, 0.32, [0, 0.19, 0], c, undefined, 0.185).tube(0.17, 0.06, [0, 0.07, 0], c === 0xf0504a ? 0xffcb2e : 0xf0504a),
  (k, c) => k.ball([0.46, 0.42, 0.46], [0, 0, 0], c).shape(ring(0.205, 0.045), [0, 0.01, 0], 0xffffff, [Math.PI / 2, 0, 0]).ball([0.13, 0.13, 0.13], [0, 0.23, 0], 0xffffff),
  (k, c) => k.pair((s) => k.cone(0.1, 0.18, [s * 0.1, 0.07, 0.06], c, [0, 0, s * Math.PI / 2], 8)).ball([0.09, 0.09, 0.09], [0, 0.07, 0.07], c),
  (k, c) => { k.cone(0.16, 0.36, [0, 0.17, 0], c, undefined, 14).ball([0.1, 0.1, 0.1], [0, 0.36, 0], 0xffffff); for (let i = 0; i < 5; i++) k.ball([0.05, 0.05, 0.05], [Math.sin(i * 1.26) * 0.115, 0.1, Math.cos(i * 1.26) * 0.115], 0xffffff) },
  (k, c) => { for (let i = 0; i < 8; i++) petals(k, Math.sin(i * 0.785) * 0.2, 0.02, Math.cos(i * 0.785) * 0.2, i % 2 ? c : 0xffffff, 0.05) },
  (k, c) => k.pair((s) => k.cone(0.1, 0.18, [s * 0.14, 0.08, 0], c, [0, 0, -s * 0.25], 4).cone(0.055, 0.11, [s * 0.14, 0.07, 0.04], 0xffc4d6, [0, 0, -s * 0.25], 4)),
  (k) => { k.tube(0.17, 0.16, [0, 0.07, 0], 0xffffff).ball([0.26, 0.2, 0.26], [0, 0.22, 0], 0xffffff); for (let i = 0; i < 5; i++) k.ball([0.2, 0.18, 0.2], [Math.sin(i * 1.26) * 0.12, 0.2, Math.cos(i * 1.26) * 0.12], 0xffffff) },
  (k, c) => { k.tube(0.3, 0.035, [0, 0.02, 0], c).cone(0.19, 0.5, [0, 0.27, -0.01], c, [-0.08, 0, 0], 14); for (const [x, y] of [[0, 0.16], [-0.07, 0.28], [0.05, 0.36]]) k.shape(starShape(0.045, 0.015), [x, y, 0.19 - y * 0.34], 0xffcb2e, [-0.35, 0, 0]) },
  (k, c) => k.ball([0.45, 0.34, 0.45], [0, 0, 0], c).tube(0.015, 0.12, [0, 0.21, 0], 0x4a4f63).pair((s) => k.ball([0.26, 0.03, 0.09], [s * 0.13, 0.27, 0], s > 0 ? 0xffcb2e : 0xf0504a)),
]
/** Glasses suit eyes 0.1 either side of the middle. */
const GLASSES: ((k: Kit, c: number) => void)[] = [
  () => {},
  (k, c) => k.pair((s) => k.shape(ring(0.078, 0.015), [s * 0.1, 0, 0], c)).box([0.06, 0.02, 0.02], [0, 0.01, 0], c, undefined, 0.005),
  (k, c) => k.pair((s) => k.box([0.17, 0.115, 0.03], [s * 0.1, 0, 0], 0x2b2f3f, undefined, 0.03).box([0.19, 0.03, 0.035], [s * 0.1, 0.055, 0], c, undefined, 0.01)).box([0.06, 0.025, 0.03], [0, 0.045, 0], c, undefined, 0.005),
  (k, c) => k.pair((s) => k.shape(starShape(0.12, 0.012), [s * 0.115, 0, 0], c).shape(starShape(0.075, 0.03), [s * 0.115, 0, 0.012], 0x2b2f3f)),
]
/** Neckwear suits a neck of radius 0.2. */
const NECKS: ((k: Kit, c: number) => void)[] = [
  () => {},
  (k, c) => k.shape(ring(0.2, 0.055), [0, 0, 0], c, [Math.PI / 2, 0, 0]).box([0.11, 0.24, 0.05], [0.09, -0.12, 0.22], c, [0.1, 0, 0.12], 0.02).box([0.115, 0.04, 0.055], [0.105, -0.21, 0.23], 0xffffff, [0.1, 0, 0.12], 0.01),
  (k, c) => k.pair((s) => k.cone(0.07, 0.13, [s * 0.065, -0.02, 0.23], c, [0, 0, s * Math.PI / 2], 8)).ball([0.055, 0.06, 0.05], [0, -0.02, 0.24], 0xffffff),
  (k, c) => { for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; k.ball([0.075, 0.075, 0.075], [Math.sin(a) * 0.21, -0.03 - Math.cos(a) * 0.03, Math.cos(a) * 0.21], i % 2 ? c : 0xffffff) } },
  (k) => { RAINBOW.forEach((c, i) => { k.shape(new THREE.TorusGeometry(0.2, 0.058, 7, 5, Math.PI / 3), [0, 0, 0], c, [Math.PI / 2, 0, i * Math.PI / 3]).box([0.12, 0.05, 0.05], [0.09 + i * 0.004, -0.06 - i * 0.045, 0.235], c, undefined, 0.01) }) },
]
/** Things on the back hang behind the origin. */
const BACKS: ((k: Kit, c: number) => void)[] = [
  () => {},
  (k, c) => k.box([0.3, 0.07, 0.05], [0, 0.03, 0], c, undefined, 0.02).shape(new THREE.CylinderGeometry(0.13, 0.235, 0.42, 16).scale(1, 1, 0.36), [0, -0.16, -0.055], c, [0.16, 0, 0]).pair((s) => k.ball([0.06, 0.06, 0.06], [s * 0.14, 0.05, 0.02], 0xffcb2e)),
  (k, c) => k.box([0.27, 0.3, 0.16], [0, -0.06, -0.08], c, undefined, 0.06).box([0.19, 0.13, 0.06], [0, -0.11, -0.17], 0xffffff, undefined, 0.03).box([0.1, 0.03, 0.03], [0, 0.1, -0.08], 0xffcb2e, undefined, 0.01),
  (k, c) => k.tube(0.008, 0.72, [0.12, 0.3, -0.06], 0xffffff, [0, 0, -0.08]).ball([0.32, 0.38, 0.32], [0.16, 0.8, -0.06], c).ball([0.07, 0.09, 0.04], [0.1, 0.88, 0.08], 0xffffff).cone(0.04, 0.05, [0.152, 0.6, -0.06], c),
  (k, c) => k.pair((s) => k.ball([0.36, 0.34, 0.035], [s * 0.21, 0.1, -0.06], c, [0, s * 0.35, s * 0.5]).ball([0.26, 0.24, 0.035], [s * 0.17, -0.12, -0.06], c, [0, s * 0.35, -s * 0.5])
    .ball([0.17, 0.15, 0.05], [s * 0.23, 0.12, -0.07], 0xffffff, [0, s * 0.35, s * 0.5]).ball([0.11, 0.1, 0.05], [s * 0.18, -0.13, -0.07], 0xffcb2e, [0, s * 0.35, -s * 0.5])).ball([0.05, 0.3, 0.05], [0, 0, -0.03], 0x4a4f63),
]
const CLOTHES = { hat: HATS, eyes: GLASSES, neck: NECKS, back: BACKS }
const TINT = { hat: 'hatC', eyes: 'eyesC', neck: 'neckC', back: 'backC' } as const

function dress(kit: Kit, look: Look, fit: Fit) {
  const add = (slot: keyof typeof CLOTHES, at: [number, number, number], size: number) => {
    const n = look[slot]
    if (!n || !CLOTHES[slot][n]) return
    const piece = new Kit()
    CLOTHES[slot][n](piece, pick(COLORS, look[TINT[slot]]))
    kit.join(piece.done(), at, size)
  }
  add('hat', [0, fit.top[0] - 0.02, fit.top[1]], fit.top[2] / 0.4)
  add('eyes', [0, fit.eyes[0], fit.eyes[1] + 0.045], fit.eyes[2] / 0.1)
  add('neck', [0, fit.neck[0], fit.neck[1]], fit.neck[2] / 0.19)
  add('back', [0, fit.back[0], fit.back[1]], 1)
}

/** One piece of clothing on its own, for the moment it comes out of a chest. */
export function clothing(slot: Styled, n: number) {
  const kit = new Kit(), piece = new Kit()
  CLOTHES[slot as keyof typeof CLOTHES][n](piece, slot === 'back' ? 0xff7fb5 : slot === 'eyes' ? 0xffcb2e : 0x7a6cf0)
  kit.join(piece.done(), [0, 0, 0], 1)
  const g = kit.done()
  g.computeBoundingBox()
  const box = g.boundingBox!, size = box.getSize(new THREE.Vector3()), scale = 0.95 / Math.max(size.x, size.y, size.z)
  return g.translate(-(box.min.x + box.max.x) / 2, -box.min.y, 0).scale(scale, scale, scale)
}

export function creatureIn(name: string, look: Look | undefined, sleepy = false) {
  const kit = creatureKit(name, sleepy)
  if (look) dress(kit, look, FITS[name])
  return kit.done()
}

function hair(k: Kit, n: number, c: number) {
  if (!n) return
  const cap = (reach: number, tilt = -0.55) => k.shape(new THREE.SphereGeometry(0.5, 18, 10, 0, Math.PI * 2, 0, reach).scale(0.5, 0.47, 0.49), [0, 0.645, -0.012], c, [tilt, 0, 0])
  if (n !== 6) cap(1.72)
  // The fringe: soft locks swept to one side.
  for (const [x, y, z, w, lean] of [[-0.135, 0.755, 0.135, 0.15, 0.55], [-0.03, 0.78, 0.175, 0.17, 0.35], [0.08, 0.775, 0.165, 0.16, -0.25], [0.165, 0.735, 0.11, 0.13, -0.6]]) k.ball([w, 0.15, 0.1], [x, y, z], c, [-0.35, 0, lean])
  if (n === 2) k.pair((s) => k.ball([0.12, 0.34, 0.3], [s * 0.215, 0.58, -0.04], c)).ball([0.44, 0.38, 0.18], [0, 0.58, -0.15], c)
  if (n === 3) k.pair((s) => k.ball([0.11, 0.5, 0.2], [s * 0.21, 0.5, -0.06], c)).ball([0.42, 0.62, 0.17], [0, 0.48, -0.16], c)
  if (n === 4) k.pair((s) => k.ball([0.17, 0.28, 0.17], [s * 0.31, 0.6, -0.04], c, [0, 0, s * 0.25]).ball([0.08, 0.08, 0.08], [s * 0.25, 0.73, -0.04], 0xffcb2e))
  if (n === 5) k.ball([0.21, 0.19, 0.21], [0, 0.92, -0.06], c).shape(ring(0.075, 0.025), [0, 0.85, -0.055], 0xff7fb5, [Math.PI / 2, 0, 0])
  if (n === 6) for (let i = 0; i < 30; i++) {
    const t = Math.acos(1 - (i + 0.5) / 30 * 1.55), a = i * 2.4, z = Math.sin(t) * Math.sin(a), y = Math.cos(t)
    if (z > 0.42 && y < 0.5) continue
    k.ball([0.17, 0.17, 0.17], [Math.sin(t) * Math.cos(a) * 0.23, 0.67 + y * 0.21, z * 0.22 - 0.02], c)
  }
  if (n === 7) for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.36; for (const z of [0.05, -0.1]) k.cone(0.065, 0.18, [Math.sin(a) * 0.23, 0.655 + Math.cos(a) * 0.235, z], c, [z * -2, 0, -a], 6) }
  if (n === 8) k.ball([0.17, 0.4, 0.17], [0.27, 0.73, -0.19], c, [0.2, 0, 0.75]).ball([0.1, 0.1, 0.1], [0.16, 0.85, -0.13], 0xf0504a)
}

export function personIn(look: Look, pose: Pose = 'stand') {
  const asleep = pose === 'lie' || pose === 'doze', sat = pose === 'sit' || pose === 'doze'
  const skin = pick(SKINS, look.skin, 1), top = pick(COLORS, look.outfitC, 5), low = pick(COLORS, look.legsC, 9), outfit = look.outfit ?? 0
  const body = new Kit(asleep), skirt = outfit === 1 || outfit === 5
  const leg = skirt ? skin : low

  body.box([0.31, 0.25, 0.2], [0, 0.325, 0], outfit === 2 ? 0xffffff : top, undefined, 0.07)
  if (outfit === 1) body.tube(0.235, 0.2, [0, 0.24, 0], top, undefined, 0.14).tube(0.24, 0.03, [0, 0.145, 0], low)
  if (outfit === 2) body.box([0.32, 0.12, 0.21], [0, 0.25, 0], low, undefined, 0.05).box([0.2, 0.13, 0.03], [0, 0.36, 0.095], low, undefined, 0.01).pair((s) => body.box([0.04, 0.15, 0.22], [s * 0.09, 0.4, 0], low, undefined, 0.01).ball([0.035, 0.035, 0.03], [s * 0.08, 0.4, 0.115], 0xffcb2e))
  if (outfit === 3) for (const y of [0.26, 0.33, 0.4]) body.box([0.318, 0.032, 0.208], [0, y, 0], 0xffffff, undefined, 0.01)
  if (outfit === 4) body.shape(starShape(0.075, 0.012), [0, 0.335, 0.1], top === 0xffcb2e ? 0xffffff : 0xffcb2e)
  if (outfit === 5) for (let i = 0; i < 10; i++) body.ball([0.2, 0.07, 0.16], [Math.sin(i * 0.628) * 0.17, 0.23, Math.cos(i * 0.628) * 0.15], i % 2 ? low : 0xffffff, [0, i * 0.628, 0])

  const sleeve = outfit === 2 ? 0xffffff : top
  body.pair((s) => {
    body.ball([0.11, 0.17, 0.12], [s * 0.185, 0.375, 0], sleeve, [0, 0, s * 0.35]).ball([0.08, 0.17, 0.085], [s * 0.225, 0.28, 0.015], skin, [0, 0, s * 0.25]).ball([0.095, 0.095, 0.095], [s * 0.245, 0.205, 0.025], skin)
    if (sat) body.box([0.13, 0.13, 0.27], [s * 0.085, 0.235, 0.17], leg, undefined, 0.05).box([0.14, 0.2, 0.1], [s * 0.085, 0.245, 0.32], 0x5a4336, undefined, 0.04)
    else body.box([0.13, 0.22, 0.14], [s * 0.085, 0.13, 0], leg, undefined, 0.04).box([0.145, 0.085, 0.21], [s * 0.088, 0.043, 0.025], 0x5a4336, undefined, 0.035)
    body.ball([0.07, 0.1, 0.08], [s * 0.235, 0.63, 0], skin)
  })
  body.ball([0.47, 0.42, 0.43], [0, 0.64, 0], skin).face(0.635, 0.198, 0.1, 0.088, false)
    .pair((s) => body.ball([0.075, 0.045, 0.03], [s * 0.135, 0.57, 0.166], 0xff9c9c, [0, s * 0.6, 0]))
  body.shape(new THREE.TorusGeometry(0.042, 0.011, 5, 10, Math.PI).rotateZ(Math.PI), [0, 0.575, 0.2], 0x9a4a3a)
  hair(body, look.hair ?? 1, pick(HAIRS, look.hairC, 1))
  dress(body, look, look.hair === 6 && look.hat ? { ...PERSON_FIT, top: [0.92, -0.01, 0.52] } : PERSON_FIT)

  const g = body.done()
  if (sat) g.translate(0, -0.17, 0) // bottom on the seat, legs out in front
  if (pose === 'lie') g.rotateX(-Math.PI / 2).translate(0, 0.13, 0.46) // on their back, head on the pillow
  return g
}
