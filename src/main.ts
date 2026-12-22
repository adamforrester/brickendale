import './style.css'
import { BLOCKS } from './blocks'
import { listen } from './input'
import { Stage } from './stage'
import { meadow, type Cell, type Hit } from './world'

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!
const DIG = 0

const world = meadow()
const canvas = $<HTMLCanvasElement>('#world')
const stage = new Stage(canvas, world)

let tool = 1 // a block id, or DIG
let cursor: { x: number; z: number } | null = null // keyboard only

// --- tools -----------------------------------------------------------------

const icons = stage.icons()
const tray = $('#blocks')
const dig = $<HTMLButtonElement>('#dig')
const buttons: HTMLButtonElement[] = [dig]
BLOCKS.forEach((block, i) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.ariaLabel = block.name
  const img = new Image()
  img.src = icons[i]
  img.alt = ''
  img.draggable = false
  b.append(img)
  tray.append(b)
  buttons.push(b)
})
function pick(next: number) {
  tool = next
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === tool)))
  if (tool !== DIG) {
    const b = buttons[tool], left = b.offsetLeft - tray.offsetLeft
    if (left < tray.scrollLeft || left + b.offsetWidth > tray.scrollLeft + tray.clientWidth) {
      tray.scrollTo({ left: left - tray.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' })
    }
  }
  showCursor()
}
buttons.forEach((b, i) => b.addEventListener('click', () => pick(i)))

// --- acting on the world ---------------------------------------------------

function refuse(c: Cell) { stage.animate(c, 'shake') }

function digAt(c: Cell) {
  const block = world.dig(c)
  if (!block) return refuse(c)
  stage.burst(c, block)
  changed()
}

function placeAt(c: Cell, against: Cell) {
  if (!world.place(c, tool)) return refuse(against)
  changed()
  stage.animate(c, 'pop')
}

function changed() { stage.rebuild(); showLayers() }

function hit(x: number, y: number) {
  const ray = stage.ray(x, y)
  return world.raycast(ray.origin, ray.direction)
}
const beside = (h: Hit): Cell => ({ x: h.x + h.nx, y: h.y + h.ny, z: h.z + h.nz })

listen(canvas, stage, {
  tap(x, y, second) {
    cursor = null
    stage.setFrame(null)
    const h = hit(x, y)
    if (!h) return
    if (tool === DIG || second) digAt(h)
    else placeAt(beside(h), h)
  },
  hover(x, y) {
    cursor = null
    const h = hit(x, y)
    const spot = h && (tool === DIG ? h : beside(h))
    stage.setFrame(spot && world.inside(spot.x, spot.y, spot.z) ? spot : null)
  },
  leave() { if (!cursor) stage.setFrame(null) },
})

// --- layers ----------------------------------------------------------------

const gauge = $('#gauge')
const rows = Array.from({ length: world.h }, () => gauge.appendChild(document.createElement('i'))).reverse()

function showLayers() {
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
const layerUp = () => layer(() => world.layerUp())
const layerDown = () => layer(() => world.layerDown())
$('#up').addEventListener('click', layerUp)
$('#down').addEventListener('click', layerDown)

const slide = (e: PointerEvent) => {
  const r = gauge.getBoundingClientRect()
  const y = Math.floor((1 - (e.clientY - r.top) / r.height) * world.h)
  layer(() => world.setCut(Math.max(0, y)))
}
gauge.addEventListener('pointerdown', (e) => { gauge.setPointerCapture(e.pointerId); slide(e) })
gauge.addEventListener('pointermove', (e) => { if (gauge.hasPointerCapture(e.pointerId)) slide(e) })

// --- view ------------------------------------------------------------------

$('#in').addEventListener('click', () => stage.zoom(1.3))
$('#out').addEventListener('click', () => stage.zoom(1 / 1.3))
$('#turn').addEventListener('click', () => turn(1))
function turn(q: number) { stage.setFrame(null); stage.turn(q); if (cursor) showCursor() }

// --- keyboard --------------------------------------------------------------

/** The keyboard cursor sits on top of a column: where the next block goes, or the one to dig. */
function cursorCell(): Cell | null {
  if (!cursor) return null
  const y = Math.max(0, world.surface(cursor.x, cursor.z))
  return { ...cursor, y: tool === DIG ? y : Math.min(world.h - 1, world.surface(cursor.x, cursor.z) + 1) }
}
function showCursor() {
  const c = cursorCell()
  if (!c) return
  stage.setFrame(c)
  stage.reveal(c)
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
function act(digging: boolean) {
  if (!cursor) return move(0)
  const { x, z } = cursor
  const y = world.surface(x, z)
  if (digging) digAt({ x, y, z })
  else placeAt({ x, y: y + 1, z }, { x, y, z })
  showCursor()
}

const KEYS: Record<string, () => void> = {
  Backspace: () => act(true), Delete: () => act(true), x: () => act(true),
  d: () => pick(DIG), 0: () => pick(DIG),
  ',': () => pick((tool + BLOCKS.length) % (BLOCKS.length + 1)), '.': () => pick((tool + 1) % (BLOCKS.length + 1)),
  '+': () => stage.zoom(1.3), '=': () => stage.zoom(1.3), '-': () => stage.zoom(1 / 1.3),
  q: () => turn(-1), e: () => turn(1),
  PageUp: layerUp, PageDown: layerDown, ']': layerUp, '[': layerDown,
}
for (let i = 1; i <= 9; i++) KEYS[i] = () => pick(i)

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key in ARROWS) {
    if (document.activeElement === gauge && e.key === 'ArrowUp') layerUp()
    else if (document.activeElement === gauge && e.key === 'ArrowDown') layerDown()
    else move(ARROWS[e.key])
  } else if (e.key === ' ' || e.key === 'Enter') {
    if (document.activeElement instanceof HTMLButtonElement) return // let the button have it
    if (!e.repeat) act(tool === DIG)
  } else {
    const run = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]
    if (!run) return
    run()
  }
  e.preventDefault()
})
// After a click or tap, give Space and Enter back to the world. Tab focus is left alone.
document.addEventListener('click', (e) => {
  if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
})

new ResizeObserver(() => stage.resize()).observe(canvas)
pick(1)
stage.rebuild()
showLayers()

if (import.meta.env.DEV) Object.assign(window, { game: { world, stage } })
