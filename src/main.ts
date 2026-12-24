import './style.css'
import { blobOf, fullPhoto, keepPhoto, photosOf, saver, type Photo } from './album'
import { BLOCKS, id, isCube, isTreasure, SURPRISE } from './blocks'
import { raise, surpriseAt } from './buildings'
import { CREATURES } from './creatures'
import { Herd, type Critter } from './herd'
import { History } from './history'
import { listen } from './input'
import { anywhere, changedBit, fits, LITTLE, LITTLE_FROM, MOST, place, spotFor, wallOf } from './little'
import { FACE, grown, landscape, meadow, miniature, THEMES, type Theme } from './land'
import { Maker } from './maker'
import { Reveal } from './reveal'
import { roomBehind, storey, type Room } from './rooms'
import { keepSmall, openWorld, readChild, readWorld, SHELF, writeChild, writeWorld, type Child } from './save'
import { play, sound, wake } from './sound'
import { Stage } from './stage'
import { BEAT, MUSIC, toyAt } from './toys'
import { dug, hint, isNatural, open, stock, warmth, type Finds, type Prize } from './treasure'
import { anyone, CROWD, PERSON, RARE, RARE_FROM, STYLES } from './wear'
import { besides, OPEN, World, type Bit, type Cell, type Hit } from './world'

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!
const $$ = <T extends HTMLElement>(sel: string) => [...document.querySelectorAll<T>(sel)]
const DIG = 0
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The land is 48 blocks each way. Tests may ask for a small one. */
const world = new World(import.meta.env.DEV && location.search === '?small' ? 24 : 48)
const herd = new Herd(world, Math.random, calm)
const canvas = $<HTMLCanvasElement>('#world')
const stage = new Stage(canvas, world, herd)
const icons = stage.icons()
const scenes = Object.fromEntries(THEMES.map((kind) => [kind, stage.diorama(miniature(kind))])) as Record<Theme, string>

let child = 0 // whose shelf is open: star, heart or moon
let shelf: Child = readChild(0)
let slot = -1 // which world on that shelf, or -1
let theme: Theme = 'meadow'
let touched = false // a world only joins the shelf once something is changed in it
let finds: Finds = shelf.finds
let log = new History(world)
/** Indoors, the outdoor undo steps wait here. */
let outdoors: { log: History; tool: number; picture: string; door: Cell } | null = null
let room: Room | null = null
let tool = 1 // a block id, DIG, or LITTLE_FROM + a little thing
let spin = 0 // extra quarter turns, remembered from the last piece turned
let latest: Cell | null = null // the piece just placed, which the turn button turns
let cursor: { x: number; z: number } | null = null // keyboard only
let screen: 'picker' | 'worlds' | 'world' | 'book' | 'maker' | 'reveal' | 'album' = 'picker'

const show = (next: typeof screen) => { screen = next; document.body.dataset.screen = next }

function button(parent: HTMLElement, label: string, picture?: string) {
  const b = document.createElement('button')
  b.type = 'button'
  b.ariaLabel = label
  if (picture) {
    const img = new Image()
    img.src = picture
    img.alt = ''
    img.draggable = false
    b.append(img)
  }
  parent.append(b)
  return b
}

// --- saving ----------------------------------------------------------------

const SKY: Record<Theme, string> = { meadow: '#ffdc90', snow: '#cfe6f5', volcano: '#8fd8dc', ocean: '#5fb4dd' }
let pending = 0
function saveSoon() { touched = true; clearTimeout(pending); pending = window.setTimeout(saveNow, 1200) }
function saveNow() {
  clearTimeout(pending)
  pending = 0
  if (slot < 0 || !touched) return
  if (!shelf.worlds.includes(slot)) shelf.worlds.push(slot)
  writeWorld(child, slot, world, { theme, out: herd.all.map((c) => c.kind), picture: outdoors?.picture ?? stage.snapshot(SKY[theme], world.homestead()) })
  writeChild(child, shelf)
}
addEventListener('pagehide', () => { if (pending) saveNow() })
document.addEventListener('visibilitychange', () => { if (document.hidden && pending) saveNow() })

// --- choosing a child, then a world ------------------------------------------

const cards = $$<HTMLButtonElement>('#picker button')
function showPicker() {
  cards.forEach((card, i) => {
    const { worlds } = readChild(i)
    const picture = worlds.length ? readWorld(i, worlds[worlds.length - 1])?.picture : ''
    card.querySelector('img')!.src = picture || scenes.meadow
    card.classList.toggle('new', !picture)
  })
  show('picker')
}
cards.forEach((card, i) => card.addEventListener('click', () => { play.tap(); showWorlds(i) }))

const fresh = $('#fresh'), kept = $('#kept')
/** One child's shelf: a new world of any kind on top, and every world they have made below. */
function showWorlds(whose: number) {
  child = whose
  shelf = readChild(child)
  finds = shelf.finds
  dressEveryone()
  slot = -1
  $('#whose').replaceChildren(cards[child].querySelector('svg')!.cloneNode(true))
  fresh.replaceChildren()
  if (shelf.worlds.length < SHELF) for (const kind of THEMES) {
    const b = button(fresh, `New ${kind} world`, scenes[kind])
    b.style.background = SKY[kind]
    b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="15"/><path d="M16 9v14M9 16h14"/></svg>')
    b.addEventListener('click', () => { play.spotted(); start(kind) })
  }
  kept.replaceChildren()
  for (const id of [...shelf.worlds].reverse()) {
    const save = readWorld(child, id)
    if (!save) continue
    const b = button(kept, `My ${save.theme} world`, save.picture || scenes[save.theme])
    b.addEventListener('click', () => { play.tap(); resume(id) })
  }
  $('#worlds').classList.toggle('empty', !kept.childElementCount)
  $('#photos').hidden = true
  void photosOf(whose).then((all) => { if (child === whose) $('#photos').hidden = !all.length })
  show('worlds')
}
$('#back').addEventListener('click', () => { play.tap(); showPicker() })

function start(kind: Theme) {
  theme = kind
  slot = Math.max(-1, ...shelf.worlds) + 1
  world.bits = []
  world.view = null
  landscape(world, theme, 1 + Math.floor(Math.random() * 1e9))
  // The newest friends come along.
  arrive([...finds.creatures.slice(-2), ...people().map((_, i) => PERSON + i).slice(-2)])
}
function resume(id: number) {
  const save = readWorld(child, id)
  if (!save) return
  const saved = openWorld(save, world.w)
  if (!saved) return play.no() // damaged: leave it alone rather than overwrite it
  theme = save.theme
  slot = id
  world.view = null
  world.bits = saved.w === world.w ? saved.bits : []
  if (saved.w === world.w) { world.cells.set(saved.cells); world.meta.set(saved.meta) }
  else { // from before the land grew
    keepSmall(child, id, save)
    grown(saved, world, theme, 1 + child * 1000 + id) // the same new land each time, until something changes
  }
  arrive(save.out, saved.w !== world.w)
  // Opening a world moves it to the front of the shelf.
  shelf.worlds = [...shelf.worlds.filter((w) => w !== id), id]
  writeChild(child, shelf)
}
const people = () => shelf.people ??= []
const lookOf = (kind: number) => (kind >= PERSON ? people()[kind - PERSON] : shelf.wear?.[kind])
const voiceOf = (kind: number) => (kind >= PERSON ? 480 + ((kind * 137) % 460) : CREATURES[kind].voice)
const nameOf = (kind: number) => (kind >= PERSON ? 'Person' : CREATURES[kind].name)
let dressed = -1 // whose clothes the characters have on
function dressEveryone() {
  if (dressed === child) return
  dressed = child
  CREATURES.forEach((_, kind) => stage.dress(kind, lookOf(kind)))
  people().forEach((look, i) => stage.dress(PERSON + i, look))
}

