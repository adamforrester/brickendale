import { expect, test } from 'vitest'
import { id } from '../src/blocks'
import { fit, raise, surprise, turned } from '../src/buildings'
import { Herd } from '../src/herd'
import { History } from '../src/history'
import { changedBit, fits, LITTLE, packBits, place, spotFor, unpackBits } from '../src/little'
import { roomBehind, storey } from '../src/rooms'
import { openWorld, pack } from '../src/save'
import { seeded, World } from '../src/world'

const [WOOD, DOOR, TABLE, STONE] = ['Wood planks', 'Door', 'Table', 'Stone'].map(id)
const kind = (name: string) => LITTLE.findIndex((l) => l.name === name)
/** Flat ground with a house on it: walls from 5 to 10, a door in the +z wall, a flat roof. */
function house(storeys = 1, roof = true) {
  const w = new World(24)
  for (let x = 0; x < 24; x++) for (let z = 0; z < 24; z++) for (let y = 0; y < 4; y++) w.set(x, y, z, STONE)
  for (let s = 0; s < storeys; s++) for (let x = 5; x <= 10; x++) for (let z = 5; z <= 10; z++) {
    if (x === 5 || x === 10 || z === 5 || z === 10) for (let y = 0; y < 2; y++) w.place({ x, y: 4 + s * 3 + y, z }, WOOD)
    if (roof || s < storeys - 1) w.place({ x, y: 6 + s * 3, z }, WOOD)
  }
  const door = { x: 7, y: 4, z: 10 }
  w.set(7, 4, 10, 0)
  w.place(door, DOOR, 0)
  return { w, door }
}
const down = { x: 0.001, y: -1, z: 0.001 }

test('a door leads into the room behind it, whichever way it faces', () => {
  const { w, door } = house()
  const room = roomBehind(w, door)!
  expect(room.floor.size).toBe(16)
  expect(room.tall).toBe(2)
  expect(room.middle).toEqual({ x: 8, y: 4, z: 8 })
  w.setMeta(door, 2)
  expect(roomBehind(w, door)!.floor.size).toBe(16)
})
test('a house still being built can be entered: no roof, or a block missing', () => {
  const { w, door } = house(1, false)
  expect(roomBehind(w, door)!.floor.size).toBe(16)
  w.set(5, 4, 7, 0)
  expect(roomBehind(w, door)!.floor.size).toBe(16)
})
test('a door on its own leads nowhere', () => {
  const { w } = house()
  const alone = { x: 18, y: 4, z: 18 }
  w.place(alone, DOOR)
  expect(roomBehind(w, alone)).toBeNull()
})
test('inside, the far walls show and the near walls, ceiling and outdoors do not', () => {
  const { w, door } = house(), room = roomBehind(w, door)!
  for (let q = 0; q < 4; q++) {
    w.view = room.view(q)
    const walls = [[5, 7], [7, 5], [10, 7], [8, 10]].filter(([x, z]) => w.visible(x, 4, z)).length
    expect(walls).toBe(2)
    expect(w.visible(7, 6, 7)).toBe(0)
    expect(w.visible(7, 3, 7)).toBe(STONE)
    expect(w.visible(15, 3, 15)).toBe(0)
  }
  w.view = room.view(0) // camera at +x +z
  expect(w.visible(5, 4, 7) && w.visible(7, 4, 5)).toBeTruthy()
  expect(w.raycast({ x: 7.5, y: 15, z: 7.5 }, down)).toMatchObject({ y: 3, ny: 1 })
  expect(w.surface(7, 7)).toBe(3)
})
test('counters and cupboards are part of the room', () => {
  const { w, door } = house()
  w.place({ x: 6, y: 4, z: 6 }, STONE) // in the corner, against two walls
  w.place({ x: 8, y: 4, z: 8 }, STONE) // in the middle
  const room = roomBehind(w, door)!
  expect(room.floor.size).toBe(16)
  for (let q = 0; q < 4; q++) { w.view = room.view(q); expect(w.visible(6, 4, 6) && w.visible(8, 4, 8)).toBe(STONE) }
})
test('a cupboard high on a wall does not pass for the ceiling', () => {
  const { w, door } = house(1, false)
  for (let x = 5; x <= 10; x++) for (let z = 5; z <= 10; z++) {
    if (x === 5 || x === 10 || z === 5 || z === 10) w.place({ x, y: 6, z }, WOOD)
    w.place({ x, y: 7, z }, WOOD)
  }
  w.place({ x: 6, y: 5, z: 6 }, STONE)
  w.view = roomBehind(w, door)!.view(0)
  expect(w.visible(6, 5, 6)).toBe(STONE)
  expect(w.visible(6, 7, 6)).toBe(0)
})
test('stairs up and down between storeys', () => {
  const { w, door } = house(2), room = roomBehind(w, door)!
  const up = storey(w, room, 1)!
  expect(up.y).toBe(7)
  expect(storey(w, up, 1)).toBeNull()
  expect(storey(w, up, -1)!.y).toBe(4)
  expect(storey(w, room, -1)).toBeNull()
})
test('every surprise building with a door can be entered', () => {
  const random = seeded(5)
  let doors = 0
  for (let i = 0; i < 200; i++) {
    const w = new World(24)
    w.cells.fill(STONE, 0, 24 * 24 * 4)
    const parts = fit(w, turned(surprise((['meadow', 'snow', 'volcano', 'ocean'] as const)[i % 4], random), i >> 2), { x: 12, y: 4, z: 12 })!
    raise(w, parts)
    const door = parts.find((p) => p.block === DOOR)
    if (!door) continue
    doors++
    const room = roomBehind(w, door)
    expect(room, `building ${i}`).not.toBeNull()
    expect(room!.floor.size).toBeLessThan(16)
  }
  expect(doors).toBeGreaterThan(100)
})

