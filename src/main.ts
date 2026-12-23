import './style.css'
import { BLOCKS, id, isTreasure } from './blocks'
import { CREATURES } from './creatures'
import { Herd } from './herd'
import { listen } from './input'
import { Reveal } from './reveal'
import { read, unpack, write } from './save'
import { play, sound, wake } from './sound'
import { Stage } from './stage'
import { dug, hint, isNatural, open, stock, warmth, type Finds, type Prize } from './treasure'
import { meadow, OPEN, World, type Cell, type Hit } from './world'

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!
const $$ = <T extends HTMLElement>(sel: string) => [...document.querySelectorAll<T>(sel)]
const DIG = 0
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const world = new World()
const herd = new Herd(world, Math.random, calm)
const canvas = $<HTMLCanvasElement>('#world')
const stage = new Stage(canvas, world, herd)
const icons = stage.icons()

let slot = -1 // which child's world is open
let finds: Finds = { creatures: [], items: [], dry: 0 }
let tool = 1 // a block id, or DIG
let spin = 0 // extra quarter turns, remembered from the last piece turned
let cursor: { x: number; z: number } | null = null // keyboard only
let screen: 'picker' | 'world' | 'book' | 'reveal' = 'picker'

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

let pending = 0
function saveSoon() { clearTimeout(pending); pending = window.setTimeout(saveNow, 1200) }
function saveNow() {
  clearTimeout(pending)
  pending = 0
  if (slot < 0) return
  write(slot, world, { finds, out: herd.all.map((c) => c.kind), picture: stage.snapshot() })
}
addEventListener('pagehide', () => { if (pending) saveNow() })
document.addEventListener('visibilitychange', () => { if (document.hidden && pending) saveNow() })

// --- choosing a world ------------------------------------------------------

const cards = $$<HTMLButtonElement>('#picker button')
function showPicker() {
  if (slot >= 0) saveNow()
  slot = -1
  cards.forEach((card, i) => {
    const picture = read(i)?.picture
    card.querySelector('img')!.src = picture ?? icons.blocks[0]
    card.classList.toggle('new', !picture)
  })
  show('picker')
}
function enter(i: number) {
  slot = i
  const save = read(i)
  finds = { creatures: [], items: [], dry: 0 }
  herd.all = []
  let loaded = false
  if (save) try {
    unpack(save.cells, world.cells)
    unpack(save.meta, world.meta)
    world.cut = world.h - 1
    finds = save.finds
    loaded = true
  } catch { /* damaged save: start afresh below */ }
  if (!loaded) meadow(world, 1 + Math.floor(Math.random() * 1e6))
  stock(world, Math.random)
  if (loaded) save!.out.forEach((kind) => herd.add(kind, performance.now()))
  cursor = null
  spin = 0
  $('#layers').hidden = true
  $('#peel').ariaExpanded = 'false'
  stage.home()
  drawTray()
  pick(1)
  changed()
  show('world')
}
cards.forEach((card, i) => card.addEventListener('click', () => { play.tap(); enter(i) }))
$('#home').addEventListener('click', () => { play.tap(); showPicker() })

// --- tools -----------------------------------------------------------------

const tray = $('#blocks')
const dig = $<HTMLButtonElement>('#dig')
const tabs = $$<HTMLButtonElement>('#tabs button')
const TABS = [undefined, 'house', 'treasure'] as const
let tab: (typeof TABS)[number]
;[icons.blocks[id('Brick') - 1], icons.blocks[id('Door') - 1], icons.blocks[id('Chest') - 1]].forEach((src, i) => { tabs[i].querySelector('img')!.src = src })

const tools = new Map<number, HTMLButtonElement>()
const choices = () => BLOCKS.flatMap((b, i) => (!b.hidden && b.tab === tab && (tab !== 'treasure' || finds.items.includes(i + 1)) ? [i + 1] : []))

function drawTray() {
  tray.replaceChildren()
  tools.clear()
  for (const block of choices()) {
    const b = button(tray, BLOCKS[block - 1].name, icons.blocks[block - 1])
    b.addEventListener('click', () => { play.tap(); pick(block) })
    b.setAttribute('aria-pressed', String(block === tool))
    tools.set(block, b)
  }
  tray.scrollLeft = 0
  tabs[2].hidden = !finds.items.length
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
  if (tool !== DIG) { tab = BLOCKS[tool - 1].tab; if (!tools.has(tool)) drawTray() }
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
  showCursor()
}

// --- acting on the world ---------------------------------------------------

function refuse(c: Cell) { play.no(); stage.animate(c, 'shake') }

