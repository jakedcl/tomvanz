import {
  AmbientLight,
  CircleGeometry,
  DoubleSide,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PMREMGenerator,
  Scene,
  Shape,
  type WebGLRenderer,
} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import type {GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'
import {
  advanceFlightRotorAngle,
  CRAFT_MODELS,
  craftHolderYawRad,
  craftScaleMultiplier,
  flightRotorSpinSign,
  MINI3_ROTOR_NODE_NAMES,
  shadowRadiusMeters,
  type CraftModelDef,
} from '@/lib/flyover/craft-models'
import type {MarkerState} from './flyover-layer'

const gltfCache = new Map<string, Promise<GLTF>>()

function loadGltf(url: string): Promise<GLTF> {
  let pending = gltfCache.get(url)
  if (!pending) {
    pending = new Promise((resolve, reject) => {
      new GLTFLoader().load(url, resolve, undefined, reject)
    })
    gltfCache.set(url, pending)
  }
  return pending
}

const WHEEL_NAMES = new Set(['Front wheel', 'Rear wheel', 'Front_wheel', 'Rear_wheel'])

function tuneMaterials(root: Object3D) {
  root.traverse((node) => {
    const mesh = node as Mesh
    const raw = mesh.material
    if (!raw) return
    const list = Array.isArray(raw) ? raw : [raw]
    for (const material of list) {
      if (material instanceof MeshStandardMaterial) {
        material.envMapIntensity = Math.max(material.envMapIntensity ?? 0, 0.85)
        material.metalness = Math.min(material.metalness, 0.95)
        material.side = DoubleSide
      }
    }
  })
}

type CraftInstances = {
  flight: {root: Group; rotors: {node: Object3D; sign: number}[]}
  bike: {root: Group; wheels: Object3D[]}
  hike: {root: Group}
}

export class CraftRenderer {
  readonly scene = new Scene()
  private readonly holder = new Group()
  private readonly modelRoot = new Group()
  private readonly flightWrap = new Group()
  private readonly bikeWrap = new Group()
  private readonly hikeWrap = new Group()
  private readonly simpleWrap = new Group()
  private readonly groundShadow: Mesh
  private readonly airShadow: Mesh

  private flight: CraftInstances['flight'] | null = null
  private bike: CraftInstances['bike'] | null = null
  private hike: CraftInstances['hike'] | null = null
  private simple: Group | null = null
  private loadFailed = new Set<string>()
  private rotorAngle = 0
  private lastSpinTs = 0

  constructor(renderer: WebGLRenderer) {
    const pmrem = new PMREMGenerator(renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    this.scene.environmentIntensity = 0.35
    this.scene.add(new AmbientLight(0xffffff, 0.28))
    this.scene.add(new HemisphereLight(0xcfe3ff, 0x3a3a38, 0.45))
    const sun = new DirectionalLight(0xfff2dd, 2.4)
    sun.position.set(-40, -30, 80)
    this.scene.add(sun)

    this.groundShadow = new Mesh(
      new CircleGeometry(1, 36),
      new MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false}),
    )
    this.airShadow = new Mesh(
      new CircleGeometry(1, 32),
      new MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.1, depthWrite: false}),
    )

    this.modelRoot.add(this.flightWrap, this.bikeWrap, this.hikeWrap, this.simpleWrap)
    this.holder.add(this.modelRoot, this.groundShadow, this.airShadow)
    this.scene.add(this.holder)
    this.groundShadow.visible = false
    this.airShadow.visible = false
    this.buildSimple()
    void this.loadModel('flight')
    void this.loadModel('bike')
    void this.loadModel('hike')
  }

  private buildSimple() {
    // Tip at −Y: layer mercator scale is (s, −s, s), so local −Y is north on the map.
    const shape = new Shape()
    shape.moveTo(0, -0.44)
    shape.lineTo(-0.22, -0.02)
    shape.lineTo(-0.08, -0.02)
    shape.lineTo(-0.08, 0.3)
    shape.lineTo(0.08, 0.3)
    shape.lineTo(0.08, -0.02)
    shape.lineTo(0.22, -0.02)
    shape.closePath()
    const extrude = {depth: 0.055, bevelEnabled: false}
    const outline = new Mesh(
      new ExtrudeGeometry(shape, extrude),
      new MeshBasicMaterial({color: 0x141414, depthWrite: true}),
    )
    outline.scale.set(1.14, 1.14, 1)
    const fill = new Mesh(
      new ExtrudeGeometry(shape, extrude),
      new MeshBasicMaterial({color: 0xf4fff4, depthWrite: true}),
    )
    fill.scale.set(0.86, 0.86, 1)
    const g = new Group()
    g.add(outline, fill)
    g.position.z = 0.04
    this.simple = g
    this.simpleWrap.add(g)
    this.simpleWrap.visible = false
  }

  private async loadModel(visual: 'flight' | 'bike' | 'hike') {
    const def = CRAFT_MODELS[visual]
    if (!def.url || this.loadFailed.has(def.url)) return
    try {
      const gltf = await loadGltf(def.url)
      const root = gltf.scene.clone(true)
      root.rotation.x = Math.PI / 2
      tuneMaterials(root)
      root.frustumCulled = false
      const wrap =
        visual === 'flight' ? this.flightWrap : visual === 'bike' ? this.bikeWrap : this.hikeWrap
      wrap.clear()
      wrap.add(root)
      wrap.visible = false

      if (visual === 'flight') {
        const found: {node: Object3D; idx: number}[] = []
        root.traverse((node) => {
          const idx = MINI3_ROTOR_NODE_NAMES.indexOf(node.name as (typeof MINI3_ROTOR_NODE_NAMES)[number])
          if (idx < 0) return
          found.push({node, idx})
        })
        found.sort((a, b) => a.idx - b.idx)
        const rotors = found.map(({node, idx}) => ({node, sign: flightRotorSpinSign(idx)}))
        this.flight = {root, rotors}
      } else if (visual === 'bike') {
        const wheels: Object3D[] = []
        root.traverse((node) => {
          if (WHEEL_NAMES.has(node.name)) wheels.push(node)
        })
        this.bike = {root, wheels}
      } else {
        this.hike = {root}
      }
    } catch {
      if (def.url) this.loadFailed.add(def.url)
    }
  }

  dispose() {
    this.scene.traverse((node) => {
      const mesh = node as Mesh
      mesh.geometry?.dispose?.()
      const material = mesh.material
      if (Array.isArray(material)) material.forEach((m: Material) => m.dispose())
      else material?.dispose?.()
    })
    this.scene.environment?.dispose()
    this.scene.clear()
  }

  private showSimple(marker: MarkerState) {
    this.simpleWrap.visible = true
    if (!this.simple) return
    const c = marker.color
    const value = Number.parseInt(c.replace('#', ''), 16)
    const r = ((value >> 16) & 255) / 255
    const g = ((value >> 8) & 255) / 255
    const b = (value & 255) / 255
    const fill = this.simple.children[1] as Mesh
    const mat = fill.material as MeshBasicMaterial
    mat.color.setRGB(r + (1 - r) * 0.5, g + (1 - g) * 0.5, b + (1 - b) * 0.5)
    mat.opacity = marker.opacity
    mat.transparent = marker.opacity < 0.999
  }

  update(marker: MarkerState, mpp: number, nowMs: number) {
    const def = CRAFT_MODELS[marker.visual]
    const scale = craftScaleMultiplier(mpp, def)
    const pitchRad = (marker.pitch * Math.PI) / 180

    this.flightWrap.visible = false
    this.bikeWrap.visible = false
    this.hikeWrap.visible = false
    this.simpleWrap.visible = false
    this.groundShadow.visible = false
    this.airShadow.visible = false

    const z = marker.altitude
    this.holder.position.set(0, 0, z)
    this.holder.rotation.set(0, 0, 0)
    this.holder.rotation.order = 'ZXY'
    this.holder.rotation.z = craftHolderYawRad(marker.bearing, def.yawMode)
    if (!marker.onGround && marker.visual === 'flight') {
      this.holder.rotation.x = -pitchRad
    } else if (marker.onGround && def.slopePitch && !marker.topDown) {
      this.holder.rotation.x = -pitchRad
    }

    this.modelRoot.scale.setScalar(scale)
    this.groundShadow.position.set(0, 0, -0.01)
    this.airShadow.position.set(0, 0, marker.ground - z - 0.02)

    const shadowM = shadowRadiusMeters(mpp)
    this.groundShadow.scale.set(shadowM * 0.55, shadowM * 1.05, 1)
    const airM = shadowRadiusMeters(mpp, 12)
    this.airShadow.scale.set(airM, airM, 1)

    let drew = false
    // A flight shows its drone in 2D too (seen from above); the plain arrow is only the fallback if the model fails.
    if (marker.visual === 'flight' && this.flight) {
      this.flightWrap.visible = true
      this.airShadow.visible = true
      drew = true
      const dt = this.lastSpinTs ? (nowMs - this.lastSpinTs) / 1000 : 0
      this.lastSpinTs = nowMs
      this.rotorAngle = advanceFlightRotorAngle(this.rotorAngle, dt)
      for (const {node, sign} of this.flight.rotors) node.rotation.y = sign * this.rotorAngle
    } else if (marker.visual === 'bike' && this.bike) {
      this.bikeWrap.visible = true
      this.groundShadow.visible = marker.onGround
      drew = true
      const spin = marker.distance / scale / (def.wheelRadiusM ?? 0.34)
      for (const wheel of this.bike.wheels) wheel.rotation.z = spin
    } else if (marker.visual === 'hike' && this.hike) {
      this.hikeWrap.visible = true
      this.groundShadow.visible = marker.onGround
      drew = true
    } else if (marker.visual === 'other') {
      this.showSimple(marker)
      drew = true
    }
    if (!drew) this.showSimple(marker)

    this.holder.traverse((node) => {
      if (node === this.groundShadow || node === this.airShadow || this.simple?.children.includes(node as Mesh)) return
      const mesh = node as Mesh
      const materials = mesh.material
      if (!materials) return
      const list = Array.isArray(materials) ? materials : [materials]
      for (const material of list) {
        if (!(material instanceof MeshStandardMaterial) && !(material instanceof MeshBasicMaterial)) continue
        material.opacity = marker.opacity
        material.transparent = marker.opacity < 0.999
      }
    })
  }

  /** Simple-marker body height for ground contact (meters, unscaled). */
  simpleFootprint(def: CraftModelDef): number {
    return def.referenceLengthM * 0.35
  }
}