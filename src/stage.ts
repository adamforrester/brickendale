import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BLOCKS, id, isCube, isTreasure } from './blocks'
import { CREATURES } from './creatures'
import type { Critter, Herd } from './herd'
import { LITTLE, place, wallOf } from './little'
import { SHAPES } from './models'
import { clothing, creatureIn, personIn, type Pose } from './people'
import type { Reveal } from './reveal'
import type { Room } from './rooms'
import { swingAngle, bounce } from './toys'
import { TRINKETS } from './trinkets'
import { PERSON, RARE, RARE_FROM, type Look } from './wear'
import { OPEN, type Bit, type Cell, type World } from './world'

const TILT = Math.atan(1 / Math.SQRT2) // true isometric
const MAX_PPU = 120
const CRUMBS = 90

interface Anim { kind: 'pop' | 'shake'; start: number }
const GLOWS: Record<string, [number, number]> = { lamp: [0.74, 2.6], star: [0.64, 2.8], window: [0.5, 1.5], magic: [0.7, 1.3] }
interface Crumb { p: THREE.Vector3; v: THREE.Vector3; start: number; size: number; block: number; fall: number; life: number }
interface Slot { shape: string | null /* null is a plain block */; slot: number; turn: number; lift: number }

/** Lambert material whose colours and patterns are drawn per block in the shader, so they stay crisp at any zoom. */
function blockMaterial() {
  const material = new THREE.MeshLambertMaterial()
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aTop; attribute vec3 aBody; attribute vec2 aInfo;
        varying vec3 vTop; varying vec3 vBody; varying vec2 vInfo; varying vec3 vP; varying vec3 vN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTop = aTop; vBody = aBody; vInfo = aInfo; vP = position; vN = normal;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTop; varying vec3 vBody; varying vec2 vInfo; varying vec3 vP; varying vec3 vN;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 4375.85); }
        float line(float v, float w) { float d = abs(fract(v + 0.5) - 0.5); float f = fwidth(v); return 1.0 - smoothstep(w, w + f, d); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 n = abs(vN);
          bool cap = vN.y > 0.6;
          vec2 uv = cap ? vP.xz : (n.x > n.z ? vP.zy : vP.xy);
          uv += 0.5;
          int kind = int(vInfo.x + 0.5);
          float seed = vInfo.y;
          vec3 c = cap ? vTop : vBody;
          if (kind == 1) {
            float edge = 0.70 + 0.07 * sin(uv.x * 12.566) + 0.03 * sin(uv.x * 25.13 + 1.0);
            if (!cap) {
              float f = fwidth(uv.y);
              c = mix(vBody, vTop, smoothstep(edge - f, edge + f, uv.y));
              c *= 1.0 - 0.13 * smoothstep(edge - 0.09, edge - 0.09 + f, uv.y) * (1.0 - smoothstep(edge - f, edge, uv.y));
            }
          } else if (kind == 2) {
            vec2 g = uv * 5.0; vec2 k = floor(g);
            float r = h2(k + floor(seed * 40.0));
            vec2 q = abs(fract(g) - 0.5);
            c *= 1.0 - 0.10 * step(0.80, r) * step(max(q.x, q.y), 0.34);
          } else if (kind == 3) {
            c *= 1.0 - 0.24 * line(uv.y * 3.0, 0.045);
            c *= 1.0 - 0.05 * step(0.5, h2(vec2(floor(uv.y * 3.0), floor(seed * 40.0))));
          } else if (kind == 4) {
            if (cap) c *= 1.0 - 0.22 * line(length(uv - 0.5) * 5.0, 0.13);
            else c *= 1.0 - 0.18 * line(uv.x * 4.0 + 0.06 * sin(uv.y * 9.0), 0.12);
          } else if (kind == 5) {
            vec2 g = uv * 3.0; vec2 k = floor(g);
            vec2 q = fract(g) - 0.5 - 0.3 * (vec2(h2(k + seed), h2(k + seed + 7.0)) - 0.5);
            float f = fwidth(g.x);
            c *= 1.0 + 0.22 * (1.0 - smoothstep(0.26 - f, 0.26 + f, length(q)));
          } else if (kind == 6) {
            float row = floor(uv.y * 4.0);
            float m = max(line(uv.y * 4.0, 0.06), line(uv.x * 2.0 + 0.5 * mod(row, 2.0), 0.035));
            c = mix(c, vec3(0.90, 0.72, 0.62), m * 0.75);
          } else if (kind == 7) {
            vec2 q = uv - 0.5;
            float facet = step(abs(q.x), abs(q.y)) * 0.12 + step(0.0, q.x + q.y) * 0.10;
            c = max(abs(q.x), abs(q.y)) < 0.33 ? mix(c, vec3(1.0), 0.12 + facet * 2.0) : c * (0.88 + facet);
          } else if (kind == 8) {
            float t = cap ? (uv.x + uv.y) * 0.5 : uv.y;
            float band = floor(clamp(t, 0.0, 0.999) * 6.0) / 6.0;
            c = pow(0.62 + 0.38 * cos(6.283 * (band + vec3(0.0, 0.67, 0.33))), vec3(1.6));
          }
          diffuseColor.rgb = c * (0.985 + 0.03 * seed);
        }`)
  }
  return material
}

class BlockMesh extends THREE.InstancedMesh {
  declare geometry: THREE.BufferGeometry
  constructor(source: THREE.BufferGeometry, material: THREE.Material, capacity: number) {
    const geometry = source.clone()
    for (const [name, size] of [['aTop', 3], ['aBody', 3], ['aInfo', 2]] as const) {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size)
      attribute.setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute(name, attribute)
    }
    super(geometry, material, capacity)
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.frustumCulled = false
    this.count = 0
  }
  paint(slot: number, block: number, seed: number) {
    const def = BLOCKS[block - 1]
    const a = this.geometry.attributes
    a.aTop.setXYZ(slot, ...rgb(def.top)); a.aBody.setXYZ(slot, ...rgb(def.body))
    a.aInfo.setXY(slot, def.pattern, seed)
  }
  /** Sends only the blocks in use: the arrays have room for a completely full world. */
  upload() {
    for (const a of [this.instanceMatrix, ...['aTop', 'aBody', 'aInfo'].map((name) => this.geometry.attributes[name] as THREE.InstancedBufferAttribute)]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.count * a.itemSize)
      a.needsUpdate = true
    }
  }
}

const cache = new Map<number, [number, number, number]>()
function rgb(hex: number) {
  let c = cache.get(hex)
  if (!c) cache.set(hex, c = new THREE.Color(hex).toArray() as [number, number, number])
  return c
}

/** Little things are named by kind and look, as in '3:1'. */
const model = (shape: string) => {
  const [k, look] = shape.split(':').map(Number)
  return look === undefined ? SHAPES[shape]() : TRINKETS[LITTLE[k].name](look)
}

/** How a piece looks on its own, for a button: a lone post doesn't look like a fence, and a toy needs its moving part. */
const picture = (shape: string) => shape === 'fence' ? SHAPES.fencePicture() : `${shape}Move` in SHAPES ? mergeGeometries([SHAPES[shape](), SHAPES[`${shape}Move`]()]) : SHAPES[shape]()

/** One instanced mesh per furniture shape, made when first needed and grown as a child builds. */
class Furniture {
  private meshes = new Map<string, THREE.InstancedMesh>()
  constructor(private scene: THREE.Scene, private material: THREE.Material) {}
  begin() { for (const mesh of this.meshes.values()) mesh.count = 0 }
  add(shape: string, matrix: THREE.Matrix4) {
    let mesh = this.meshes.get(shape)
    if (!mesh || mesh.count === mesh.instanceMatrix.count) {
      const next = new THREE.InstancedMesh(mesh?.geometry ?? model(shape), this.material, mesh ? mesh.count * 2 : 64)
      next.castShadow = next.receiveShadow = true
      next.frustumCulled = false
      next.count = 0
      if (mesh) {
        next.instanceMatrix.array.set(mesh.instanceMatrix.array)
        next.count = mesh.count
        this.scene.remove(mesh)
        mesh.dispose()
      }
      this.scene.add(next)
      this.meshes.set(shape, mesh = next)
    }
    mesh.setMatrixAt(mesh.count, matrix)
    return mesh.count++
  }
  get(shape: string) { return this.meshes.get(shape)! }
  finish() { for (const mesh of this.meshes.values()) mesh.instanceMatrix.needsUpdate = true }
}

function frameGeometry(t: number) {
  const s = 1.04, parts: THREE.BufferGeometry[] = []
  for (const a of [-s / 2, s / 2]) for (const b of [-s / 2, s / 2]) {
    parts.push(new THREE.BoxGeometry(s + t, t, t).translate(0, a, b))
    parts.push(new THREE.BoxGeometry(t, s + t, t).translate(a, 0, b))
    parts.push(new THREE.BoxGeometry(t, t, s + t).translate(a, b, 0))
  }
  return mergeGeometries(parts)
}

export class Stage {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400)
  private sun = new THREE.DirectionalLight(0xfff3dc, 2.5)
  private blocks: BlockMesh
  private crumbMesh: BlockMesh
  private frame = new THREE.Group()
  private box: THREE.BufferGeometry
  private material = blockMaterial()
  private paint = new THREE.MeshLambertMaterial({ vertexColors: true })
  private furniture = new Furniture(this.scene, this.paint)
  private critters = new Map<number, { body: THREE.Mesh; shade: THREE.Mesh; poses: Record<Pose, THREE.BufferGeometry> }>()
  private solid: Uint8Array
  private sky = new THREE.HemisphereLight(0xffffff, 0xd8b48a, 1.75)
  private glow: THREE.InstancedMesh
  private table: THREE.Mesh
  private dark = 0 // 0 is day, 1 is night
  night = false
  reveal: Reveal | null = null
  /** The room being shown, if the child has gone inside. */
  room: Room | null = null
  detail = 2 // most device pixels per CSS pixel

  private target: THREE.Vector3
  private glide: THREE.Vector3 | null = null
  private yaw = Math.PI / 4
  private yawGoal = Math.PI / 4
  private lit = '' // where the shadows were last drawn for
  private ppu = 30 // screen pixels per world unit
  private width = 1
  private height = 1

  private slots = new Map<number, Slot>()
  private parts = new Map<number, { shape: string; slot: number; at: Cell; turn: number }>() // the moving parts of toys
  private moved = new Set<number>()
  private anims = new Map<number, Anim>()
  private crumbs: Crumb[] = []
  private queued = false
  private last = 0
  private calm = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(private canvas: HTMLCanvasElement, private world: World, private herd: Herd) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.autoUpdate = false // redrawn only when blocks or the light move
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    this.solid = new Uint8Array(world.cells.length)
    this.box = new RoundedBoxGeometry(1, 1, 1, 1, 0.075)
    this.blocks = new BlockMesh(this.box, this.material, world.cells.length)
    this.blocks.castShadow = this.blocks.receiveShadow = true
    this.crumbMesh = new BlockMesh(this.box, this.material, CRUMBS)
    this.scene.add(this.blocks, this.crumbMesh, this.sky)

    // Lamps and windows glow at night: soft discs facing the camera, cheaper than real lights.
    this.glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { power: { value: 0 } },
      vertexShader: `varying vec2 v; void main() { v = uv - 0.5; vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float size = length(instanceMatrix[0].xyz); c.xy += position.xy * size; c.z += 1.2; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `varying vec2 v; uniform float power; void main() { float k = max(0.0, 1.0 - length(v) * 2.0); gl_FragColor = vec4(1.0, 0.68, 0.26, k * k * power); }`,
    }), 400)
    this.glow.frustumCulled = false
    this.glow.count = 0
    this.scene.add(this.glow)

    this.target = new THREE.Vector3(world.w / 2, 5, world.d / 2)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.normalBias = 0.04
    this.sun.shadow.bias = -0.0004
    Object.assign(this.sun.shadow.camera, { near: 1, far: 170 })
    this.scene.add(this.sun, this.sun.target)

    const table = this.table = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.ShadowMaterial({ color: 0x7a3d10, opacity: 0.2 }))
    table.rotation.x = -Math.PI / 2
    table.receiveShadow = true
    this.scene.add(table)

    CREATURES.forEach((_, kind) => this.dress(kind))

    const frame = frameGeometry(0.07)
    const solid = new THREE.Mesh(frame, new THREE.MeshBasicMaterial({ color: 0xffffff }))
    const behind = new THREE.Mesh(frame, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthFunc: THREE.GreaterDepth, depthWrite: false }))
    // A dark rim, so the ring shows on snow and white blocks as well as on grass.
    const rim = new THREE.Mesh(frameGeometry(0.15), new THREE.MeshBasicMaterial({ color: 0x6b4423, side: THREE.BackSide }))
    this.frame.add(rim, solid, behind)
    this.frame.visible = false
    this.scene.add(this.frame)

    canvas.addEventListener('webglcontextrestored', () => this.invalidate())
  }

  private disc = new THREE.CircleGeometry(0.3, 20).rotateX(-Math.PI / 2)
  private dim = new THREE.MeshBasicMaterial({ color: 0x2a3a10, transparent: true, opacity: 0.22, depthWrite: false })
  /** Makes a creature or person, or changes what they look like. */
  dress(kind: number, look?: Look) {
    const make = (pose: Pose) => kind >= PERSON ? personIn(look ?? {}, pose) : creatureIn(CREATURES[kind].name, look, pose === 'lie' || pose === 'doze')
    const stand = make('stand'), doze = make('doze')
    const poses = { stand, doze, sit: kind >= PERSON ? make('sit') : stand, lie: kind >= PERSON ? make('lie') : doze }
    const old = this.critters.get(kind)
    if (old) {
      new Set(Object.values(old.poses)).forEach((g) => g.dispose())
      old.poses = poses
      old.body.geometry = stand
      return
    }
    const body = new THREE.Mesh(stand, this.paint), shade = new THREE.Mesh(this.disc, this.dim)
    body.receiveShadow = true
    body.visible = shade.visible = false
    this.scene.add(body, shade)
    this.critters.set(kind, { body, shade, poses })
  }

  /** Pictures of characters, for the book and the maker. `turn` is in quarter turns; `close` shows just the head. */
  portraits(list: { kind: number; look?: Look; turn?: number; close?: boolean }[], size: number) {
    const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff3dc, 2.5)
    sun.position.set(-0.45, 1.5, 1.6)
    scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xd8b48a, 1.75))
    const camera = new THREE.OrthographicCamera(-0.86, 0.86, 0.86, -0.86, 0.1, 20)
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(size, size, false)
    const out = list.map(({ kind, look, turn = 0, close }) => {
      const person = kind >= PERSON
      const mesh = new THREE.Mesh(person ? personIn(look ?? {}) : creatureIn(CREATURES[kind].name, look), this.paint)
      mesh.rotation.y = turn * Math.PI / 2
      const tall = [3, 6, 9, 10, 11].includes(look?.hat ?? 0) || look?.back === 3
      const middle = person ? (close ? 0.74 : tall ? 0.66 : 0.51) : tall ? 0.66 : 0.52
      camera.position.set(1.7, middle + 1.1, 5)
      camera.lookAt(0, middle, 0)
      camera.zoom = person && close ? 1.6 : tall ? 1.08 : 1.38
      camera.updateProjectionMatrix()
      scene.add(mesh)
      this.renderer.render(scene, camera)
      scene.remove(mesh)
      mesh.geometry.dispose()
      return this.canvas.toDataURL()
    })
    this.resize()
    return out
  }

  /** A lone block, piece of furniture or find, standing on the origin. */
  piece(block: number): THREE.Object3D {
    if (block >= RARE_FROM) return new THREE.Mesh(clothing(RARE[block - RARE_FROM].slot, RARE[block - RARE_FROM].n), this.paint)
    const def = BLOCKS[block - 1]
    if (def.shape) return new THREE.Mesh(picture(def.shape), this.paint)
    const mesh = new BlockMesh(this.box, this.material, 1)
    mesh.count = 1
    mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0.5, 0))
    mesh.paint(0, block, 0.5)
    mesh.upload()
    return mesh
  }
  creature(kind: number): THREE.Object3D { return new THREE.Mesh(this.critters.get(kind)!.poses.stand, this.paint) }

  /** Draws the pictures for the tray and the creature book from the real models, so they always match. */
  icons(size = 144) {
    const scene = new THREE.Scene()
    const sun = new THREE.DirectionalLight(0xfff3dc, 2.5)
    sun.position.set(-0.45, 1.5, 0.8)
    scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xd8b48a, 1.75))
    const camera = new THREE.OrthographicCamera(-0.86, 0.86, 0.86, -0.86, 0.1, 20)
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(size, size, false)
    const shoot = (thing: THREE.Object3D, eye: number[], zoom: number, middle = 0.5) => {
      camera.position.set(eye[0], eye[1] + middle - 0.5, eye[2])
      camera.lookAt(0, middle, 0)
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      scene.add(thing)
      this.renderer.render(scene, camera)
      scene.remove(thing)
      return this.canvas.toDataURL()
    }
    return {
      blocks: BLOCKS.map((_, i) => shoot(this.piece(i + 1), [4, 4.5, 4], TALL[BLOCKS[i].shape!] ?? 1, BLOCKS[i].shape! in TALL ? 0.7 : 0.5)),
      /** Pieces with a front, seen from each of the four sides. */
      turned: BLOCKS.map((def, i) => def.turns ? [0, 1, 2, 3].map((turn) => {
        const piece = this.piece(i + 1)
        piece.rotation.y = turn * Math.PI / 2
        return shoot(piece, [4, 4.5, 4], TALL[def.shape!] ?? 0.95, def.shape! in TALL ? 0.7 : 0.5)
      }) : []),
      creatures: CREATURES.map((_, i) => shoot(this.creature(i), [2.2, 2.2, 5], 1.35)),
      little: LITTLE.map((def, k) => {
        const thing = new THREE.Mesh(model(`${k}:0`), this.paint), flat = def.sort === 'wall'
        if (def.sort === 'small') thing.scale.setScalar(2.9)
        if (flat) { thing.scale.setScalar(2.6); thing.position.y = 0.5 }
        if (def.sort === 'rug') thing.position.y = 0.4
        return shoot(thing, flat ? [1.6, 1.4, 5] : [2.6, 3, 4], def.sort === 'small' ? 1.05 : 1.2)
      }),
    }
  }

  /** A picture of a tiny world with a clear background, for a button. */
  diorama(world: World, size = 380) {
    const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff3dc, 2.5)
    sun.position.set(-0.45, 1.5, 0.8)
    scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xd8b48a, 1.75))
    for (let x = 0; x < world.w; x++) for (let y = 0; y < world.h; y++) for (let z = 0; z < world.d; z++) {
      const block = world.get(x, y, z)
      if (!block) continue
      const piece = this.piece(block)
      piece.position.add(new THREE.Vector3(x - world.w / 2 + 0.5, y, z - world.d / 2 + 0.5))
      scene.add(piece)
    }
    const camera = new THREE.OrthographicCamera(-4.3, 4.3, 4.3, -4.3, 0.1, 60)
    camera.zoom = 5 / world.w
    camera.updateProjectionMatrix()
    camera.position.set(20, 19.2, 20)
    camera.lookAt(0, 2.6, 0)
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(size, size, false)
    this.renderer.render(scene, camera)
    return this.canvas.toDataURL()
  }

  /** A small picture of the world for the world picker. */
  snapshot(backdrop: string, at: Cell | null) {
    const w = 360, h = 270, keep = { target: this.target.clone(), ppu: this.ppu, yaw: this.yaw, dark: this.dark, width: this.width, height: this.height, frame: this.frame.visible }
    this.width = w; this.height = h; this.ppu = this.world.w > 24 ? (at ? 11 : 5.2) : 9.4; this.yaw = Math.PI / 4; this.dark = 0
    if (at && this.world.w > 24) this.target.set(at.x + 0.5, at.y, at.z + 0.5)
    else this.target.set(this.world.w / 2, 4, this.world.d / 2)
    this.frame.visible = false
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(w, h, false)
    this.render(false)
    const flat = document.createElement('canvas')
    flat.width = w; flat.height = h
    const pen = flat.getContext('2d')!
    pen.fillStyle = backdrop
    pen.fillRect(0, 0, w, h)
    pen.drawImage(this.canvas, 0, 0)
    this.width = keep.width; this.height = keep.height; this.ppu = keep.ppu; this.yaw = keep.yaw; this.dark = keep.dark
    this.target.copy(keep.target)
    this.frame.visible = keep.frame
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.detail))
    this.renderer.setSize(this.width, this.height, false)
    this.render(true)
    return flat.toDataURL('image/jpeg', 0.8)
  }

  /** A photograph of exactly what is on screen, without the buttons: a big one, and a little one for the album. */
  photo([inner, outer]: string[]) {
    const framed = this.frame.visible, { width: w, height: h } = this
    this.frame.visible = false
    this.renderer.setPixelRatio(1600 / Math.max(w, h))
    this.renderer.setSize(w, h, false)
    this.render(false)
    const print = (long: number, quality: number) => {
      const flat = document.createElement('canvas'), pen = flat.getContext('2d')!, k = long / Math.max(w, h)
      flat.width = Math.round(w * k); flat.height = Math.round(h * k)
      const light = pen.createRadialGradient(flat.width / 2, flat.height * 0.42, 0, flat.width / 2, flat.height * 0.42, long * 0.6)
      light.addColorStop(0, inner); light.addColorStop(1, outer)
      pen.fillStyle = light
      pen.fillRect(0, 0, flat.width, flat.height)
      pen.drawImage(this.canvas, 0, 0, flat.width, flat.height)
      return flat.toDataURL('image/jpeg', quality)
    }
    const out = { full: print(1600, 0.88), small: print(260, 0.75) }
    this.frame.visible = framed
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.detail))
    this.renderer.setSize(w, h, false)
    this.render(true)
    return out
  }
  /** Which way somebody faces to look at the child. */
  get towards() { return this.yaw }

  /** Back to the starting view, for opening a world, looking at wherever they built last. */
  home(at: Cell | null = null) {
    this.room = null
    this.table.visible = true
    this.target.set(this.world.w / 2, 5, this.world.d / 2)
    if (at && this.world.w > 24) this.target.set(at.x + 0.5, at.y, at.z + 0.5)
    this.zoomGoal = 0
    this.yaw = this.yawGoal = Math.PI / 4
    this.glide = null
    this.ppu = this.startZoom()
    this.anims.clear()
    this.crumbs = []
    this.dark = this.night ? 1 : 0
    this.setFrame(null)
  }

  resize() {
    const first = this.width === 1, was = this.width + this.height / 1e5
    this.width = Math.max(1, this.canvas.clientWidth)
    this.height = Math.max(1, this.canvas.clientHeight)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.detail))
    this.renderer.setSize(this.width, this.height, false)
    this.ppu = first ? this.startZoom() : this.clampZoom(this.ppu)
    if (this.room && was !== this.width + this.height / 1e5) this.enter(this.room, this.room.middle) // turned the iPad round
    this.invalidate()
  }

  /** Zoom that just fits the whole world on screen. */
  private fitAll() {
    const across = (this.world.w + this.world.d) * Math.SQRT1_2
    return Math.min(this.width / (across + 3), this.height / (across * 0.577 + 11.4))
  }
  private startZoom() { return Math.max(30, Math.min(this.width / 37, this.height / 31)) }
  private clampZoom(ppu: number) {
    if (this.room) { const fit = this.fitRoom(); return Math.min(Math.max(240, fit), Math.max(fit * 0.85, ppu)) }
    return Math.min(MAX_PPU, Math.max(Math.min(this.fitAll(), 30), ppu))
  }

  /** Zoom that fits the room between the side buttons and above the tray. */
  private fitRoom() {
    const { size, tall } = this.room!, across = (size.x + size.z) * Math.SQRT1_2
    const wide = this.width > 700 ? 210 : this.width > this.height ? 150 : 20
    return Math.min(170, (this.width - wide) / (across + 1.6), (this.height - Math.min(170, this.height * 0.34)) / (across * 0.577 + tall * 0.82 + 1.9))
  }
  /** Flies into a room, or back out to look at a place from outside. */
  enter(room: Room | null, from: Cell) {
    this.room = room
    this.setFrame(null)
    this.table.visible = !room
    this.anims.clear()
    if (!room) return this.fly(from)
    const { middle, tall } = room
    this.zoomGoal = this.fitRoom()
    // The tray hides the bottom of the screen, so the room sits a little higher.
    this.glide = new THREE.Vector3(middle.x, middle.y + tall / 2 - (this.width < this.height && this.width < 600 ? 0 : Math.min(62, this.height * 0.12)) / this.zoomGoal / Math.cos(TILT), middle.z)
    if (this.calm.matches) { this.target.copy(this.glide); this.ppu = this.zoomGoal; this.glide = null; this.zoomGoal = 0 }
    this.invalidate()
  }
  private zoomGoal = 0
  /** Glides to a place at a comfortable zoom, or out to see everything. */
  fly(to: Cell | null) {
    this.glide = to ? new THREE.Vector3(to.x + 0.5, to.y, to.z + 0.5) : new THREE.Vector3(this.world.w / 2, 5, this.world.d / 2)
    this.zoomGoal = to ? Math.max(this.startZoom(), 38) : this.clampZoom(this.fitAll())
    if (this.calm.matches) { this.target.copy(this.glide); this.ppu = this.zoomGoal; this.glide = null; this.zoomGoal = 0 }
    this.invalidate()
  }
  /** Zoomed out further than a comfortable building view? */
  get scale() { return this.ppu }
  get far() { return this.ppu < this.startZoom() * 0.75 }
  get focus(): Cell { return { x: this.target.x, y: this.target.y, z: this.target.z } }
  /** Is a cell comfortably on screen? */
  sees(c: Cell) {
    const s = this.project({ x: c.x + 0.5, y: c.y + 0.5, z: c.z + 0.5 })
    return s.x > 40 && s.x < this.width - 40 && s.y > 40 && s.y < this.height - 110
  }

  /** Rebuilds the visible blocks. Fully buried ones are skipped. */
  rebuild() {
    const { world: w } = this
    const m = new THREE.Matrix4()
    this.slots.clear()
    this.parts.clear()
    this.furniture.begin()
    let n = 0, lit = 0
    // A solid block is one that hides whatever is behind it. Worked out once, because buried() asks 26 times per block.
    w.cells.forEach((block, i) => {
      const y = Math.floor(i / (w.w * w.d))
      this.solid[i] = block && y <= w.cut && (!w.view || w.view[i]) && (isCube(block) || (isTreasure(block) && isCube(w.shown(i % w.w, y, Math.floor(i / w.w) % w.d)))) ? 1 : 0
    })
    for (let y = 0; y <= w.cut; y++) for (let z = 0; z < w.d; z++) for (let x = 0; x < w.w; x++) {
      if (!w.visible(x, y, z)) continue
      const block = w.shown(x, y, z), at = { x, y, z }, def = BLOCKS[block - 1]
      if (def.shape) {
        const meta = w.metaAt(at), turn = meta & 3
        const shape = def.shape === 'door' && meta & OPEN ? 'doorOpen' : def.shape
        const slot = this.furniture.add(shape, m.makeRotationY(turn * Math.PI / 2).setPosition(x + 0.5, y, z + 0.5))
        this.slots.set(w.index(x, y, z), { shape, slot, turn, lift: 0 })
        if (def.toy && `${shape}Move` in SHAPES) this.parts.set(w.index(x, y, z), { shape: `${shape}Move`, slot: this.furniture.add(`${shape}Move`, m), at, turn })
        const glow = GLOWS[def.shape]
        if (glow && lit < 400) this.glow.setMatrixAt(lit++, m.makeScale(glow[1], glow[1], glow[1]).setPosition(x + 0.5, y + glow[0], z + 0.5))
        if (shape === 'fence') FENCE.forEach(([dx, dz], i) => {
          const next = w.get(x + dx, y, z + dz)
          if (next && (isCube(next) || ['fence', 'door'].includes(BLOCKS[next - 1].shape!))) {
            this.furniture.add('fenceArm', m.makeRotationY(i * Math.PI / 2).setPosition(x + 0.5, y, z + 0.5))
          }
        })
        continue
      }
      if (this.buried(x, y, z)) continue
      this.blocks.setMatrixAt(n, m.makeTranslation(x + 0.5, y + 0.5, z + 0.5))
      this.blocks.paint(n, block, seedOf(x, y, z))
      this.slots.set(w.index(x, y, z), { shape: null, slot: n++, turn: 0, lift: 0.5 })
    }
    for (const b of w.bits) {
      const { name, sort } = LITTLE[b.k], p = place(w, b)
      if (!w.seen(b) || (w.view && sort === 'wall' && !w.seen(wallOf(b)))) continue
      this.furniture.add(`${b.k}:${b.v}`, m.makeRotationY(b.t * Math.PI / 2).setPosition(p.x, p.y, p.z))
      if (name === 'Little lamp' && lit < 400) this.glow.setMatrixAt(lit++, m.makeScale(1.7, 1.7, 1.7).setPosition(p.x, p.y + 0.29, p.z))
    }
    this.blocks.count = n
    this.blocks.upload()
    this.moved = new Set(this.parts.keys()) // so any toy in motion is drawn where it should be
    this.furniture.finish()
    this.glow.count = lit
    this.glow.instanceMatrix.needsUpdate = true
    this.renderer.shadowMap.needsUpdate = true
    this.invalidate()
  }

  /** Diagonals count too: a block can peek through the gap between its neighbours' rounded edges. */
  private buried(x: number, y: number, z: number) {
    const { w, d, h } = this.world
    if (!x || !z || x === w - 1 || z === d - 1 || y === h - 1) return false
    const i = this.world.index(x, y, z)
    for (let dy = y ? -1 : 0; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!this.solid[i + dx + w * (dz + d * dy)]) return false
    }
    return true
  }

  animate(c: Cell, kind: Anim['kind'], delay = 0) {
    if (this.calm.matches && kind === 'pop') return
    this.anims.set(this.world.index(c.x, c.y, c.z), { kind, start: performance.now() + delay })
    this.invalidate()
  }

  burst(c: Cell, block: number) { this.scatter(c, block, 9, 20, 600) }
  /** Slow rising sparkles: "something is here". Shown even with reduced motion, but still. */
  twinkle(c: Cell) { this.scatter(c, id('Yellow'), 5, -0.6, 1500) }

  private scatter(c: Cell, block: number, count: number, fall: number, life: number) {
    const slow = fall < 0, calm = this.calm.matches
    if (calm && !slow) return
    for (let i = 0; i < count; i++) {
      const r = () => Math.random() - 0.5
      this.crumbs.push({
        p: new THREE.Vector3(c.x + 0.5 + r() * 0.8, c.y + (slow ? 0.15 : 0.6) + r() * 0.5, c.z + 0.5 + r() * 0.8),
        v: calm ? new THREE.Vector3() : slow ? new THREE.Vector3(r() * 0.3, 0.5 + Math.random() * 0.7, r() * 0.3) : new THREE.Vector3(r() * 5, 3 + Math.random() * 4, r() * 5),
        start: performance.now(), size: (slow ? 0.09 : 0.14) + Math.random() * 0.12, block, fall: calm ? 0 : fall, life,
      })
    }
    this.crumbs = this.crumbs.slice(-CRUMBS)
    this.invalidate()
  }

  /** The placement ring for a little thing. */
  markBit(b: Bit) {
    const p = place(this.world, b), { sort } = LITTLE[b.k]
    this.frame.visible = true
    this.frame.scale.set(1, 1, 1).multiplyScalar(sort === 'rug' ? 1 : 0.46)
    if (sort === 'rug') this.frame.scale.y = 0.12
    this.frame.position.set(p.x, p.y + (sort === 'wall' ? 0 : sort === 'rug' ? 0.06 : 0.23), p.z)
    this.invalidate()
  }
  setFrame(c: Cell | null) {
    this.frame.visible = !!c
    this.frame.scale.set(1, 1, 1)
    if (c) this.frame.position.set(c.x + 0.5, c.y + 0.5, c.z + 0.5)
    this.invalidate()
  }

  // --- camera -------------------------------------------------------------

  private right() { return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)) }
  private away() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)) }

  /** Moves the world with the finger. */
  pan(dx: number, dy: number) {
    this.glide = null
    this.zoomGoal = 0
    this.target.addScaledVector(this.right(), -dx / this.ppu)
    this.target.addScaledVector(this.away(), dy / this.ppu / Math.sin(TILT))
    this.keepInWorld(this.target)
    this.invalidate()
  }

  /** Zooms while keeping the point under (x, y) still. */
  zoom(factor: number, x = this.width / 2, y = this.height / 2) {
    this.zoomGoal = 0
    const next = this.clampZoom(this.ppu * factor)
    const shift = 1 / this.ppu - 1 / next
    this.target.addScaledVector(this.right(), (x - this.width / 2) * shift)
    this.target.addScaledVector(this.away(), -(y - this.height / 2) * shift / Math.sin(TILT))
    this.keepInWorld(this.target)
    this.ppu = next
    this.invalidate()
  }

  turn(quarters: number) {
    this.yawGoal += quarters * Math.PI / 2
    if (this.calm.matches) this.yaw = this.yawGoal
    this.invalidate()
  }

  private keepInWorld(v: THREE.Vector3) {
    if (this.room) {
      const { middle, size } = this.room
      v.x = Math.min(middle.x + size.x / 2, Math.max(middle.x - size.x / 2, v.x))
      v.z = Math.min(middle.z + size.z / 2, Math.max(middle.z - size.z / 2, v.z))
      return
    }
    v.x = Math.min(this.world.w, Math.max(0, v.x))
    v.z = Math.min(this.world.d, Math.max(0, v.z))
  }

  private place(camera: THREE.OrthographicCamera, yaw: number) {
    const hw = this.width / 2 / this.ppu, hh = this.height / 2 / this.ppu
    camera.left = -hw; camera.right = hw; camera.top = hh; camera.bottom = -hh
    const flat = Math.cos(TILT)
    camera.position.set(Math.sin(yaw) * flat, Math.sin(TILT), Math.cos(yaw) * flat).multiplyScalar(150).add(this.target)
    camera.lookAt(this.target)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  ray(x: number, y: number) {
    this.place(this.camera, this.yaw)
    const caster = new THREE.Raycaster()
    caster.setFromCamera(new THREE.Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2), this.camera)
    return caster.ray
  }

  /** Where a world point lands on screen, in CSS pixels. */
  project(p: { x: number; y: number; z: number }) {
    this.place(this.camera, this.yaw)
    const v = new THREE.Vector3(p.x, p.y, p.z).project(this.camera)
    return { x: (v.x + 1) / 2 * this.width, y: (1 - v.y) / 2 * this.height }
  }

  /** Quarter turns from the starting view, for screen-relative arrow keys. */
  get quarter() { return ((Math.round((this.yawGoal - Math.PI / 4) / (Math.PI / 2)) % 4) + 4) % 4 }

  /** Glides so a cell is comfortably in view, if it isn't already. */
  bringIntoView(c: Cell) {
    const s = this.project({ x: c.x + 0.5, y: c.y + 0.5, z: c.z + 0.5 })
    const mx = Math.min(140, this.width * 0.25), my = Math.min(170, this.height * 0.3)
    if (s.x > mx && s.x < this.width - mx && s.y > my && s.y < this.height - my) return
    const goal = this.target.clone()
      .addScaledVector(this.right(), (s.x - this.width / 2) / this.ppu)
      .addScaledVector(this.away(), -(s.y - this.height / 2) / this.ppu / Math.sin(TILT))
    this.keepInWorld(goal)
    if (this.calm.matches) this.target.copy(goal)
    else this.glide = goal
    this.invalidate()
  }

  get stats() {
    const { calls, triangles } = this.renderer.info.render
    return { blocks: this.blocks.count, calls, triangles }
  }

  // --- drawing ------------------------------------------------------------

  /** Frames are drawn only when something changed, to spare an iPad's battery. */
  invalidate() {
    if (this.queued) return
    this.queued = true
    requestAnimationFrame((t) => this.draw(t))
  }

  private draw(t: number) {
    this.queued = false
    const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000))
    this.last = t
    const now = performance.now()
    let busy = false

    const turnLeft = this.yawGoal - this.yaw
    if (Math.abs(turnLeft) > 0.002) { this.yaw += turnLeft * (1 - Math.exp(-dt * 11)); busy = true } else this.yaw = this.yawGoal
    const dusk = (this.night ? 1 : 0) - this.dark
    if (Math.abs(dusk) > 0.004) { this.dark += this.calm.matches ? dusk : Math.sign(dusk) * Math.min(Math.abs(dusk), dt * 0.7); busy = true }
    if (this.glide) {
      this.target.lerp(this.glide, 1 - Math.exp(-dt * 10))
      if (this.target.distanceTo(this.glide) < 0.02) this.glide = null
      busy = true
    }
    if (this.zoomGoal) {
      this.ppu *= Math.pow(this.zoomGoal / this.ppu, 1 - Math.exp(-dt * 7))
      if (Math.abs(this.zoomGoal / this.ppu - 1) < 0.004) { this.ppu = this.zoomGoal; this.zoomGoal = 0 }
      busy = true
    }

    const m = new THREE.Matrix4(), scale = new THREE.Vector3(), pos = new THREE.Vector3(), still = new THREE.Quaternion()
    const spin = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    for (const [index, anim] of this.anims) {
      const s = this.slots.get(index)
      const k = (now - anim.start) / 320
      if (!s || k >= 1) this.anims.delete(index)
      if (!s) continue
      const { w, d } = this.world
      pos.set(index % w + 0.5, Math.floor(index / (w * d)) + s.lift, Math.floor(index / w) % d + 0.5)
      scale.set(1, 1, 1)
      if (k < 0) scale.setScalar(0.001) // still waiting its turn
      else if (k < 1 && anim.kind === 'pop') {
        const q = 1 - Math.exp(-k * 6) * Math.cos(k * 11) * 0.55
        scale.set(2 - q, q, 2 - q).multiplyScalar(Math.min(1, 0.55 + k * 2))
        pos.y -= (1 - scale.y) * s.lift
      } else if (k < 1) pos.addScaledVector(this.right(), Math.sin(k * 22) * 0.09 * (1 - k))
      const mesh = s.shape ? this.furniture.get(s.shape) : this.blocks
      mesh.setMatrixAt(s.slot, m.compose(pos, spin.setFromAxisAngle(up, s.turn * Math.PI / 2), scale))
      mesh.instanceMatrix.addUpdateRange(s.slot * 16, 16)
      mesh.instanceMatrix.needsUpdate = true
      this.renderer.shadowMap.needsUpdate = true
      busy = true
    }

    this.crumbs = this.crumbs.filter((c) => now - c.start < c.life)
    this.crumbs.forEach((c, i) => {
      c.v.y -= c.fall * dt
      c.p.addScaledVector(c.v, dt)
      const k = (now - c.start) / c.life
      scale.setScalar(c.size * Math.max(0.01, c.life > 1000 ? Math.sin(k * Math.PI) : 1 - k))
      this.crumbMesh.setMatrixAt(i, m.compose(c.p, still, scale))
      this.crumbMesh.paint(i, c.block, 0.5)
    })
    this.crumbMesh.count = this.crumbs.length
    if (this.crumbs.length) { this.crumbMesh.upload(); busy = true }

    if (this.herd.tick(now)) busy = true
    this.moveToys(now)
    this.poseHerd(now)
    this.render(true)
    if (busy || this.reveal) this.invalidate()
  }

  /** Moves the swinging, stretching and spinning parts. Their shadows stay still, which nobody notices and saves a lot of drawing. */
  private moveToys(now: number) {
    const { playing } = this.herd, m = new THREE.Matrix4(), part = new THREE.Matrix4()
    for (const i of new Set([...this.moved, ...playing.keys()])) {
      const p = this.parts.get(i), going = playing.get(i)
      if (!going) this.moved.delete(i)
      else this.moved.add(i)
      if (!p) continue
      m.makeRotationY(p.turn * Math.PI / 2).setPosition(p.at.x + 0.5, p.at.y, p.at.z + 0.5)
      if (going && !this.calm.matches) {
        const t = now - going.start, left = going.until - now
        if (going.shape === 'swing') m.multiply(part.makeTranslation(0, 1.4, 0)).multiply(part.makeRotationX(-swingAngle(this.world, p.at, t, left))).multiply(part.makeTranslation(0, -1.4, 0))
        else if (going.shape === 'trampoline') m.multiply(part.makeTranslation(0, -0.13 * Math.max(0, 1 - bounce(this.world, p.at, t, left) * 5) * Math.min(1, Math.max(0, left / 900)), 0))
        else m.multiply(part.makeTranslation(0, 0, 0.04)).multiply(part.makeRotationY(t / 420)).multiply(part.makeTranslation(0, 0, -0.04))
      }
      const mesh = this.furniture.get(p.shape)
      mesh.setMatrixAt(p.slot, m)
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  private pose(c: Critter): Pose {
    if (c.ride) return c.ride.shape === 'trampoline' ? 'stand' : 'sit'
    const seat = c.held || c.length ? null : this.herd.seat(c)
    return c.asleep ? (seat === 'bed' ? 'lie' : 'doze') : seat === 'chair' ? 'sit' : 'stand'
  }
  /** Puts everybody in place without waiting for the next frame. */
  poseNow() { this.poseHerd(performance.now()) }
  private poseHerd(now: number) {
    for (const { body, shade } of this.critters.values()) body.visible = shade.visible = false
    for (const c of this.herd.all) {
      const rig = this.critters.get(c.kind)
      if (!rig || (!this.herd.here(c) && !c.held)) continue
      const { body, shade } = rig, p = this.herd.where(c, now), pose = this.pose(c)
      body.geometry = rig.poses[pose]
      const k = c.length ? Math.min(1, Math.max(0, (now - c.start) / c.length)) : 0
      const stretch = this.calm.matches ? 0 : c.held ? 0.08 : Math.sin(k * Math.PI) * 0.12
      body.visible = true
      shade.visible = !c.ride && (pose === 'stand' || pose === 'doze')
      body.position.set(p.x, p.y, p.z)
      const { lean, spin } = this.herd.sway(c, now)
      body.rotation.set(lean, c.facing + spin, 0, 'YXZ')
      const snug = c.asleep && c.kind < PERSON ? 0.12 : 0, size = c.kind < PERSON ? 1.1 : 1.04
      body.scale.set(size - stretch / 2 + snug / 2, size + stretch - snug, size - stretch / 2)
      shade.scale.setScalar(c.held ? 1.6 : 1) // shows where they would land
      shade.position.set(p.x, c.held ? p.y - 0.38 : Math.min(p.y, k < 0.5 ? c.from.y : c.at.y) + 0.02, p.z)
    }
  }

  private render(withReveal: boolean) {
    this.place(this.camera, this.yaw)
    // The light stays over the player's left shoulder, as if turning a toy on a table.
    // Shadows cover what is on screen, in steps, so they stay sharp close up and are rarely redrawn while panning.
    const { w, d } = this.world, whole = (w + d) * Math.SQRT1_2 / 2 + 7
    const seen = Math.hypot(this.width / 2 / this.ppu, this.height / 2 / this.ppu / Math.sin(TILT)) + 4
    const reach = [18, 26, 34].find((r) => r >= seen && r < whole) ?? whole, step = (v: number, size: number) => reach === whole ? size / 2 : Math.round(v / 4) * 4
    this.sun.target.position.set(step(this.target.x, w), 4, step(this.target.z, d))
    this.sun.position.set(-0.75, 1.5, 0.45).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).multiplyScalar(46).add(this.sun.target.position)
    const lit = [this.yaw, reach, this.sun.target.position.x, this.sun.target.position.z].join()
    if (lit !== this.lit) {
      Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach })
      this.sun.shadow.camera.updateProjectionMatrix()
      this.renderer.shadowMap.needsUpdate = true
      this.lit = lit
    }
    const n = this.dark
    this.sun.intensity = 2.5 - 1.95 * n
    this.sun.color.setRGB(1 - 0.45 * n, 0.9 - 0.25 * n, 0.72 + 0.28 * n)
    this.sky.intensity = 1.75 - 0.75 * n
    this.sky.color.setRGB(1 - 0.5 * n, 1 - 0.42 * n, 1)
    this.sky.groundColor.setRGB(0.69 - 0.45 * n, 0.46 - 0.2 * n, 0.25 + 0.25 * n)
    ;(this.table.material as THREE.ShadowMaterial).opacity = 0.2 * (1 - n)
    this.glow.visible = n > 0.02
    ;(this.glow.material as THREE.ShaderMaterial).uniforms.power.value = n * 0.75
    this.renderer.render(this.scene, this.camera)
    if (!withReveal || !this.reveal) return
    this.reveal.update(this.width / this.height)
    this.renderer.autoClear = false
    this.renderer.clearDepth()
    this.renderer.render(this.reveal.scene, this.reveal.camera)
    this.renderer.autoClear = true
  }
}

/** Pieces that stand taller than a block, and how far to zoom their pictures. */
const TALL: Record<string, number> = { swing: 0.78, slide: 0.88, musicbox: 0.95 }
const FENCE = [[0, 1], [1, 0], [0, -1], [-1, 0]]

function seedOf(x: number, y: number, z: number) {
  const s = Math.sin(x * 12.9898 + y * 37.719 + z * 78.233) * 43758.5453
  return s - Math.floor(s)
}