function digAt(c: Cell) {
  if (isTreasure(world.get(c.x, c.y, c.z))) return openFind(c)
  const natural = isNatural(world, c)
  const seen = exposedFinds()
  const block = world.dig(c)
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
const inView = (c: Cell) => {
  const p = stage.project({ x: c.x + 0.5, y: c.y + 0.5, z: c.z + 0.5 })
  const h = hit(p.x, p.y)
  return !!h && same(h, c)
}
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
    at = spots.find((s) => {
      world.set(s.x, s.y, s.z, kind)
      const good = inView(s)
      world.set(s.x, s.y, s.z, 0)
      return good
    }) ?? c
    world.set(at.x, at.y, at.z, kind)
  }
  play.spotted()
  stage.twinkle(at)
  stage.animate(at, 'pop')
}

/** Pieces with a front face the child, plus whatever turn they last chose. */
const facing = () => (stage.quarter + spin) % 4

function placeAt(c: Cell, against: Cell) {
  const def = BLOCKS[tool - 1]
  if (!world.place(c, tool, def.turns ? facing() : 0)) return refuse(against)
  play.place(tool)
  changed()
  stage.animate(c, 'pop')
  herd.near(c, performance.now())
}

/** Opens doors, and turns a piece that has a front. Returns false if there is nothing to do. */
function use(c: Cell, face: 'top' | 'side' | 'key') {
  const block = world.get(c.x, c.y, c.z)
  const def = block && BLOCKS[block - 1]
  if (!def || !def.turns) return false
  const meta = world.metaAt(c)
  if (def.shape === 'door' && face !== 'top') {
    world.setMeta(c, meta ^ OPEN)
    play.door(!(meta & OPEN))
  } else if (face === 'key' || (face === 'top' && tool === block)) {
    world.setMeta(c, (meta & ~3) | ((meta + 1) & 3))
    spin = ((meta & 3) + 1 - stage.quarter + 4) % 4
    play.turn()
  } else return false
  changed()
  stage.animate(c, 'pop')
  return true
}

function changed() { stage.rebuild(); showLayers(); saveSoon() }

function hit(x: number, y: number) {
  const ray = stage.ray(x, y)
  return world.raycast(ray.origin, ray.direction)
}
const beside = (h: Hit): Cell => ({ x: h.x + h.nx, y: h.y + h.ny, z: h.z + h.nz })

function critterAt(x: number, y: number, h: Hit | null) {
  const { origin: o, direction: d } = stage.ray(x, y)
  let limit = Infinity
  if (h) limit = h.nx ? (h.x + (h.nx > 0 ? 1 : 0) - o.x) / d.x : h.ny ? (h.y + (h.ny > 0 ? 1 : 0) - o.y) / d.y : (h.z + (h.nz > 0 ? 1 : 0) - o.z) / d.z
  return herd.pick(o, d, limit, performance.now())?.critter
}
function pet(kind: number) {
  const c = herd.all.find((o) => o.kind === kind)
  if (!c) return
  play.chirp(CREATURES[kind].voice)
  stage.twinkle({ ...c.at, y: c.at.y + 1 })
  herd.cheer(c, performance.now())
}

listen(canvas, stage, {
  tap(x, y, second) {
    if (screen !== 'world') return
    cursor = null
    stage.setFrame(null)
    const h = hit(x, y)
    const friend = critterAt(x, y, h)
    if (friend) return pet(friend.kind)
    if (!h) return
    if (isTreasure(world.get(h.x, h.y, h.z)) && world.exposed(h.x, h.y, h.z)) return openFind(h)
    if (tool === DIG || second) return digAt(h)
    if (!use(h, h.ny ? 'top' : 'side')) placeAt(beside(h), h)
  },
  hover(x, y) {
    if (screen !== 'world') return
    cursor = null
    const h = hit(x, y)
    const spot = h && (tool === DIG || isTreasure(world.shown(h.x, h.y, h.z)) ? h : beside(h))
    stage.setFrame(spot && world.inside(spot.x, spot.y, spot.z) && !critterAt(x, y, h) ? spot : null)
  },
  leave() { if (!cursor) stage.setFrame(null) },
})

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
  const prize = o.prize = open(o.kind, finds, Math.random)
  world.set(o.at.x, o.at.y, o.at.z, 0)
  world.setMeta(o.at, 0)
  stock(world, Math.random)
  if ('creature' in prize) herd.add(prize.creature, performance.now(), { ...o.at })
  saveNow()

  stage.reveal.open('creature' in prize ? stage.creature(prize.creature) : stage.piece(prize.item), prize.stars)
  o.ready = performance.now() + 1100
  curtain.dataset.stars = String(prize.stars)
  curtain.classList.add('open')
  const name = 'creature' in prize ? CREATURES[prize.creature].name : BLOCKS[prize.item - 1].name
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
    $('#book').classList.remove('hello')
    void $('#book').offsetWidth
    $('#book').classList.add('hello')
  } else { drawTray(); pick(prize.item) }
}

