import { BLOCKS } from './blocks'
import type { Room } from './rooms'
import { BEAT, MUSIC, RIDES, riding, toyAt } from './toys'
import { OPEN, type Cell, type Random, type World } from './world'

interface Vec { x: number; y: number; z: number }
export interface Critter {
  kind: number
  at: Cell
  from: Vec // where the current hop began
  start: number // when it began
  length: number // how long it takes, 0 when resting
  height: number
  next: number // when to do something else
  facing: number
  path: Cell[] // on the way to a bed or chair
  asleep: boolean
  held: Vec | null // in a child's fingers
  ride: { toy: Cell; shape: string; start: number } | null // `start` is when they got on
  tired: number // had a go: won't choose a toy again before this, unless a child asks
}

const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
/** How high the top of each piece is, so nobody floats above the bed they sleep in. */
const TOPS: Record<string, number> = { bed: 0.47, chair: 0.48, table: 0.67, fence: 0.86, roof: 0.55, toadstool: 0.84, bones: 0.74, window: 1, door: 1, sofa: 0.44, drawers: 0.82, cooker: 0.9, bath: 0.3, toilet: 0.48, trampoline: 0.33, slide: 0.86, swing: 0.34, musicbox: 0.48 }
/** Everything people and creatures sit on. */
const SEATS = ['chair', 'sofa', 'toilet', 'bath']
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z

/** The creatures living in the world. They decide for themselves; a child can only befriend them. */
export class Herd {
  all: Critter[] = []
  night = false
  /** Where the child is: new arrivals appear around here, and nobody strays too far from it. */
  focus = { x: 12, z: 12 }
  /** The room the child is in, if any: newcomers arrive there, and only those inside can be seen or picked up. */
  room: Room | null = null
  here(c: Critter) { return this.room ? this.room.has(c.at) : c.at.y <= this.world.cut + 1 }
  /** Called when a creature opens a door on its way to bed, or closes it behind itself. */
  onDoor: (at: Cell, open: boolean) => void = () => {}
  /** Toys on the move, by cell, whether or not anybody is on them. */
  playing = new Map<number, { toy: Cell; shape: string; start: number; until: number }>()
  /** Called when a music box stops, or is taken away. */
  onQuiet: () => void = () => {}
  constructor(private world: World, private random: Random, private calm: () => boolean) {}

  /** Highest place to stand in a column, or -1. */
  top(x: number, z: number) {
    const { room } = this, from = room?.covers(x, z) ? room.y + room.tall - 1 : this.world.h
    for (let y = from; y > 0; y--) if (this.world.standable(x, y, z)) return y
    return -1
  }
  somewhere(): Cell {
    const { world: w, focus, room } = this
    if (room) {
      const spots = room.columns().filter((s) => w.standable(s.x, s.y, s.z) && !this.all.some((o) => same(o.at, s)))
      const open = spots.filter((s) => !w.get(s.x, s.y, s.z))
      if (spots.length) return (open.length ? open : spots)[Math.floor(this.random() * (open.length || spots.length))]
    }
    let c = { x: Math.floor(focus.x), y: 1, z: Math.floor(focus.z) }
    const near = (v: number, size: number) => Math.min(size - 3, Math.max(2, Math.floor(v + (this.random() - 0.5) * 14)))
    for (let i = 0; i < 60; i++) {
      const x = near(focus.x, w.w), z = near(focus.z, w.d), y = this.top(x, z)
      if (this.all.some((o) => o.at.x === x && o.at.z === z)) continue
      if (y > 0) { c = { x, y, z }; if (!this.world.metaAt({ x, y: y - 1, z })) break } // open land rather than a roof
    }
    return c
  }

  private spot(c: Cell): Vec {
    const under = this.world.get(c.x, c.y - 1, c.z), shape = under ? BLOCKS[under - 1].shape : undefined
    return { x: c.x + 0.5, y: c.y - (shape ? 1 - (TOPS[shape] ?? 1) : 0), z: c.z + 0.5 }
  }
  private on(c: Cell, shape: string) {
    const under = this.world.get(c.x, c.y - 1, c.z)
    const is = under ? BLOCKS[under - 1].shape : undefined
    return !!is && (shape === 'chair' ? SEATS.includes(is) : shape === 'ride' ? is in RIDES : is === shape)
  }

