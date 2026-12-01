import {
  AmbientLight,
  Camera,
  CircleGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'
import {MercatorCoordinate} from 'maplibre-gl'
import type {CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap} from 'maplibre-gl'

/** Where the car is: on the ground (meters as the terrain is drawn), pointing along `bearing`. */
export type CarState = {
  lng: number
  lat: number
  /** Meters above sea level as drawn (terrain exaggeration already applied). */
  altitude: number
  /** Degrees clockwise from north that the car's nose points. */
  bearing: number
  /** Nose up (+) or down (-), degrees, from the slope of the road. */
  pitch: number
  /** Meters driven so far, which turns the wheels. */
  distance: number
}

const WHEEL_RADIUS = 0.395
/** Lights that glow on their own (the scene's light is kept low so the black paint stays black, which would leave them dim). */
const GLOWS: Record<string, {color: number; intensity: number}> = {
  'Taillight lens': {color: 0xff1c1c, intensity: 1.4},
  'Red light guides': {color: 0xff3030, intensity: 3},
  'Red reflectors': {color: 0xd00c14, intensity: 1.2},
  'Amber reflector': {color: 0xff8a00, intensity: 1},
  'LED light guides': {color: 0xffffff, intensity: 1.6},
  'Headlight optics': {color: 0xdbe9ff, intensity: 0.7},
}
const WHEEL_NODES = ['Front left wheel', 'Front right wheel', 'Rear left wheel', 'Rear right wheel']

/**
 * The road-trip car, drawn by three.js inside MapLibre's own WebGL context so terrain hides what's behind it.
 * The model is a 2022 Toyota Highlander (+Z nose, +Y up, meters); `scale` enlarges it so it reads from the
 * follow camera's distance.
 */
export class CarLayer implements CustomLayerInterface {
  readonly id = 'road-trip-car'
  readonly type = 'custom' as const
  readonly renderingMode = '3d' as const

  private map: MapLibreMap | null = null
  private renderer: WebGLRenderer | null = null
  private readonly scene = new Scene()
  private readonly camera = new Camera()
  private readonly main = new Matrix4()
  private readonly model = new Matrix4()
  private readonly car = new Group()
  private readonly wheels: Object3D[] = []
  private state: CarState | null = null
  private loaded = false
  private opacity = 1

  constructor(
    private readonly modelUrl: string,
    private scale = 4,
  ) {}

  onAdd(map: MapLibreMap, gl: WebGL2RenderingContext) {
    this.map = map
    const renderer = new WebGLRenderer({canvas: map.getCanvas(), context: gl, antialias: true})
    renderer.autoClear = false
    this.renderer = renderer

    // Soft studio reflections so the paint and chrome read as a car, plus a sun and a sky fill.
    const pmrem = new PMREMGenerator(renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    this.scene.environmentIntensity = 0.16
    this.scene.add(new AmbientLight(0xffffff, 0.12))
    this.scene.add(new HemisphereLight(0xcfe3ff, 0x2a2a28, 0.3))
    const sun = new DirectionalLight(0xfff2dd, 2.0)
    sun.position.set(-40, -30, 80)
    this.scene.add(sun)

    // A soft dark patch under it so it sits on the road.
    const shadow = new Mesh(
      new CircleGeometry(1, 40),
      new MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false}),
    )
    shadow.scale.set(1.15, 2.6, 1)
    shadow.position.z = 0.04
    this.car.add(shadow)
    this.scene.add(this.car)

    new GLTFLoader().load(this.modelUrl, (gltf) => {
      const root = gltf.scene
      // glTF is Y-up, nose +Z. The scene is X east, Y north, Z up, so stand it up (nose now points south).
      root.rotation.x = Math.PI / 2
      this.car.add(root)
      root.traverse((node) => {
        if (WHEEL_NODES.includes(node.name)) this.wheels.push(node)
        const mesh = node as Mesh
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          const glow = material && GLOWS[material.name]
          const standard = material as MeshStandardMaterial
          if (glow && standard.emissive) {
            standard.emissive.set(glow.color)
            standard.emissiveIntensity = glow.intensity
          }
        }
      })
      this.loaded = true
      map.triggerRepaint()
    })
  }

  onRemove() {
    this.scene.traverse((node) => {
      const mesh = node as Mesh
      mesh.geometry?.dispose?.()
      const material = mesh.material
      if (Array.isArray(material)) material.forEach((m) => m.dispose())
      else material?.dispose?.()
    })
    this.renderer?.dispose()
    this.renderer = null
    this.map = null
  }

  /** The car is drawn this many times life size (more from far away, so it stays easy to see). */
  setScale(scale: number) {
    this.scale = scale
  }

  setState(next: CarState | null) {
    this.state = next
    this.map?.triggerRepaint()
  }

  /** 0 hides the car; values below ~0.01 skip drawing entirely. */
  setOpacity(opacity: number) {
    const next = Math.max(0, Math.min(1, opacity))
    this.opacity = next
    const visible = next > 0.001
    this.car.visible = visible
    this.car.traverse((node) => {
      const mesh = node as Mesh
      const material = mesh.material
      if (!material) return
      for (const m of Array.isArray(material) ? material : [material]) {
        const mat = m as MeshStandardMaterial | MeshBasicMaterial
        mat.transparent = next < 0.999
        mat.opacity = next
        mat.needsUpdate = true
      }
    })
    this.map?.triggerRepaint()
  }

  render(_gl: WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const renderer = this.renderer
    const state = this.state
    if (!renderer || !state || !this.loaded || this.opacity <= 0.001) return

    const merc = MercatorCoordinate.fromLngLat({lng: state.lng, lat: state.lat}, state.altitude)
    const s = merc.meterInMercatorCoordinateUnits()
    this.main.fromArray(args.defaultProjectionData.mainMatrix as unknown as number[])
    // Local meters (east, north, up) -> mercator (y runs south), scaled up to show.
    this.model
      .makeTranslation(merc.x, merc.y, merc.z)
      .scale(new Vector3(s * this.scale, -s * this.scale, s * this.scale))
    this.camera.projectionMatrix.copy(this.main).multiply(this.model)

    // Nose points south before turning; rotate about up to the bearing, then tip nose up/down by the slope.
    this.car.rotation.set(0, 0, 0)
    this.car.rotation.order = 'ZXY'
    this.car.rotation.z = Math.PI - (state.bearing * Math.PI) / 180
    this.car.rotation.x = (-state.pitch * Math.PI) / 180
    const spin = state.distance / this.scale / WHEEL_RADIUS
    for (const wheel of this.wheels) wheel.rotation.x = spin

    renderer.resetState()
    renderer.render(this.scene, this.camera)
  }
}