// --- the creature book -----------------------------------------------------

const pages = $('#pages')
function openBook() {
  play.tap()
  pages.replaceChildren()
  CREATURES.forEach((def, kind) => {
    const have = finds.creatures.includes(kind)
    const b = button(pages, have ? def.name : 'Not found yet', icons.creatures[kind])
    const stars = document.createElement('span')
    stars.className = 'stars'
    stars.innerHTML = STAR.repeat(def.stars)
    b.append(stars)
    b.className = have ? '' : 'unknown'
    b.disabled = !have
    const mark = () => b.setAttribute('aria-pressed', String(herd.all.some((c) => c.kind === kind)))
    if (have) mark()
    b.addEventListener('click', () => {
      play.chirp(def.voice)
      if (herd.all.some((c) => c.kind === kind)) herd.remove(kind)
      else herd.add(kind, performance.now())
      mark()
      saveSoon()
      stage.invalidate()
    })
  })
  show('book')
  $('#shut').focus({ preventScroll: true })
}
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.2 6.8.8-5 4.6 1.3 6.7-6-3.4-6 3.4 1.3-6.7-5-4.6 6.8-.8z"/></svg>'
$('#stars').innerHTML = STAR.repeat(3)
function shutBook() { play.tap(); show('world'); $('#shut').blur() }
$('#book').addEventListener('click', openBook)
$('#shut').addEventListener('click', shutBook)
$('#shelf').addEventListener('click', (e) => { if (e.target === e.currentTarget) shutBook() })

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

// --- view and sound ----------------------------------------------------------

$('#in').addEventListener('click', () => stage.zoom(1.3))
$('#out').addEventListener('click', () => stage.zoom(1 / 1.3))
$('#turn').addEventListener('click', () => { play.turn(); turn(1) })
function turn(q: number) { stage.setFrame(null); stage.turn(q); if (cursor) showCursor() }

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
  if (!cursor) cursor = { x: world.w >> 1, z: world.d >> 1 }
  else {
    const [dx, dz] = STEPS[(arrow - stage.quarter + 4) % 4]
    cursor.x = Math.min(world.w - 1, Math.max(0, cursor.x + dx))
    cursor.z = Math.min(world.d - 1, Math.max(0, cursor.z + dz))
  }
  showCursor()
}
function act(how: 'dig' | 'place' | 'use') {
  if (!cursor) return move(0)
  const { x, z } = cursor
  const c = { x, y: world.surface(x, z), z }
  if (isTreasure(world.shown(x, c.y, z))) return openFind(c)
  if (how === 'dig') digAt(c)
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
  d: () => pick(DIG), 0: () => pick(DIG), ',': () => step(-1), '.': () => step(1),
  t: () => { const open = tabs.filter((b) => !b.hidden); open[(open.findIndex((b) => b.ariaPressed === 'true') + 1) % open.length].click() },
  '+': () => stage.zoom(1.3), '=': () => stage.zoom(1.3), '-': () => stage.zoom(1 / 1.3),
  q: () => turn(-1), e: () => turn(1), c: openBook, h: showPicker, m: () => speaker.click(), l: () => $('#peel').click(),
  PageUp: layerUp, PageDown: layerDown, ']': layerUp, '[': layerDown,
}
for (let i = 1; i <= 9; i++) KEYS[i] = () => { const block = choices()[i - 1]; if (block) pick(block) }

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (screen === 'book' && e.key === 'Escape') return shutBook()
  if (screen !== 'world') return // the other screens are plain buttons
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
  if (document.hidden || screen === 'picker') return
  const now = performance.now()
  if (screen === 'world' && now > nextHint) {
    nextHint = now + 3200
    const c = hint(world, Math.random)
    if (c && c.y <= world.cut) stage.twinkle(c)
  }
  if (herd.all.some((c) => c.length || now >= c.next || !world.standable(c.at.x, c.at.y, c.at.z))) stage.invalidate()
}, 200)

new ResizeObserver(() => stage.resize()).observe(canvas)
showPicker()

if (import.meta.env.DEV) {
  const plain = () => { enter(0); meadow(world); finds = { creatures: [], items: [], dry: 0 }; herd.all = []; stock(world, Math.random); changed() }
  Object.assign(window, { game: { world, stage, herd, finds: () => finds, plain, sharp: (on: boolean) => { stage.detail = on ? 2 : 0.25; stage.resize() } } })
}