  add(kind: number, now: number, at = this.somewhere()) {
    this.remove(kind)
    const c: Critter = { kind, at, from: this.spot(at), start: now, length: 0, height: 0, next: now + 1200, facing: Math.PI / 4, path: [], asleep: false, held: null, ride: null, tired: 0 }
    this.all.push(c)
    this.cheer(c, now)
    return c
  }
  /** Picked up, like a doll. */
  lift(c: Critter, now: number) { c.held = this.where(c, now); c.ride = null; c.path = []; c.asleep = false; c.length = 0 }
  carry(c: Critter, over: Cell) { const s = this.spot(over); c.held = { x: s.x, y: s.y + 0.4, z: s.z } }
  /** Put down. On a chair they sit for a while, and on a bed they have a nap. */
  drop(c: Critter, at: Cell, now: number) {
    this.go(c, at, now, 0.1, 200)
    c.held = null
    c.next = now + 1500
    const seat = this.seat(c)
    if (seat) { this.settle(c); c.next = now + 14000; c.asleep = seat === 'bed' }
  }
  /** Where somebody put down in this cell would end up: resting on whatever is below, not on top of anyone. */
  landing(c: Critter, over: Cell): Cell | null {
    const { world: w } = this
    let y = over.y
    while (y > 1 && w.free(over.x, y, over.z) && w.free(over.x, y - 1, over.z)) y--
    const first = w.standable(over.x, y, over.z) ? y : this.top(over.x, over.z)
    const taken = (p: Cell) => this.all.some((o) => o !== c && !o.held && same(o.at, p))
    if (first > 0 && !taken({ ...over, y: first })) return { ...over, y: first }
    for (const [dx, dz] of WAYS) {
      const x = over.x + dx, z = over.z + dz, p = { x, y: w.inside(x, 0, z) ? this.top(x, z) : -1, z }
      if (p.y > 0 && !taken(p) && (!this.room || this.room.covers(x, z))) return p
    }
    return null
  }
  /** What they are on, if it is a chair or a bed. */
  seat(c: Critter) { return this.on(c.at, 'chair') ? 'chair' : this.on(c.at, 'bed') ? 'bed' : null }

  remove(kind: number) { this.all = this.all.filter((c) => c.kind !== kind) }

  setNight(night: boolean, now: number) {
    this.night = night
    for (const c of this.all) {
      c.path = []
      if (!night && c.asleep) { c.asleep = false; c.next = now + 600 + this.random() * 1500; this.cheer(c, now + this.random() * 500) }
      else c.next = Math.min(c.next, now + 300 + this.random() * 1200)
    }
  }

  private go(c: Critter, to: Cell, now: number, height: number, length: number) {
    c.from = this.where(c, now)
    if (to.x !== c.at.x || to.z !== c.at.z) c.facing = Math.atan2(to.x + 0.5 - c.from.x, to.z + 0.5 - c.from.z)
    if (this.shut(to)) this.onDoor(to, true)
    const left = c.at
    Object.assign(c, { at: to, start: now, height, length })
    c.next = now + length + (c.path.length ? 60 : this.random() < 0.55 ? 90 : 900 + this.random() * 3200)
    if (this.opened.some((d) => same(d, left)) && !same(left, to)) {
      this.opened = this.opened.filter((d) => !same(d, left))
      this.onDoor(left, false)
    }
  }
  cheer(c: Critter, now: number) { if (!this.calm() && !c.asleep && !c.ride) this.go(c, c.at, now, 0.7, 420) }

  // --- toys ---