function arrive(friends: number[], wider = false) {
  world.cut = world.h - 1
  world.view = null
  if (outdoors) log = outdoors.log
  outdoors = room = herd.room = null
  document.body.classList.remove('inside')
  stock(world, Math.random)
  log.clear()
  herd.all = []
  herd.stopAll()
  holds.clear()
  setNight(false, true)
  // Open at the thing they built. A world that has just grown opens at its old heart.
  const heart = wider ? null : world.homestead()
  stage.home(heart)
  herd.focus = stage.focus
  friends.filter((kind) => kind < CREATURES.length || lookOf(kind)).forEach((kind) => herd.add(kind, performance.now()))
  cursor = null
  spin = 0
  latest = null
  touched = false
  document.body.dataset.theme = theme
  $('#layers').hidden = true
  $('#peel').ariaExpanded = 'false'
  tab = undefined
  drawTray()
  pick(theme === 'meadow' ? 1 : FACE[theme])
  redraw()
  show('world')
}
function goHome() { play.tap(); herd.stopAll(); if (room) goOut(true); saveNow(); showWorlds(child) }
$('#home').addEventListener('click', goHome)

// --- tools -----------------------------------------------------------------

const tray = $('#blocks')
const dig = $<HTMLButtonElement>('#dig')
const tabs = $$<HTMLButtonElement>('#tabs button')
const TABS = [undefined, 'house', 'toys', 'treasure', 'little'] as const
let tab: (typeof TABS)[number]
;[icons.blocks[id('Brick') - 1], icons.blocks[id('Door') - 1], icons.blocks[id('Slide') - 1], icons.blocks[id('Chest') - 1]].concat(icons.little[0]).forEach((src, i) => { tabs[i].querySelector('img')!.src = src })

const tools = new Map<number, HTMLButtonElement>()
const choices = (): number[] => tab === 'little' ? LITTLE.map((_, i) => LITTLE_FROM + i) : BLOCKS.flatMap((b, i) => (!b.hidden && !(room && b.first) && b.tab === tab && (tab !== 'treasure' || finds.items.includes(i + 1)) ? [i + 1] : []))
  .sort((a, b) => Number(!!BLOCKS[b - 1].first) - Number(!!BLOCKS[a - 1].first))

function drawTray() {
  tray.replaceChildren()
  tools.clear()
  for (const block of choices()) {
    const b = block >= LITTLE_FROM ? button(tray, LITTLE[block - LITTLE_FROM].name, icons.little[block - LITTLE_FROM]) : button(tray, BLOCKS[block - 1].name, icons.blocks[block - 1])
    b.addEventListener('click', () => { play.tap(); pick(block) })
    b.setAttribute('aria-pressed', String(block === tool))
    tools.set(block, b)
  }
  tray.scrollLeft = 0
  tabs[3].hidden = !finds.items.some((item) => item < RARE_FROM)
  tabs[4].hidden = !room
  tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(TABS[i] === tab)))
}
tabs.forEach((b, i) => b.addEventListener('click', () => {
  play.tap()
  tab = TABS[i]
  pick(choices()[0])
}))
dig.addEventListener('click', () => { play.tap(); pick(DIG) })

function pick(next: number) {
  tool = next
  latest = null
  if (tool !== DIG) { tab = tool >= LITTLE_FROM ? 'little' : BLOCKS[tool - 1].tab; if (!tools.has(tool)) drawTray() }
  dig.setAttribute('aria-pressed', String(tool === DIG))
  tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(TABS[i] === tab)))
  for (const [block, b] of tools) b.setAttribute('aria-pressed', String(block === tool))
  const b = tools.get(tool)
  if (b) {
    const left = b.offsetLeft - tray.offsetLeft
    if (left < tray.scrollLeft || left + b.offsetWidth > tray.scrollLeft + tray.clientWidth) {
      tray.scrollTo({ left: left - tray.clientWidth / 2 + b.offsetWidth / 2, behavior: calm() ? 'auto' : 'smooth' })
    }
  }
  showSpin()
  showCursor()
}

// --- acting on the world ---------------------------------------------------

function refuse(c: Cell) { play.no(); stage.animate(c, 'shake') }

function digAt(c: Cell) {
  if (isTreasure(world.get(c.x, c.y, c.z))) return openFind(c)
  const natural = isNatural(world, c)
  const seen = exposedFinds()
  let block = 0
  const last = world.bits.filter((b) => same(b, c))
  if (last.length && BLOCKS[world.get(c.x, c.y, c.z) - 1]?.shape) return takeBit(last[last.length - 1]) // clear the table first
  log.record([c], () => { block = world.dig(c) })
  if (!block) return refuse(c)
  play.dig()
  stage.burst(c, block)
  if (natural) dug(world, c, finds, Math.random)
  const found = exposedFinds().filter((find) => !seen.some((s) => same(s, find)))
  found.forEach(spotted)
  const warm = natural && !found.length ? warmth(world, c) : 0
  if (warm) play.warm(warm)
  for (let i = 0; i < warm; i++) stage.twinkle(c)
  changed()
}

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y && a.z === b.z
function exposedFinds() {
  const out: Cell[] = []
  world.cells.forEach((block, i) => {
    if (!isTreasure(block)) return
    const c = { x: i % world.w, y: Math.floor(i / (world.w * world.d)), z: Math.floor(i / world.w) % world.d }
    if (world.exposed(c.x, c.y, c.z)) out.push(c)
  })
  return out
}
/**
 * Is a find properly visible? One sight line through the middle isn't enough: the
 * camera looks along the blocks' diagonal, so it can slip past a corner that hides the rest.
 */