test('little things go on the floor, on a table, on a wall and under furniture', () => {
  const { w, door } = house()
  w.view = roomBehind(w, door)!.view(0)
  w.place({ x: 8, y: 4, z: 8 }, TABLE)
  const point = (k: string, o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }) => spotFor(w, kind(k), w.raycast(o, d)!, o, d)!
  const onFloor = point('Cake', { x: 7.7, y: 15, z: 6.2 }, down)
  expect(onFloor).toMatchObject({ x: 7, y: 4, z: 6, a: 1, b: 0 })
  const onTable = point('Cake', { x: 8.2, y: 15, z: 8.8 }, down)
  expect(onTable).toMatchObject({ x: 8, y: 4, z: 8, a: 0, b: 1 })
  expect(place(w, onTable).y).toBeCloseTo(4.665)
  const picture = point('Picture', { x: 9.5, y: 5.7, z: 7.2 }, { x: -1, y: 0, z: 0 })
  expect(picture).toMatchObject({ x: 6, y: 5, z: 7, a: 0, b: 1, t: 1 })
  expect(place(w, picture).x).toBeCloseTo(6)
  expect(point('Picture', { x: 7.7, y: 15, z: 6.2 }, down)).toBeNull()
  expect(point('Rug', { x: 8.2, y: 15, z: 8.8 }, down)).toMatchObject({ x: 8, y: 4, z: 8 })
  for (const b of [onFloor, onTable, picture]) expect(fits(w, b)).toBe(true)
  w.bits = [onTable]
  expect(fits(w, { ...onTable, k: kind('Teddy') })).toBe(false)
  expect(fits(w, { ...onTable, a: 1 })).toBe(true)
})
test('taking away a table takes what was on it, and undo brings both back', () => {
  const { w } = house(), log = new History(w), at = { x: 8, y: 4, z: 8 }
  log.record([at], () => w.place(at, TABLE))
  const cake = { k: kind('Cake'), ...at, a: 0, b: 0, t: 0, v: 0 }
  log.record([], () => { w.bits = [...w.bits, cake] })
  log.record([at], () => w.dig(at))
  // With the table gone the cake would be on the floor, which is fine; without a floor it is not.
  expect(w.bits).toEqual([cake])
  log.record([{ x: 8, y: 3, z: 8 }], () => w.dig({ x: 8, y: 3, z: 8 }))
  expect(w.bits).toEqual([])
  expect(log.undo()).not.toBeNull()
  expect(w.bits).toEqual([cake])
  log.undo(); log.undo()
  expect(w.bits).toEqual([])
  expect(w.get(8, 4, 8)).toBe(TABLE)
  log.undo()
  expect(log.undo()).toBeNull()
})
test('undoing something older leaves newer little things alone', () => {
  const { w } = house(), out = new History(w), inn = new History(w), wall = { x: 5, y: 4, z: 7 }
  out.record([{ x: 1, y: 4, z: 1 }], () => w.place({ x: 1, y: 4, z: 1 }, STONE))
  inn.record([], () => { w.bits = [...w.bits, { k: kind('Picture'), x: 6, y: 4, z: 7, a: 0, b: 0, t: 1, v: 0 }] })
  out.undo()
  expect(w.bits.length).toBe(1)
  out.record([wall], () => w.dig(wall))
  expect(w.bits.length).toBe(0) // no wall, no picture
  out.undo()
  expect(w.bits.length).toBe(1)
})
test('tapping goes through every look or turn and comes back round', () => {
  LITTLE.forEach((def, k) => {
    const first = { k, x: 1, y: 1, z: 1, a: 0, b: 0, t: 0, v: 0 }
    let b = first
    for (let i = 0; i < (def.looks ?? 4); i++) b = changedBit(b)
    expect(b).toEqual(first)
  })
})
test('little things are saved, and older or damaged saves still open', () => {
  const { w } = house()
  const b = { k: kind('Ball'), x: 7, y: 4, z: 7, a: 1, b: 0, t: 2, v: 3 }
  const save = { v: 2 as const, theme: 'meadow' as const, cells: pack(w.cells), meta: pack(w.meta), out: [], picture: '' }
  expect(openWorld({ ...save, bits: packBits([b]) }, 24)!.bits).toEqual([b])
  expect(openWorld(save, 24)!.bits).toEqual([])
  expect(unpackBits([[99, 1, 1, 1, 0, 0, 0, 0], 'x', [1, 2], [0, 7, 4, 7, 0, 0, 9, 0]])).toEqual([])
})
test('friends who arrive while the child is inside arrive in the room', () => {
  const { w, door } = house(), herd = new Herd(w, seeded(3), () => false), room = roomBehind(w, door)!
  herd.room = room
  for (let k = 0; k < 6; k++) { const c = herd.add(k, 0); expect(room.has(c.at)).toBe(true); expect(herd.here(c)).toBe(true) }
  const c = herd.all[0]
  expect(room.has(herd.landing(c, { x: 7, y: 5, z: 7 })!)).toBe(true)
})