  /** Somebody tapped a toy: it moves at once, and the nearest friend who can get there comes to play. */
  play(toy: Cell, shape: string, now: number, length = RIDES[shape]) {
    const key = this.world.index(toy.x, toy.y, toy.z), going = this.playing.get(key), above = { ...toy, y: toy.y + 1 }
    if (shape === MUSIC) {
      this.playing.set(key, { toy, shape, start: now, until: now + length })
      for (const c of this.all) if (!c.path.length) c.next = Math.min(c.next, now + BEAT)
      return
    }
    const on = this.all.find((c) => !c.held && same(c.at, above))
    if (on?.ride) { if (shape !== 'slide' && going) going.until = now + length; return } // keep going
    if (on && !on.length && !on.asleep) return this.board(on, now)
    if (shape !== 'slide') this.playing.set(key, { toy, shape, start: going?.start ?? now, until: now + length / 2 })
    if (on) return
    let best: { c: Critter; path: Cell[] } | null = null
    for (const c of this.all) {
      if (c.held || c.asleep || c.ride || !this.here(c)) continue
      const path = this.route(c, (p) => same(p, above), 14, false)
      if (path?.length && path.length < (best?.path.length ?? 99)) best = { c, path }
    }
    if (best) { best.c.path = best.path; best.c.next = now }
  }
  /** Stops a music box, if it is playing. */
  quiet(toy: Cell) {
    const key = this.world.index(toy.x, toy.y, toy.z), was = this.playing.get(key)
    if (was?.shape !== MUSIC) return false
    this.playing.delete(key)
    this.onQuiet()
    return true
  }
  stopAll() { if ([...this.playing.values()].some((p) => p.shape === MUSIC)) this.onQuiet(); this.playing.clear() }