const inView = (c: Cell) => [[0, 0], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3]].every(([dx, dz]) => {
  const p = stage.project({ x: c.x + 0.5 + dx, y: c.y + 0.6, z: c.z + 0.5 + dz })
  const h = hit(p.x, p.y)
  return !!h && same(h, c)
})
/** A find just came to light. If the camera can't see it down there, it hops to the nearest open ground that it can. */
function spotted(c: Cell) {
  let at = c
  if (!inView(c)) {
    const kind = world.get(c.x, c.y, c.z)
    world.set(c.x, c.y, c.z, world.ground(c.x, c.y, c.z))
    const spots: Cell[] = []
    for (let x = 0; x < world.w; x++) for (let z = 0; z < world.d; z++) {
      const y = world.surface(x, z)
      if (y + 1 < world.h && isNatural(world, { x, y, z })) spots.push({ x, y: y + 1, z })
    }
    const far = (s: Cell) => Math.hypot(s.x - c.x, s.z - c.z)
    spots.sort((p, q) => far(p) - far(q))
    const plain = (s: Cell) => {
      world.set(s.x, s.y, s.z, kind)
      const good = inView(s)
      world.set(s.x, s.y, s.z, 0)
      return good
    }
    at = spots.find((s) => stage.sees(s) && plain(s)) ?? spots.find(plain) ?? c
    world.set(at.x, at.y, at.z, kind)
  }
  play.spotted()
  stage.twinkle(at)
  stage.animate(at, 'pop')
}

/** Pieces with a front face the child, plus whatever turn they last chose. */
const facing = () => (stage.quarter + spin) % 4

/** The piece the turn button would turn, if it is still there. */
const turnable = () => latest && world.get(latest.x, latest.y, latest.z) === tool ? latest : null
const spinner = $('#spin')
/** The turn button shows the piece the way it faces on screen right now. */
function showSpin() {
  const pictures = (tool === DIG ? [] : icons.turned[tool - 1]) ?? []
  spinner.hidden = !pictures.length
  if (!pictures.length) return
  const c = turnable()
  spinner.querySelector('img')!.src = pictures[c ? ((world.metaAt(c) & 3) - stage.quarter + 4) % 4 : spin]
}
function turnPiece(c: Cell) {
  const meta = world.metaAt(c), next = (meta + 1) & 3
  log.record([c], () => world.setMeta(c, (meta & ~3) | next))
  spin = (next - stage.quarter + 4) % 4
  latest = c
  play.turn()
  changed()
  stage.animate(c, 'pop')
}
spinner.addEventListener('click', () => {
  const c = turnable()
  if (c) return turnPiece(c)
  spin = (spin + 1) % 4
  play.turn()
  showSpin()
})

function placeAt(c: Cell, against: Cell) {
  if (tool === SURPRISE) return buildAt(c, against)
  if (room && !world.seen(c)) return refuse(against)
  const def = BLOCKS[tool - 1]
  let placed = false
  if (world.inside(c.x, c.y, c.z)) log.record([c, ...besides(c).filter((n) => world.inside(n.x, n.y, n.z))], () => {
    placed = world.place(c, tool, def.inWall ? world.wallTurn(c, facing()) : def.turns ? facing() : 0)
    if (placed) world.joinWall(c)
  })
  if (!placed) return refuse(against)
  latest = c
  play.place(tool)
  changed()
  stage.animate(c, 'pop')
  herd.near(c, performance.now())
}

/** A whole little building, different every time, that puts itself together block by block. */
function buildAt(c: Cell, against: Cell) {
  const parts = surpriseAt(world, theme, c, stage.quarter, Math.random)
  if (!parts) return refuse(against)
  log.record(parts, () => raise(world, parts))
  const built = parts.filter((p) => p.block).sort((a, b) => a.y - b.y || a.x + a.z - b.x - b.z)
  play.build()
  changed()
  built.forEach((p, i) => stage.animate(p, 'pop', (i / built.length) * 1100))
  const middle = built[Math.floor(built.length / 2)]
  stage.bringIntoView(middle)
  herd.near(middle, performance.now())
}

function undo() {
  const cells = log.undo()
  if (!cells) return play.no()
  play.undo()
  const c = turnable()
  if (c) spin = ((world.metaAt(c) & 3) - stage.quarter + 4) % 4
  changed()
  if (cells.length < 8) for (const i of cells) stage.animate({ x: i % world.w, y: Math.floor(i / (world.w * world.d)), z: Math.floor(i / world.w) % world.d }, 'pop')
  showCursor()
}
$('#undo').addEventListener('click', undo)

/** Opens doors, and turns a piece that has a front. Returns false if there is nothing to do. */
function use(c: Cell, face: 'top' | 'side' | 'key') {
  const block = world.get(c.x, c.y, c.z)
  const def = block && BLOCKS[block - 1]
  if (def && def.toy) { playWith(c); return true }
  if (!def || !def.turns) return false
  const meta = world.metaAt(c)
  if (def.shape === 'door' && face !== 'top') {
    const inside = !room && roomBehind(world, c)
    if (inside) { goIn(inside, c); return true }
    world.setMeta(c, meta ^ OPEN)
    if (tool === block) latest = c
    play.door(!(meta & OPEN))
  } else if (face === 'key' || (face === 'top' && tool === block)) {
    turnPiece(c)
    return true
  } else return false
  changed()
  stage.animate(c, 'pop')
  return true
}

/** Tapping a toy sets it going, and brings the nearest friend over to play. */
function playWith(c: Cell) {
  const shape = toyAt(world, c)!, now = performance.now()
  if (shape === MUSIC) {
    if (!herd.quiet(c)) herd.play(c, shape, now, play.music(BEAT))
  } else {
    play[shape === 'slide' ? 'whee' : shape === 'swing' ? 'creak' : 'boing']()
    herd.play(c, shape, now)
  }
  stage.twinkle({ ...c, y: c.y + 0.6 })
  stage.animate(c, 'pop')
}
herd.onQuiet = play.hush

function redraw() { if (room) look(); stage.rebuild(); showLayers(); showSpin(); $('#undo').ariaDisabled = String(log.empty) }
function changed() { redraw(); saveSoon() }

/** The block under a finger. `through` looks past furniture, for papering the wall or floor behind it. */
function hit(x: number, y: number, through = false) {
  const ray = stage.ray(x, y), near = world.raycast(ray.origin, ray.direction)
  return through && near && !toyAt(world, near) ? world.raycast(ray.origin, ray.direction, true) : near
}
const beside = (h: Hit): Cell => ({ x: h.x + h.nx, y: h.y + h.ny, z: h.z + h.nz })

function critterAt(x: number, y: number, h: Hit | null) {
  const { origin: o, direction: d } = stage.ray(x, y)
  let limit = Infinity
  if (h) limit = h.nx ? (h.x + (h.nx > 0 ? 1 : 0) - o.x) / d.x : h.ny ? (h.y + (h.ny > 0 ? 1 : 0) - o.y) / d.y : (h.z + (h.nz > 0 ? 1 : 0) - o.z) / d.z
  return herd.pick(o, d, limit, performance.now())
}
function pet(kind: number) {
  const c = herd.all.find((o) => o.kind === kind)
  if (!c) return
  if (c.asleep) play.snore(voiceOf(kind))
  else play.chirp(voiceOf(kind))
  stage.twinkle({ ...c.at, y: c.at.y + 1 })
  herd.cheer(c, performance.now())
}

