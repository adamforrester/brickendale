import { BLOCKS, isCube } from './blocks'
import type { Cell, World } from './world'

/** Toys that move when tapped, and take a rider. No graphics code: stage.ts draws what this works out. */
export const RIDES: Record<string, number> = { slide: 1500, swing: 7000, trampoline: 5600 } // milliseconds
export const MUSIC = 'musicbox'
export const BEAT = 560 // of the music box

export const toyAt = (w: World, c: Cell) => {
  const block = w.get(c.x, c.y, c.z)
  return block && BLOCKS[block - 1].toy ? BLOCKS[block - 1].shape! : null
}

const PIVOT = 1.4, ROPE = 1.06, BOUNCE = 800
/** How far a swing has swung, in radians. It starts and stops gently, and stays small if something is in the way. */
export function swingAngle(w: World, toy: Cell, t: number, left: number) {
  const across = (w.metaAt(toy) & 1) === 1
  const blocked = [-1, 1].some((s) => isCube(w.get(toy.x + (across ? s : 0), toy.y, toy.z + (across ? 0 : s))))
  return (blocked ? 0.14 : 0.5) * gentle(t, 900, left, 1800) * Math.sin((t / 1700) * Math.PI * 2)
}
const gentle = (t: number, rise: number, left: number, fall: number) => Math.max(0, Math.min(1, t / rise, left / fall))
/** Height above the mat. */
export function bounce(w: World, toy: Cell, t: number, left: number) {
  const high = w.get(toy.x, toy.y + 2, toy.z) ? 0.3 : 1.15
  return high * (0.35 + 0.65 * gentle(t, 1600, left - 200, 1600)) * Math.abs(Math.sin((t / BOUNCE) * Math.PI)) * (left > 0 ? 1 : 0)
}

/** Where a rider is, from the middle of the toy's floor: up, forwards, leaning and turned. */
export function riding(w: World, toy: Cell, shape: string, t: number, left: number) {
  if (shape === 'swing') {
    const a = swingAngle(w, toy, t, left)
    return { up: PIVOT - ROPE * Math.cos(a), along: ROPE * Math.sin(a), lean: -a, spin: 0 }
  }
  if (shape === 'trampoline') return { up: 0.33 + bounce(w, toy, t, left), along: 0, lean: 0, spin: Math.floor(t / BOUNCE) % 3 === 1 ? ((t % BOUNCE) / BOUNCE) * Math.PI * 2 : 0 }
  const k = Math.min(1, Math.max(0, (t - 550) / 850)) ** 1.6
  return { up: 0.86 - 0.72 * k, along: -0.2 + 0.72 * k, lean: k > 0 && k < 1 ? -0.25 : 0, spin: 0 }
}