  /** Gets on whatever toy is underneath, if there is one. */
  private board(c: Critter, now: number) {
    const toy = { ...c.at, y: c.at.y - 1 }, shape = toyAt(this.world, toy)
    if (!shape || !RIDES[shape]) return
    const key = this.world.index(toy.x, toy.y, toy.z), going = this.playing.get(key)
    c.facing = (this.world.metaAt(toy) & 3) * Math.PI / 2
    c.ride = { toy, shape, start: now }
    c.length = 0
    this.playing.set(key, { toy, shape, start: (shape === 'swing' && going?.start) || now, until: now + RIDES[shape] })
  }
  /** What a rider's toy is doing now: how long it has been going, and how long is left. */
  private moment(c: Critter, now: number) {
    const { toy } = c.ride!, p = this.playing.get(this.world.index(toy.x, toy.y, toy.z))
    return p ? { t: this.calm() ? 0 : now - p.start, left: p.until - now } : { t: 0, left: 0 }
  }
  /** How a rider leans and turns. */
  sway(c: Critter, now: number) {
    if (!c.ride) return { lean: 0, spin: 0 }
    const { t, left } = this.moment(c, now)
    return riding(this.world, c.ride.toy, c.ride.shape, t, left)
  }
  private keepRiding(c: Critter, now: number) {
    const { toy, shape } = c.ride!, w = this.world
    if (toyAt(w, toy) !== shape || !w.standable(c.at.x, c.at.y, c.at.z)) { // taken away, or built over
      c.from = this.where(c, now)
      c.ride = null
      c.next = now
      return
    }
    if (this.moment(c, now).left > 0) return
    c.next = now + 250
    c.tired = now + 15000 + this.random() * 15000
    if (shape === 'slide') { // off the bottom, if there is room
      const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][w.metaAt(toy) & 3], x = toy.x + dx, z = toy.z + dz
      const y = [toy.y, toy.y - 1].find((h) => w.standable(x, h, z) && w.free(x, toy.y, z))
      const end = y && { x, y, z }
      if (end && !this.all.some((o) => o !== c && same(o.at, end))) this.go(c, end, now, 0.05, 220)
    }
    c.ride = null
  }

  /** Everybody with nothing better to do looks at the camera. */
  smile(way: number) { for (const c of this.all) if (!c.length && !c.asleep && !c.held && !c.ride && !this.seat(c)) c.facing = way }

  /** Doors a creature opened itself, to close again afterwards. */
  private opened: Cell[] = []
  private isDoor(c: Cell) { const b = this.world.get(c.x, c.y, c.z); return !!b && BLOCKS[b - 1].shape === 'door' }
  private shut(c: Cell) {
    if (!this.isDoor(c) || this.world.metaAt(c) & OPEN) return false
    this.opened.push(c)
    return true
  }

  /** Building beside a creature makes it hop for joy. */
  near(at: Cell, now: number) {
    for (const c of this.all) if (Math.abs(c.at.x - at.x) + Math.abs(c.at.z - at.z) <= 3 && !c.length) this.cheer(c, now + 120)
  }

  where(c: Critter, now: number): Vec {
    if (c.held) return c.held
    const to = this.spot(c.at)
    if (c.ride) {
      const { toy, shape, start } = c.ride, { t, left } = this.moment(c, now), r = riding(this.world, toy, shape, t, left)
      const way = (this.world.metaAt(toy) & 3) * Math.PI / 2, k = Math.min(1, (now - start) / 220) // eases on
      return { x: to.x + Math.sin(way) * r.along * k, y: to.y + (toy.y + r.up - to.y) * k, z: to.z + Math.cos(way) * r.along * k }
    }
    if (!c.length) return to
    const k = Math.min(1, Math.max(0, (now - c.start) / c.length))
    const arc = this.calm() ? 0 : c.height * 4 * k * (1 - k)
    return { x: c.from.x + (to.x - c.from.x) * k, y: c.from.y + (to.y - c.from.y) * k + arc, z: c.from.z + (to.z - c.from.z) * k }
  }

  /** Moves everyone along. Returns true while anything is mid-hop. */
  tick(now: number) {
    let busy = false
    for (const c of this.all) {
      if (c.held) continue
      if (c.length && now - c.start >= c.length) {
        c.length = 0
        if (!c.path.length && !c.asleep) this.board(c, now) // hopped onto a toy
      }
      if (c.ride) this.keepRiding(c, now)
      else if (!c.length) this.think(c, now)
      busy ||= c.length > 0 || !!c.ride
    }
    for (const [key, p] of this.playing) {
      if (now < p.until && toyAt(this.world, p.toy) === p.shape) busy ||= !this.calm()
      else { this.playing.delete(key); if (p.shape === MUSIC) this.onQuiet() }
    }
    return busy
  }
  /** Is anyone about to move? */
  stirring(now: number) {
    return this.playing.size > 0 || this.all.some((c) => !c.held && (c.length || c.ride || (now >= c.next && !(c.asleep && this.night)) || !this.world.standable(c.at.x, c.at.y, c.at.z)))
  }

  /** Places one hop away. Closed doors only open for a creature going to bed: by day they keep a pet in. */
  private steps(from: Cell, doors: boolean): Cell[] {
    const { world: w } = this, out: Cell[] = []
    const free = (x: number, y: number, z: number) => w.free(x, y, z) || (doors && this.isDoor({ x, y, z }))
    for (const [dx, dz] of WAYS) for (const dy of [0, 1, -1]) {
      const x = from.x + dx, y = from.y + dy, z = from.z + dz
      if (x < 0 || z < 0 || x >= w.w || z >= w.d || y < 1) continue
      if (!free(x, y, z) || free(x, y - 1, z) || !(w.standable(x, y, z) || this.isDoor({ x, y, z }))) continue
      if (dy > 0 && !free(from.x, y, from.z)) continue
      if (dy < 0 && !free(x, from.y, z)) continue
      out.push({ x, y, z })
      break
    }
    return out
  }

  /** The shortest way to the nearest free bed, chair or toy, or to a chosen place. Null if there is none. */
  route(c: Critter, goal: string | ((p: Cell) => boolean), reach: number, doors: boolean): Cell[] | null {
    const key = (p: Cell) => this.world.w * (this.world.d * p.y + p.z) + p.x
    const came = new Map<number, Cell | null>([[key(c.at), null]])
    let edge = [c.at]
    for (let far = 0; far <= reach && edge.length; far++) {
      const next: Cell[] = []
      for (const p of edge) {
        if ((typeof goal === 'string' ? this.on(p, goal) : goal(p)) && !this.all.some((o) => o !== c && same(o.path[o.path.length - 1] ?? o.at, p))) {
          const path: Cell[] = []
          for (let q: Cell | null = p; q && !same(q, c.at); q = came.get(key(q)) ?? null) path.unshift(q)
          return path
        }
        for (const s of this.steps(p, doors)) if (!came.has(key(s))) { came.set(key(s), p); next.push(s) }
      }
      edge = next
    }
    return null
  }

  private hop(c: Critter, to: Cell, now: number) {
    const rise = Math.abs(to.y - c.at.y)
    this.go(c, to, now, 0.28 + rise * 0.3, 380 + rise * 90)
  }
  private settle(c: Critter) {
    const { x, y, z } = c.at
    c.facing = (this.world.metaAt({ x, y: y - 1, z }) & 3) * Math.PI / 2
  }

  private think(c: Critter, now: number) {
    const { world: w } = this
    if (!w.standable(c.at.x, c.at.y, c.at.z)) { // built on, or dug out from under
      c.path = []
      c.asleep = false
      const { x, z } = c.at
      let y = c.at.y
      if (w.free(x, y, z)) while (y > 1 && w.free(x, y - 1, z)) y--
      else while (!w.free(x, y, z)) y++
      if (w.standable(x, y, z)) return this.go(c, { x, y, z }, now, 0.2, 300)
      return this.go(c, this.somewhere(), now, 2, 700) // over something nobody should stand on
    }
    if (now < c.next || (c.asleep && this.night)) return
    if (c.asleep) { c.asleep = false; return this.cheer(c, now) } // up from a daytime nap
    if (c.path.length) {
      const to = c.path.shift()!
      if (this.steps(c.at, this.night).some((s) => same(s, to))) this.hop(c, to, now)
      else { c.path = []; c.next = now + 200 } // the way changed: think again
      return
    }
    if (this.night) {
      const bed = this.on(c.at, 'bed') ? [] : this.route(c, 'bed', 60, true)
      if (bed?.length) { c.path = bed; return }
      if (bed) this.settle(c)
      if (this.isDoor(c.at)) return this.wander(c, now) // don't doze off in a doorway
      c.asleep = true
      return
    }
    const tune = [...this.playing.values()].find((p) => p.shape === MUSIC && Math.abs(p.toy.x - c.at.x) + Math.abs(p.toy.z - c.at.z) <= 8 && Math.abs(p.toy.y - c.at.y) <= 2)
    if (tune && !this.calm()) { // dance on the beat
      const beat = Math.ceil((now - tune.start + 1) / BEAT)
      this.go(c, c.at, now, 0.22, BEAT * 0.7)
      c.facing += beat % 4 < 2 ? 0.7 : -0.7
      c.next = tune.start + beat * BEAT
      return
    }
    if (now > c.tired && this.random() < 0.1) {
      const toy = this.route(c, 'ride', 14, false)
      if (toy?.length) { c.path = toy; return }
    }
    if (this.on(c.at, 'chair') && this.random() < 0.7) { this.settle(c); c.next = now + 5000 + this.random() * 5000; return }
    if (this.random() < 0.1) {
      const chair = this.route(c, 'chair', 12, false)
      if (chair?.length) { c.path = chair; return }
    }
    this.wander(c, now)
  }

  private wander(c: Critter, now: number) {
    const { world: w } = this
    const pool = this.steps(c.at, false).filter((s) => !this.all.some((o) => o !== c && same(o.at, s)) && !(now < c.tired && this.on(s, 'ride')))
    // Never trapped: with open sky above, a big leap gets it out of any hole.
    if (!pool.length && this.top(c.at.x, c.at.z) === c.at.y) for (const [dx, dz] of WAYS) {
      const x = c.at.x + dx, z = c.at.z + dz
      if (x >= 0 && z >= 0 && x < w.w && z < w.d && this.top(x, z) > 0) pool.push({ x, y: this.top(x, z), z })
    }
    if (!pool.length) { c.next = now + 2500; return }
    const far = (p: Cell) => Math.hypot(p.x - this.focus.x, p.z - this.focus.z)
    if (far(c.at) > 11 && this.random() < 0.6) pool.sort((a, b) => far(a) - far(b)).splice(1) // drift back towards the child
    this.hop(c, pool[Math.floor(this.random() * pool.length)], now)
  }

  /** The creature a ray points at, if it is nearer than `limit`. */
  pick(o: Vec, d: Vec, limit: number, now: number) {
    let best: Critter | null = null
    for (const c of this.all) {
      const p = this.where(c, now)
      if (!this.here(c)) continue
      const v = [p.x - o.x, p.y + 0.38 - o.y, p.z - o.z]
      const t = v[0] * d.x + v[1] * d.y + v[2] * d.z
      const off = Math.hypot(v[0] - d.x * t, v[1] - d.y * t, v[2] - d.z * t)
      if (off < 0.5 && t - 0.5 < limit) { best = c; limit = t - 0.5 }
    }
    return best
  }
}