/** Characters in children's fingers, by finger. The keyboard is finger 0. */
const KEYS_HAND = 0
const holds = new Map<number, { c: Critter; at: Cell }>()
function lift(finger: number, c: Critter) {
  holds.set(finger, { c, at: { ...c.at } })
  play.chirp(voiceOf(c.kind))
  herd.lift(c, performance.now())
  herd.carry(c, c.at)
  stage.invalidate()
}
function carryTo(finger: number, over: Cell) {
  const hold = holds.get(finger)
  const at = hold && world.inside(over.x, 0, over.z) && herd.landing(hold.c, over)
  if (!at || (room && !room.has(at))) return
  hold.at = at
  herd.carry(hold.c, at)
  if (finger !== KEYS_HAND) stage.setFrame(null)
  stage.invalidate()
}
function letGo(finger: number) {
  const hold = holds.get(finger)
  if (!hold) return
  holds.delete(finger)
  // Somebody may have built there in the meantime.
  herd.drop(hold.c, herd.landing(hold.c, hold.at) ?? hold.c.at, performance.now())
  play.place(1)
  stage.setFrame(null)
  saveSoon()
}

listen(canvas, stage, {
  grab(finger, x, y) {
    if (screen !== 'world') return false
    const c = critterAt(x, y, hit(x, y))
    if (!c) return liftBit(finger, x, y)
    if (c.held) return false
    cursor = null
    lift(finger, c)
    return true
  },
  carry(finger, x, y) {
    if (moving.has(finger)) return carryBit(finger, x, y)
    const h = hit(x, y)
    if (!h) return
    const shape = BLOCKS[world.shown(h.x, h.y, h.z) - 1]?.shape
    carryTo(finger, shape === 'chair' || shape === 'bed' || toyAt(world, h) ? { x: h.x, y: h.y + 1, z: h.z } : beside(h))
  },
  drop(finger) { if (moving.has(finger)) dropBit(finger); else letGo(finger) },
  tap(x, y, second) {
    if (screen !== 'world' || performance.now() < flying) return
    cursor = null
    stage.setFrame(null)
    const h = hit(x, y, papering() && !second)
    const friend = critterAt(x, y, h)
    if (friend) return pet(friend.kind)
    const thing = papering() && !second ? null : bitAt(x, y, h)
    if (thing) return tool === DIG || second ? takeBit(thing) : tapBit(thing)
    if (!h) return
    if (isTreasure(world.get(h.x, h.y, h.z)) && world.exposed(h.x, h.y, h.z)) return openFind(h)
    if (tool === DIG || second) return digAt(h)
    if (tool >= LITTLE_FROM) {
      if (BLOCKS[world.get(h.x, h.y, h.z) - 1].shape === 'door' || toyAt(world, h)) return void use(h, 'side')
      return putBit(aim(tool - LITTLE_FROM, x, y, h), h)
    }
    if (use(h, h.ny ? 'top' : 'side')) return
    if (papers(h, beside(h))) paper(h)
    else placeAt(beside(h), h)
  },
  hover(x, y) {
    if (screen !== 'world') return
    cursor = null
    const h = hit(x, y, papering())
    canvas.style.cursor = critterAt(x, y, h) ? 'grab' : ''
    if (tool >= LITTLE_FROM) {
      const b = h && !bitAt(x, y, h) ? aim(tool - LITTLE_FROM, x, y, h) : null
      return b && fits(world, b) ? stage.markBit(b) : stage.setFrame(null)
    }
    const spot = h && (tool === DIG || papers(h, beside(h)) || isTreasure(world.shown(h.x, h.y, h.z)) ? h : beside(h))
    stage.setFrame(spot && world.inside(spot.x, spot.y, spot.z) && (!room || world.seen(spot)) && !critterAt(x, y, h) ? spot : null)
  },
  leave() { if (!cursor) stage.setFrame(null) },
})

// --- inside a house ----------------------------------------------------------

function look() { world.view = room!.view(stage.quarter); showFloors() }
/** Arrows for the storeys above and below, when there are any. */
function showFloors() {
  $('#above').hidden = !storey(world, room!, 1)
  $('#below').hidden = !storey(world, room!, -1)
}
/** Taps wait until the camera has nearly arrived, so an eager double tap on a door does nothing extra. */
let flying = 0
function goIn(next: Room, door: Cell) {
  play.enter()
  if (!room) {
    peel(false)
    outdoors = { log, tool, picture: stage.snapshot(SKY[theme], world.homestead()), door }
    log = new History(world)
  }
  dropAll()
  room = herd.room = next
  cursor = null
  document.body.classList.add('inside')
  look()
  stage.enter(room, door)
  herd.focus = room.middle
  if (tool < LITTLE_FROM) { tab = undefined; pick(LITTLE_FROM) }
  redraw()
  flying = performance.now() + 450 // from now, not from the tap: a slow machine may take a moment to get here
}
function goOut(quietly = false) {
  if (!room || !outdoors) return
  if (!quietly) play.leave()
  dropAll()
  const { door } = outdoors
  log = outdoors.log
  room = herd.room = world.view = null
  const next = outdoors.tool
  outdoors = null
  cursor = null
  document.body.classList.remove('inside')
  stage.enter(null, door)
  drawTray()
  pick(next)
  redraw()
  flying = quietly ? 0 : performance.now() + 450
}
/** Up and down: a storey indoors, a layer outdoors. */
function floor(way: 1 | -1) {
  if (!room) return way > 0 ? layerUp() : layerDown()
  const next = storey(world, room, way)
  if (next) goIn(next, outdoors!.door)
  else play.no()
}
$('#leave').addEventListener('click', () => goOut())
$('#above').addEventListener('click', () => floor(1))
$('#below').addEventListener('click', () => floor(-1))

/** For the keyboard: the house nearest the cursor, or nearest the middle of the view. */
function enterNearest() {
  const eye = cursor ?? stage.focus, doors: Cell[] = []
  world.cells.forEach((block, i) => {
    if (block && BLOCKS[block - 1].shape === 'door') doors.push({ x: i % world.w, y: Math.floor(i / (world.w * world.d)), z: Math.floor(i / world.w) % world.d })
  })
  const far = (c: Cell) => Math.hypot(c.x - eye.x, c.z - eye.z)
  for (const door of doors.sort((a, b) => far(a) - far(b))) {
    const next = roomBehind(world, door)
    if (next) return goIn(next, door)
  }
  play.no()
}
function nearestFloor(r: Room) {
  const far = (c: Cell) => Math.hypot(c.x + 0.5 - r.middle.x, c.z + 0.5 - r.middle.z)
  const { x, z } = r.columns().sort((a, b) => far(a) - far(b))[0]
  return { x, z }
}

// --- little things -------------------------------------------------------------

