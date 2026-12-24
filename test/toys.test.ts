import { describe, expect, it } from 'vitest'
import { BLOCKS, id } from '../src/blocks'
import { CREATURES } from '../src/creatures'
import { Herd } from '../src/herd'
import { THEMES } from '../src/land'
import { BEAT, RIDES, riding } from '../src/toys'
import { open, type Finds } from '../src/treasure'
import { EGG } from '../src/blocks'
import { seeded, World } from '../src/world'

const toy = { x: 12, y: 1, z: 12 }
function park(name: string, calm = false, turn = 0) {
  const w = new World(24)
  for (let x = 0; x < 24; x++) for (let z = 0; z < 24; z++) w.set(x, 0, z, 1)
  w.place(toy, id(name), turn)
  const h = new Herd(w, seeded(3), () => calm), c = h.add(0, 0, { x: 9, y: 1, z: 12 })
  c.next = 1e9
  return { w, h, c, shape: BLOCKS[id(name) - 1].shape! }
}
const live = (h: Herd, from: number, seconds: number, each: (now: number) => void = () => {}) => {
  for (let t = from; t < from + seconds * 1000; t += 40) { h.tick(t); each(t) }
}

describe('toys', () => {
  for (const name of ['Slide', 'Swing', 'Trampoline']) for (const calm of [false, true]) for (const turn of [0, 1, 2, 3]) {
    it(`${name}: a friend comes, rides and gets off (turn ${turn}${calm ? ', calm' : ''})`, () => {
      const { w, h, c, shape } = park(name, calm, turn)
      h.play(toy, shape, 1000)
      let rode = 0, was = h.where(c, 1000), jump = 0, last = 0
      live(h, 1000, 16, (now) => {
        const p = h.where(c, now)
        jump = Math.max(jump, Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z))
        was = p
        if (c.ride) { rode++; last = now; c.next = 1e9 }
        expect(w.standable(c.at.x, c.at.y, c.at.z)).toBe(true)
      })
      expect(rode * 40).toBeGreaterThan(RIDES[shape] * 0.8)
      expect(last).toBeLessThan(16000)
      expect(c.ride).toBeNull()
      if (!calm) expect(jump).toBeLessThan(0.45) // never teleports
    })
  }
  it('a slide ends in front of it', () => {
    const { h, c } = park('Slide', false, 1)
    h.play(toy, 'slide', 1000)
    let end = { x: 0, z: 0 }, rode = false
    live(h, 1000, 9, () => { if (c.ride) rode = true; else if (rode && !end.x) end = { ...c.at } })
    expect(end).toMatchObject({ x: 13, z: 12 })
  })
  it('nobody comes through walls, and the toy still moves', () => {
    const { w, h, c } = park('Swing')
    for (let x = 0; x < 24; x++) for (let z = 0; z < 24; z++) if (Math.max(Math.abs(x - 9), Math.abs(z - 12)) === 1) for (let y = 1; y < 3; y++) w.set(x, y, z, 5)
    h.play(toy, 'swing', 1000)
    expect(h.playing.size).toBe(1)
    live(h, 1000, 10, () => expect(c.ride).toBeNull())
    expect(h.playing.size).toBe(0)
  })
  it('digging up a toy, or picking up its rider, is safe', () => {
    for (const how of ['dig', 'lift'] as const) {
      const { w, h, c } = park('Swing')
      h.play(toy, 'swing', 1000)
      live(h, 1000, 4)
      expect(c.ride).not.toBeNull()
      if (how === 'dig') w.dig(toy); else { h.lift(c, 5000); h.drop(c, { x: 5, y: 1, z: 5 }, 5100) }
      live(h, 5100, 3)
      expect(c.ride).toBeNull()
      expect(h.where(c, 9000).y).toBeCloseTo(1)
      if (how === 'dig') expect(h.playing.size).toBe(0)
    }
  })
  it('putting somebody on a toy starts it, and only one rides at a time', () => {
    const { h, c } = park('Trampoline'), other = h.add(1, 0, { x: 14, y: 1, z: 12 })
    h.lift(c, 1000); h.drop(c, { x: 12, y: 2, z: 12 }, 1000)
    live(h, 1000, 1)
    expect(c.ride).not.toBeNull()
    h.play(toy, 'trampoline', 2000)
    live(h, 2000, 5, () => expect(!!c.ride && !!other.ride).toBe(false))
  })
  it('swings stay clear of a wall', () => {
    const { w } = park('Swing')
    const reach = () => Math.max(...Array.from({ length: 60 }, (_, i) => Math.abs(riding(w, toy, 'swing', 1500 + i * 40, 4000).along)))
    expect(reach()).toBeGreaterThan(0.4)
    w.set(12, 1, 13, 5)
    expect(reach()).toBeLessThan(0.2)
  })
  it('friends dance to the music box until it stops', () => {
    const { w, h, c } = park('Music box')
    let quiet = 0
    h.onQuiet = () => quiet++
    h.play(toy, 'musicbox', 1000, 8000)
    let hops = 0, before = 0
    live(h, 1000, 7, () => { if (c.start !== before) { hops++; before = c.start } expect(c.at.x).toBe(9) })
    expect(hops).toBeGreaterThan(5000 / BEAT)
    live(h, 8000, 3)
    expect(quiet).toBe(1)
    h.play(toy, 'musicbox', 12000, 8000)
    w.dig(toy)
    live(h, 12000, 1)
    expect(quiet).toBe(2)
  })
})

describe('creatures that belong somewhere', () => {
  it('hatch at home, and elsewhere only when nobody else is left', () => {
    for (const theme of THEMES) for (let seed = 1; seed < 20; seed++) {
      const finds: Finds = { creatures: [], items: [], dry: 0 }, random = seeded(seed)
      const local = CREATURES.filter((c) => !c.home || c.home === theme).length
      for (let i = 0; i < CREATURES.length; i++) {
        const prize = open(EGG, finds, random, theme) as { creature: number; fresh: boolean }
        expect(prize.fresh).toBe(true)
        if (i < local) expect([undefined, theme]).toContain(CREATURES[prize.creature].home)
      }
    }
  })
  it('one of them turns up soon', () => {
    let soon = 0
    for (let seed = 1; seed <= 200; seed++) {
      const finds: Finds = { creatures: [], items: [], dry: 0 }, random = seeded(seed)
      for (let i = 0; i < 3; i++) open(EGG, finds, random, 'snow')
      if (finds.creatures.some((n) => CREATURES[n].home)) soon++
    }
    expect(soon).toBeGreaterThan(130)
  })
})
