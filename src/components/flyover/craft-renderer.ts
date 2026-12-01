import {
  AmbientLight,
  CircleGeometry,
  ConeGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  type WebGLRenderer,
} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import type {GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'
import {
  CRAFT_MODELS,
  craftScaleMultiplier,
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

const ROTOR_NAMES = ['Front_right_rotor', 'Rear_right_rotor', 'Front_left_rotor', 'Rear_left_rotor'] as const
const ROTOR_SPIN = ['Propeller_0', 'Safety_orange_1']
const WHEEL_NAMES = new Set(['Front wheel', 'Rear wheel', 'Front_wheel', 'Rear_wheel'])

type CraftInstances = {
  flight: {root: Group; rotors: {node: Object3D; sign: number}[]}
  bike: {root: Group; wheels: Object3D[]}
}

export class CraftRenderer {
  readonly scene = new Scene()
  private readonly holder = new Group()
  private readonly flightWrap = new Group()
  private readonly bikeWrap = new Group()
  private readonly simpleWrap = new Group()
  private readonly groundShadow: Mesh
  private readonly airShadow: Mesh

  private flight: CraftInstances['flight'] | null = null
  private bike: CraftInstances['bike'] | null = null
  private simple: Group | null = null
  private loadFailed = new Set<string>()
  private rotorAngle = 0
  private lastSpinTs = 0

  constructor(renderer: WebGLRenderer) {
    const pmrem = new PMREMGenerator(renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    this.scene.environmentIntensity = 0.16
    this.scene.add(new AmbientLight(0xffffff, 0.12))
    this.scene.add(new HemisphereLight(0xcfe3ff, 0x2a2a28, 0.3))
    const sun = new DirectionalLight(0xfff2dd, 2.0)
    sun.position.set(-40, -30, 80)
    this.scene.add(sun)

    this.groundShadow = new Mesh(
      new CircleGeometry(1, 36),
      new MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false}),
    )
    this.groundShadow.scale.set(0.5, 1.1, 1)
    this.groundShadow.position.z = 0.03

    this.airShadow = new Mesh(
      new CircleGeometry(1, 32),
      new MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.12, depthWrite: false}),
    )
    this.airShadow.scale.set(0.35, 0.35, 1)
    this.airShadow.position.z = -0.02

    this.holder.add(this.flightWrap, this.bikeWrap, this.simpleWrap, this.groundShadow, this.airShadow)
    this.scene.add(this.holder)
    this.groundShadow.visible = false
    this.airShadow.visible = false
    this.buildSimple()
    void this.loadModel('flight')
    void this.loadModel('bike')
  }

  private buildSimple() {
    const g = new Group()
    const color = new MeshBasicMaterial({color: 0xffffff})
    const dot = new Mesh(new SphereGeometry(0.22, 10, 8), color)
    dot.position.set(0, -0.08, 0.12)
    const chevron = new Mesh(new ConeGeometry(0.32, 0.55, 3), color)
    chevron.rotation.x = Math.PI / 2
    chevron.position.set(0, 0.35, 0.15)
    g.add(dot, chevron)
    this.simple = g
    this.simpleWrap.add(g)
    this.simpleWrap.visible = false
  }

  private async loadModel(visual: 'flight' | 'bike') {
    const def = CRAFT_MODELS[visual]
    if (!def.url || this.loadFailed.has(def.url)) return
    try {
      const gltf = await loadGltf(def.url)
      const root = gltf.scene.clone(true)
      root.rotation.x = Math.PI / 2
      const wrap = visual === 'flight' ? this.flightWrap : this.bikeWrap
      wrap.clear()
      wrap.add(root)
      wrap.visible = false

      if (visual === 'flight') {
        const rotors: {node: Object3D; sign: number}[] = []
        root.traverse((node) => {
          const idx = ROTOR_NAMES.indexOf(node.name as (typeof ROTOR_NAMES)[number])
          if (idx < 0) return
          const sign = idx % 2 === 0 ? 1 : -1
          node.children.forEach((child) => {
            if (ROTOR_SPIN.includes(child.name)) rotors.push({node: child, sign})
          })
        })
        this.flight = {root, rotors}
      } else {
        const wheels: Object3D[] = []
        root.traverse((node) => {
          if (WHEEL_NAMES.has(node.name)) wheels.push(node)
        })
        this.bike = {root, wheels}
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

  update(marker: MarkerState, mpp: number, nowMs: number) {
    const def = CRAFT_MODELS[marker.visual]
    const scale = craftScaleMultiplier(mpp, def)
    const bearingRad = (marker.bearing * Math.PI) / 180
    const pitchRad = (marker.pitch * Math.PI) / 180

    this.flightWrap.visible = false
    this.bikeWrap.visible = false
    this.simpleWrap.visible = false
    this.groundShadow.visible = false
    this.airShadow.visible = false

    const onGround = marker.onGround
    const z = onGround ? marker.altitude : marker.altitude
    this.holder.position.set(0, 0, z)
    this.holder.rotation.set(0, 0, 0)
    this.holder.rotation.order = 'ZXY'
    const yaw =
      def.yawMode === 'nose-x' ? Math.PI / 2 - bearingRad : Math.PI - bearingRad
    this.holder.rotation.z = yaw
  if (!onGround && marker.visual === 'flight') {
      this.holder.rotation.x = -pitchRad
    } else if (onGround && def.slopePitch) {
      this.holder.rotation.x = -pitchRad
    }

    if (marker.visual === 'flight' && this.flight) {
      this.flightWrap.visible = true
      this.airShadow.visible = true
      this.airShadow.position.z = marker.ground - z - 0.04
      const dt = this.lastSpinTs ? Math.min(0.05, (nowMs - this.lastSpinTs) / 1000) : 0
      this.lastSpinTs = nowMs
      this.rotorAngle += dt * 28
      for (const {node, sign} of this.flight.rotors) node.rotation.y = sign * this.rotorAngle
    } else if (marker.visual === 'bike' && this.bike) {
      this.bikeWrap.visible = true
      this.groundShadow.visible = true
      this.groundShadow.position.z = -0.02
      const spin = marker.distance / scale / (def.wheelRadiusM ?? 0.34)
      for (const wheel of this.bike.wheels) wheel.rotation.z = spin
    } else if (marker.visual === 'hike' || marker.visual === 'other') {
      this.simpleWrap.visible = true
      if (this.simple) {
        const c = marker.color
        const value = Number.parseInt(c.replace('#', ''), 16)
        const r = ((value >> 16) & 255) / 255
        const g = ((value >> 8) & 255) / 255
        const b = (value & 255) / 255
        for (const child of this.simple.children) {
          const mat = (child as Mesh).material as MeshBasicMaterial
          mat.color.setRGB(r, g, b)
        }
      }
    }

    this.holder.traverse((node) => {
      const mesh = node as Mesh
      const materials = mesh.material
      if (!materials) return
      const list = Array.isArray(materials) ? materials : [materials]
      for (const material of list) {
        const std = material as MeshStandardMaterial
        if (std.opacity !== undefined) std.opacity = marker.opacity
        if (std.transparent !== undefined) std.transparent = marker.opacity < 0.999
      }
    })
  }

  /** Simple-marker body height for ground contact (meters, unscaled). */
  simpleFootprint(def: CraftModelDef): number {
    return def.referenceLengthM * 0.35
  }
}