function aim(k: number, x: number, y: number, h: Hit) {
  const { origin, direction } = stage.ray(x, y)
  const b = spotFor(world, k, h, origin, direction, facing())
  return b && world.seen(b) ? b : null
}
/** The little thing under a finger. A rug only counts when tidying up or choosing rugs, so things can be put on it. */
function bitAt(x: number, y: number, h: Hit | null): Bit | null {
  if (!room) return null
  const { origin: o, direction: d } = stage.ray(x, y), reach = Math.max(0.24, 24 / stage.scale)
  let best: Bit | null = null, near = reach
  for (const b of world.bits) {
    const { sort } = LITTLE[b.k]
    if (sort === 'rug' || !world.seen(b) || (sort === 'wall' && !world.seen(wallOf(b)))) continue
    const p = place(world, b), v = { x: p.x - o.x, y: p.y + (sort === 'wall' ? 0 : 0.17) - o.y, z: p.z - o.z }
    const t = v.x * d.x + v.y * d.y + v.z * d.z, off = Math.hypot(v.x - d.x * t, v.y - d.y * t, v.z - d.z * t)
    if (off < near) { near = off; best = b }
  }
  if (best || !h || !(tool === DIG || tool === LITTLE_FROM + RUG)) return best
  const c = h.ny ? { x: h.x, y: h.y + 1, z: h.z } : h
  return world.bits.find((b) => b.k === RUG && same(b, c)) ?? null
}
const RUG = LITTLE.findIndex((l) => l.sort === 'rug')

/** Indoors, a block tapped on a wall or floor replaces it, like wallpaper. It still fills a hole that has been dug. */
const papering = () => !!room && tool < LITTLE_FROM && isCube(tool)
function papers(c: Cell, over: Cell) {
  if (!papering() || !isCube(world.get(c.x, c.y, c.z)) || c.y < room!.y - 1) return false
  const hole = world.seen(over) && (over.y < room!.y || !room!.covers(over.x, over.z))
  return !hole
}
function paper(c: Cell) {
  if (world.get(c.x, c.y, c.z) === tool) return // already that: an eager second tap does nothing
  log.record([c], () => { world.dig(c); world.place(c, tool) })
  play.place(tool)
  changed()
  stage.animate(c, 'pop')
}

function putBit(b: Bit | null, against: Cell) {
  if (!b || !fits(world, b) || world.bits.length >= MOST) return refuse(against)
  // Another of the same looks like the last one, so a big rug is easy to lay.
  const twin = world.bits.filter((o) => o.k === b.k).pop()
  const next = twin && LITTLE[b.k].sort === 'rug' ? { ...b, v: twin.v } : b
  log.record([], () => { world.bits = [...world.bits, next] })
  play.place(b.k)
  changed()
  twinkleBit(next)
}
function takeBit(b: Bit) {
  log.record([], () => { world.bits = world.bits.filter((o) => o !== b) })
  play.undo()
  changed()
}
/** Tapping a little thing changes how it looks, or turns it. */
function tapBit(b: Bit) {
  const next = changedBit(b)
  log.record([], () => { world.bits = world.bits.map((o) => (o === b ? next : o)) })
  play.star(next.v || next.t)
  changed()
  twinkleBit(next)
}
function twinkleBit(b: Bit) { const p = place(world, b); stage.twinkle({ x: p.x - 0.5, y: p.y, z: p.z - 0.5 }) }

/** Little things being dragged, by finger: `from` is where it was picked up. */
const moving = new Map<number, { from: Bit; now: Bit }>()
function liftBit(finger: number, x: number, y: number) {
  const b = bitAt(x, y, hit(x, y))
  if (!b || [...moving.values()].some((m) => m.now === b)) return false
  moving.set(finger, { from: b, now: b })
  play.tap()
  return true
}
function carryBit(finger: number, x: number, y: number) {
  const m = moving.get(finger)!, h = hit(x, y), to = h && aim(m.from.k, x, y, h)
  if (!to) return
  const next = { ...to, v: m.from.v, t: LITTLE[m.from.k].sort === 'wall' ? to.t : m.from.t }
  if (!fits(world, next, m.now) || (['x', 'y', 'z', 'a', 'b', 't'] as const).every((key) => next[key] === m.now[key])) return
  world.bits = world.bits.map((o) => (o === m.now ? next : o))
  m.now = next
  stage.rebuild()
}
function dropBit(finger: number) {
  const m = moving.get(finger)
  if (!m) return
  moving.delete(finger)
  if (m.now === m.from) return
  // One step to undo, however far it was dragged.
  world.bits = world.bits.map((o) => (o === m.now ? m.from : o))
  log.record([], () => { world.bits = world.bits.map((o) => (o === m.from ? m.now : o)) })
  play.place(1)
  changed()
}
function dropAll() { [...moving.keys()].forEach(dropBit); [...holds.keys()].forEach(letGo) }

// --- opening a find --------------------------------------------------------

const curtain = $<HTMLButtonElement>('#reveal')
let opening: { at: Cell; kind: number; knocks: number; prize?: Prize; ready: number } | null = null

function openFind(at: Cell) {
  const kind = world.get(at.x, at.y, at.z)
  opening = { at, kind, knocks: 0, ready: performance.now() + 250 }
  stage.setFrame(null)
  stage.reveal = new Reveal(stage.piece(kind), calm())
  curtain.ariaLabel = `Open the ${BLOCKS[kind - 1].name.toLowerCase()}`
  curtain.dataset.stars = '0'
  curtain.classList.remove('open')
  play.spotted()
  show('reveal')
  curtain.focus({ preventScroll: true })
  stage.invalidate()
}

curtain.addEventListener('click', () => {
  const o = opening
  if (!o || !stage.reveal || performance.now() < o.ready) return
  if (o.prize) return closeFind()
  play.knock(o.knocks)
  if (++o.knocks < 3) { stage.reveal.knock(); return }

  // Settle and save straight away, so a find can't be lost by closing the game here.
  const prize = o.prize = open(o.kind, finds, Math.random, theme)
  world.set(o.at.x, o.at.y, o.at.z, 0)
  world.setMeta(o.at, 0)
  stock(world, Math.random)
  if ('creature' in prize) herd.add(prize.creature, performance.now(), { ...o.at })
  touched = true
  saveNow()

  stage.reveal.open('creature' in prize ? stage.creature(prize.creature) : stage.piece(prize.item), prize.stars)
  o.ready = performance.now() + 1100
  curtain.dataset.stars = String(prize.stars)
  curtain.classList.add('open')
  const rare = 'item' in prize && RARE[prize.item - RARE_FROM]
  const name = 'creature' in prize ? nameOf(prize.creature) : rare ? STYLES[rare.slot][rare.n] : BLOCKS[prize.item - 1].name
  curtain.ariaLabel = `${name}. ${prize.stars} of 3 stars`
  play.prize(prize.stars)
})

function closeFind() {
  const prize = opening?.prize
  stage.reveal?.dispose()
  stage.reveal = null
  opening = null
  curtain.blur()
  show('world')
  changed()
  if (!prize) return
  if ('creature' in prize) {
    pet(prize.creature)
    hello('#book')
  } else if (prize.item >= RARE_FROM) hello('#folk') // something new to wear
  else { drawTray(); pick(prize.item) }
}

function hello(sel: string) {
  $(sel).classList.remove('hello')
  void $(sel).offsetWidth
  $(sel).classList.add('hello')
}

// --- the creature book -----------------------------------------------------

const pages = $('#pages')
let reading: 'creatures' | 'people' = 'creatures'
function openBook(which = reading) {
  play.tap()
  reading = which
  pages.replaceChildren()
  const out = (kind: number) => String(herd.all.some((c) => c.kind === kind))
  if (which === 'people') {
    const all = people(), pictures = stage.portraits(all.map((look, i) => ({ kind: PERSON + i, look })), 190)
    if (all.length < CROWD) {
      const b = button(pages, 'Make somebody new')
      b.className = 'maker'
      b.innerHTML = '<svg viewBox="0 0 32 32"><path d="M16 6v20M6 16h20"/></svg>'
      b.addEventListener('click', () => { play.spotted(); dressUp(PERSON + people().length) })
    }
    all.forEach((_, i) => {
      const b = button(pages, `Person ${i + 1}`, pictures[i])
      b.setAttribute('aria-pressed', out(PERSON + i))
      b.addEventListener('click', () => { play.chirp(voiceOf(PERSON + i)); dressUp(PERSON + i) })
    })
  } else {
    const clothed = finds.creatures.filter((kind) => lookOf(kind))
    const pictures = new Map(stage.portraits(clothed.map((kind) => ({ kind, look: lookOf(kind) })), 190).map((p, i) => [clothed[i], p]))
    CREATURES.forEach((def, kind) => {
      const have = finds.creatures.includes(kind)
      const b = button(pages, have ? def.name : 'Not found yet', pictures.get(kind) ?? icons.creatures[kind])
      const stars = document.createElement('span')
      stars.className = 'stars'
      stars.innerHTML = STAR.repeat(def.stars)
      b.append(stars)
      b.className = have ? '' : 'unknown'
      if (def.home) { // where it lives
        b.classList.add('native')
        b.style.setProperty('--home', SKY[def.home])
        const badge = document.createElement('i')
        badge.style.backgroundImage = `url(${scenes[def.home]})`
        b.append(badge)
      }
      b.disabled = !have
      if (have) b.setAttribute('aria-pressed', out(kind))
      b.addEventListener('click', () => { play.chirp(def.voice); dressUp(kind) })
    })
  }
  $('#shelf').ariaLabel = which === 'people' ? 'My people' : 'My creatures'
  show('book')
  $('#shut').focus({ preventScroll: true })
}
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.2 6.8.8-5 4.6 1.3 6.7-6-3.4-6 3.4 1.3-6.7-5-4.6 6.8-.8z"/></svg>'
$('#stars').innerHTML = STAR.repeat(3)
function shutBook() { play.tap(); show('world'); $('#shut').blur() }
$('#book').addEventListener('click', () => openBook('creatures'))
$('#folk').addEventListener('click', () => people().length ? openBook('people') : (reading = 'people', play.spotted(), dressUp(PERSON)))
$('#shut').addEventListener('click', shutBook)
$('#shelf').addEventListener('click', (e) => { if (e.target === e.currentTarget) shutBook() })

// --- the dress-up room -------------------------------------------------------

const maker = new Maker(stage, { items: () => finds.items, tap: play.tap, turn: play.turn, magic: play.spotted, changed: keepLook })
function dressUp(kind: number) {
  maker.open(kind, lookOf(kind) ?? (kind >= PERSON ? { ...anyone(Math.random, [], true), hat: 0, eyes: 0, neck: 0, back: 0 } : {}))
  $('#tuck').hidden = !herd.all.some((c) => c.kind === kind)
  show('maker')
  $('#ready').focus({ preventScroll: true })
}
/** Every choice is kept at once, so nothing is lost however they leave. */
function keepLook() {
  const { kind, look } = maker
  if (kind >= PERSON) people()[kind - PERSON] = look
  else (shelf.wear ??= {})[kind] = look
  writeChild(child, shelf)
}
function closeMaker(to: 'world' | 'book') {
  if (lookOf(maker.kind)) stage.dress(maker.kind, lookOf(maker.kind))
  ;(document.activeElement as HTMLElement | null)?.blur()
  if (to === 'book') return people().length || reading === 'creatures' ? openBook() : show('world')
  show('world')
  stage.invalidate()
}
$('#ready').addEventListener('click', () => {
  const { kind } = maker
  if (kind >= PERSON) keepLook()
  closeMaker('world')
  // Anyone who is out in the world comes in to join the child.
  if (!herd.all.some((c) => c.kind === kind && herd.here(c))) { herd.focus = stage.focus; herd.add(kind, performance.now()); saveSoon() }
  const c = herd.all.find((o) => o.kind === kind)!
  stage.bringIntoView(c.at)
  pet(kind)
})
$('#tuck').addEventListener('click', () => { play.undo(); herd.remove(maker.kind); saveSoon(); closeMaker('book') })
$('#unmake').addEventListener('click', () => { play.tap(); closeMaker('book') })

// --- the camera and its album ----------------------------------------------------

const BACKDROP: Record<Theme, string[]> = { meadow: ['#ffe2a0', '#ffd27a'], snow: ['#e6f3fb', '#b9d8ec'], volcano: ['#aee6e4', '#6cc7cf'], ocean: ['#7cc9ea', '#2f86bd'] }
const print = $<HTMLImageElement>('#print'), film = $('#film')
let photos: (Photo & { full?: string })[] = [], shown = 0, albumFrom: 'world' | 'worlds' = 'world'

async function snap() {
  if (screen !== 'world') return
  play.snap()
  herd.smile(stage.towards)
  stage.poseNow()
  const back = room ? (stage.night ? ['#343963', '#2b2f57'] : ['#c4e6ec', '#b9dfe6']) : stage.night ? ['#3b4a86', '#1d2450'] : BACKDROP[theme]
  const { full, small } = stage.photo(back), whose = child
  print.src = full
  openAlbum('world', [{ id: -1, small, full }])
  const id = await keepPhoto(whose, small, full), all = await photosOf(whose)
  if (document.body.dataset.screen !== 'album' || child !== whose) return
  if (id === null) return // this browser won't keep it, but it can still be saved to the device
  photos = all.map((p) => (p.id === id ? { ...p, full } : p))
  drawFilm()
}
function openAlbum(from: 'world' | 'worlds', list: typeof photos) {
  albumFrom = from
  photos = list
  shown = 0
  drawFilm()
  $('#album').classList.toggle('new', from === 'world')
  show('album')
  $('#unalbum').focus({ preventScroll: true })
  void saver().then((way) => { keep = way; $('#keep').hidden = !way })
}
function drawFilm() {
  film.replaceChildren()
  photos.forEach((p, i) => button(film, `Picture ${i + 1}`, p.small).addEventListener('click', () => { play.tap(); void turnTo(i) }))
  film.hidden = photos.length < 2
  void turnTo(shown)
}
async function turnTo(i: number) {
  const p = photos[i]
  if (!p) return
  shown = i
  ;[...film.children].forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)))
  film.children[i]?.scrollIntoView({ block: 'nearest', inline: 'center' })
  $('#keep').classList.remove('done')
  if (!p.full) print.src = p.small // until the big one arrives
  const full = p.full ?? await fullPhoto(p.id)
  if (full && photos[shown] === p) print.src = full
}
let keep: Awaited<ReturnType<typeof saver>> = null
$('#keep').addEventListener('click', () => {
  const src = print.src
  if (!keep || !src) return
  play.tap()
  keep('brickendale.jpg', blobOf(src)).then(() => { play.star(3); $('#keep').classList.add('done') }, (e: { code?: string }) => {
    if (e?.code === 'declined') return
    play.no()
    if (e?.code !== 'rate_limited') $('#keep').hidden = true // it can't work here
  })
})
function closeAlbum() {
  play.tap()
  ;(document.activeElement as HTMLElement | null)?.blur()
  print.removeAttribute('src')
  photos = []
  if (albumFrom === 'worlds') return show('worlds')
  show('world')
  stage.invalidate()
}
$('#unalbum').addEventListener('click', closeAlbum)
$('#snap').addEventListener('click', () => void snap())
$('#photos').addEventListener('click', async () => { play.tap(); const whose = child, all = await photosOf(whose); if (all.length && child === whose && screen === 'worlds') openAlbum('worlds', all) })

// --- layers, tucked away behind a button -------------------------------------

const gauge = $('#gauge')
const rows = Array.from({ length: world.h }, () => gauge.appendChild(document.createElement('i'))).reverse()

function showLayers() {
  if ($('#layers').hidden) return
  const highest = world.highest()
  world.layerBlocks().forEach((block, y) => {
    rows[y].style.background = block ? '#' + BLOCKS[block - 1].top.toString(16).padStart(6, '0') : ''
    rows[y].className = !block ? 'sky' : y > world.cut ? 'hidden' : ''
  })
  const all = world.cut >= highest
  gauge.ariaValueNow = String(Math.min(world.cut, highest) + 1)
  gauge.ariaValueMax = String(highest + 1)
  gauge.ariaValueText = all ? 'All layers' : `Layer ${world.cut + 1} of ${highest + 1}`
  $<HTMLButtonElement>('#up').ariaDisabled = String(all)
  $<HTMLButtonElement>('#down').ariaDisabled = String(world.cut === 0)
}
function layer(change: () => void) {
  const before = world.cut
  change()
  if (world.cut === before) return
  stage.rebuild()
  showLayers()
  if (cursor) showCursor()
  else stage.setFrame(null)
}
/** Putting the layers away always brings the whole world back. */
function peel(on: boolean) {
  $('#layers').hidden = !on
  $('#peel').ariaExpanded = String(on)
  if (!on) layer(() => world.setCut(world.h))
  showLayers()
}
const layerUp = () => { peel(true); layer(() => world.layerUp()) }
const layerDown = () => { peel(true); layer(() => world.layerDown()) }
$('#peel').addEventListener('click', () => { play.tap(); peel(!!$('#layers').hidden) })
$('#up').addEventListener('click', layerUp)
$('#down').addEventListener('click', layerDown)

const slide = (e: PointerEvent) => {
  const r = gauge.getBoundingClientRect()
  const y = Math.floor((1 - (e.clientY - r.top) / r.height) * world.h)
  layer(() => world.setCut(Math.max(0, y)))
}
gauge.addEventListener('pointerdown', (e) => { gauge.setPointerCapture(e.pointerId); slide(e) })
gauge.addEventListener('pointermove', (e) => { if (gauge.hasPointerCapture(e.pointerId)) slide(e) })

// --- day and night -----------------------------------------------------------

const DAY = 300, NIGHT = 100 // seconds, if nobody touches the button
let clock = 0
function setNight(night: boolean, quietly = false) {
  clock = 0
  stage.night = night
  herd.setNight(night, performance.now())
  document.body.classList.toggle('night', night)
  $('#sky').setAttribute('aria-pressed', String(night))
  if (!quietly) play[night ? 'sunset' : 'sunrise']()
  stage.invalidate()
}
$('#sky').addEventListener('click', () => setNight(!stage.night))
herd.onDoor = (at, open) => {
  const block = world.get(at.x, at.y, at.z)
  if (!block || BLOCKS[block - 1].shape !== 'door') return
  const meta = world.metaAt(at)
  world.setMeta(at, open ? meta | OPEN : meta & ~OPEN)
  play.door(open)
  // This can be called in the middle of drawing a frame, so redraw just after.
  queueMicrotask(redraw)
}

// --- view and sound ----------------------------------------------------------

$('#in').addEventListener('click', () => stage.zoom(1.3))
$('#out').addEventListener('click', () => stage.zoom(1 / 1.3))
$('#turn').addEventListener('click', () => { play.turn(); turn(1) })
function turn(q: number) { stage.setFrame(null); stage.turn(q); if (room) { look(); stage.rebuild() } showSpin(); if (cursor) showCursor() }

/** Back to what they built. Already there, or nothing built yet: out to see the whole world. */
function find() {
  play.turn()
  const heart = world.homestead(), eye = stage.focus
  stage.setFrame(null)
  stage.fly(heart && (Math.hypot(heart.x - eye.x, heart.z - eye.z) > 4 || stage.far) ? heart : null)
}
$('#find').addEventListener('click', find)

const speaker = $('#sound')
try { sound.muted = localStorage.getItem('brickendale.muted') === '1' } catch { /* default to on */ }
speaker.setAttribute('aria-pressed', String(!sound.muted))
speaker.addEventListener('click', () => {
  sound.muted = !sound.muted
  speaker.setAttribute('aria-pressed', String(!sound.muted))
  try { localStorage.setItem('brickendale.muted', sound.muted ? '1' : '0') } catch { /* not remembered */ }
  play.turn()
})
for (const type of ['pointerup', 'keydown']) addEventListener(type, wake, true)

// --- keyboard --------------------------------------------------------------

/** The keyboard cursor sits on top of a column: where the next block goes, or the one to dig. */
function cursorCell(): Cell | null {
  if (!cursor) return null
  const top = world.surface(cursor.x, cursor.z)
  const onIt = tool === DIG || isTreasure(world.shown(cursor.x, top, cursor.z))
  return { ...cursor, y: onIt ? Math.max(0, top) : Math.min(world.h - 1, top + 1) }
}
function showCursor() {
  const c = cursorCell()
  if (!c) return
  stage.setFrame(c)
  stage.reveal || stage.bringIntoView(c)
}
const ARROWS: Record<string, number> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }
const STEPS = [[0, -1], [1, 0], [0, 1], [-1, 0]]

function move(arrow: number) {
  if (!cursor) cursor = room ? nearestFloor(room) : { x: world.w >> 1, z: world.d >> 1 }
  else {
    const was = { ...cursor }
    const [dx, dz] = STEPS[(arrow - stage.quarter + 4) % 4]
    cursor.x = Math.min(world.w - 1, Math.max(0, cursor.x + dx))
    cursor.z = Math.min(world.d - 1, Math.max(0, cursor.z + dz))
    if (room && !room.covers(cursor.x, cursor.z)) cursor = was
  }
  if (cursor) { const c = cursorCell()!; carryTo(KEYS_HAND, { ...cursor, y: world.surface(cursor.x, cursor.z) + 1 }); if (holds.has(KEYS_HAND)) stage.bringIntoView(c) }
  showCursor()
}
/** Picks up whoever is at the cursor, or puts them down. */
function handle() {
  if (holds.has(KEYS_HAND)) return letGo(KEYS_HAND)
  const c = cursor && herd.all.find((o) => !o.held && o.at.x === cursor!.x && o.at.z === cursor!.z)
  if (c) lift(KEYS_HAND, c)
  else play.no()
}
function act(how: 'dig' | 'place' | 'use') {
  if (!cursor) return move(0)
  const { x, z } = cursor
  const c = { x, y: world.surface(x, z), z }
  if (isTreasure(world.shown(x, c.y, z))) return openFind(c)
  const here = world.bits.filter((b) => b.x === x && b.z === z && b.y >= c.y && world.seen(b))
  const last = here[here.length - 1]
  if (room && last && how !== 'place') { if (how === 'dig') takeBit(last); else tapBit(last) }
  else if (how === 'dig') digAt(c)
  else if (how === 'place' && tool >= LITTLE_FROM) {
    const k = tool - LITTLE_FROM, turn = facing(), over = { ...c, y: c.y + 1 }
    putBit(anywhere(world, k, c, turn, (s) => world.seen(s)) ?? anywhere(world, k, over, turn, (s) => world.seen(s)), c)
  }
  else if (how === 'place' && papers(c, { ...c, y: c.y + 1 })) paper(c)
  else if (how === 'place') placeAt({ ...c, y: c.y + 1 }, c)
  else {
    const friend = herd.all.find((o) => o.at.x === x && o.at.z === z)
    if (friend) pet(friend.kind)
    else use(c, 'key')
  }
  if (screen === 'world') showCursor()
}
function step(by: number) {
  const list = [DIG, ...choices()]
  pick(list[(list.indexOf(tool) + by + list.length) % list.length])
}

const KEYS: Record<string, () => void> = {
  Backspace: () => act('dig'), Delete: () => act('dig'), x: () => act('dig'), r: () => act('use'),
  f: () => { if (!spinner.hidden) spinner.click() },
  d: () => pick(DIG), 0: () => pick(DIG), ',': () => step(-1), '.': () => step(1),
  t: () => { const open = tabs.filter((b) => !b.hidden); open[(open.findIndex((b) => b.ariaPressed === 'true') + 1) % open.length].click() },
  '+': () => stage.zoom(1.3), '=': () => stage.zoom(1.3), '-': () => stage.zoom(1 / 1.3),
  q: () => turn(-1), e: () => turn(1), c: () => openBook('creatures'), p: () => $('#folk').click(), g: handle, i: () => (room ? goOut() : enterNearest()), w: () => { if (!room) find() }, h: goHome, u: undo, n: () => setNight(!stage.night), m: () => speaker.click(), v: () => void snap(), l: () => { if (!room) $('#peel').click() },
  PageUp: () => floor(1), PageDown: () => floor(-1), ']': () => floor(1), '[': () => floor(-1),
}
for (let i = 1; i <= 9; i++) KEYS[i] = () => { const block = choices()[i - 1]; if (block) pick(block) }

addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && screen === 'world') { e.preventDefault(); return undo() }
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (screen === 'worlds' && e.key === 'Escape') return showPicker()
  if (screen === 'book' && e.key === 'Escape') return shutBook()
  if (screen === 'album') {
    if (e.key === 'Escape') return closeAlbum()
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); void turnTo(shown + (e.key === 'ArrowLeft' ? -1 : 1)) }
    return
  }
  if (screen === 'maker' && e.key === 'Escape') return closeMaker('book')
  if (screen !== 'world') return // the other screens are plain buttons
  if (room && e.key === 'Escape') return goOut()
  if (e.key in ARROWS) {
    if (document.activeElement === gauge && e.key === 'ArrowUp') layerUp()
    else if (document.activeElement === gauge && e.key === 'ArrowDown') layerDown()
    else move(ARROWS[e.key])
  } else if (e.key === ' ' || e.key === 'Enter') {
    if (document.activeElement instanceof HTMLButtonElement) return // let the button have it
    if (!e.repeat) act(tool === DIG ? 'dig' : 'place')
  } else {
    const run = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]
    if (!run) return
    run()
  }
  e.preventDefault()
})
// After a click or tap, give Space and Enter back to the world. Tab focus is left alone.
document.addEventListener('click', (e) => {
  if (e.detail && screen === 'world' && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
})

// --- life ------------------------------------------------------------------

// Creatures and sparkles wake the renderer only when something is about to move.
let nextHint = 0
setInterval(() => {
  if (document.hidden || screen === 'picker' || screen === 'worlds' || screen === 'maker' || screen === 'album') return
  const now = performance.now()
  if (screen === 'world' && now > nextHint) {
    nextHint = now + 3200
    const c = !room && hint(world, Math.random, (at) => stage.sees(at))
    if (c && c.y <= world.cut) stage.twinkle(c)
  }
  if (screen === 'world' && (clock += 0.2) > (stage.night ? NIGHT : DAY)) setNight(!stage.night)
  herd.focus = stage.focus
  if (herd.stirring(now)) stage.invalidate()
}, 200)

new ResizeObserver(() => stage.resize()).observe(canvas)
showPicker()

if (import.meta.env.DEV) {
  const plain = () => {
    child = 0; shelf = { v: 2, finds: { creatures: [], items: [], dry: 0 }, worlds: [] }; finds = shelf.finds; dressed = -1; dressEveryone(); theme = 'meadow'; slot = 0
    world.bits = []; world.view = null; meadow(world); arrive([])
  }
  Object.assign(window, { game: { world, stage, herd, finds: () => finds, shelf: () => shelf, cursor: () => cursor, room: () => room, tool: () => tool, plain, inView, sharp: (on: boolean) => { stage.detail = on ? 2 : 0.25; stage.resize() } } })
}
