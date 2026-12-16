import {describe, expect, it} from 'vitest'

import type {FlightSeriesSample} from '@/lib/flight-log'
import {neonTrailColor, trackColor} from '@/lib/track-color'
import {absoluteAltitudes, GROUND_CLEARANCE_METERS} from './altitude'
import {CameraFollower, easeBearing, easeToward, shortestAngleDelta, smoothDamp, smoothDampAngle, type CameraPose} from './camera-follow'
import {LowPass} from './smooth'
import {ReplayController, type ReplayFrame} from './replay-controller'
import {
  bearingDegrees,
  courseAt,
  defaultReplaySpeed,
  distanceMeters,
  flightReplayTrack,
  replaySpeedsFor,
  ROUTE_SPEED_MPS,
  routeReplayTrack,
  sampleReplay,
  timeAtDistance,
} from './replay-track'
import {cameraCourseWindow, courseOver, craftCourseWindow} from './course-windows'
import {
  FLIGHT_REPLAY_FOCUS_FRACTION,
  flightChaseLookAheadMeters,
  followDeadzoneMeters,
  initialFollowBearing,
  nudgeFramedCenter,
  offsetLngLatMeters,
  openMapHeight,
  replayFocusFraction,
  replayFollowPadding,
} from './framed-follow'
import {
  craftScaleMultiplier,
  CRAFT_MODELS,
  craftApparentScreenPx,
  craftScreenPx,
  craftVisualForRouteActivity,
  craftHolderYawRad,
  flatTipDirection,
  domMarkerHeadingDeg,
  flightRotorSpinSign,
  MINI3_ROTOR_NODE_NAMES,
  advanceFlightRotorAngle,
  FLIGHT_ROTOR_RAD_PER_SEC,
} from './craft-models'
import {browsePoseAfterExit} from './exit-browse'
import {followView} from './follow-view'
import {johnFollowView} from '@/lib/john/follow-view'
import {fallbackHeight, simplifyTrack3D, type Point3} from './track3d'

const sample = (t: number, lng: number, lat: number, height = 0, heading = 0): FlightSeriesSample => ({
  t,
  lng,
  lat,
  height,
  speed: 5,
  heading,
  gimbalPitch: 0,
  battery: 90,
  mode: 'GPS',
})

describe('simplifyTrack3D', () => {
  it('collapses a straight, level line to its two ends', () => {
    const line: Point3[] = Array.from({length: 50}, (_, i) => [-74 + i * 0.0001, 40, 30])
    const out = simplifyTrack3D(line)
    expect(out).toHaveLength(2)
    expect(out[0]).toEqual([-74, 40, 30])
    expect(out[1]![0]).toBeCloseTo(-74 + 49 * 0.0001, 5)
  })

  it('keeps a climb: height counts as much as a turn', () => {
    const climb: Point3[] = [
      [-74, 40, 0],
      [-74.0001, 40, 0],
      [-74.0002, 40, 80],
      [-74.0003, 40, 0],
    ]
    expect(simplifyTrack3D(climb)).toHaveLength(4)
  })

  it('never returns more than maxPoints, and keeps both ends', () => {
    const wiggle: Point3[] = Array.from({length: 2000}, (_, i) => [-74 + i * 0.00005, 40 + Math.sin(i / 7) * 0.0005, 20 + Math.cos(i / 5) * 10])
    const out = simplifyTrack3D(wiggle, 1, 100)
    expect(out.length).toBeLessThanOrEqual(100)
    expect(out[0]![0]).toBeCloseTo(wiggle[0]![0], 5)
    expect(out[out.length - 1]![0]).toBeCloseTo(wiggle[1999]![0], 5)
  })

  it('handles empty, single and repeated points', () => {
    expect(simplifyTrack3D([])).toEqual([])
    expect(simplifyTrack3D([[1, 2, 3]])).toEqual([[1, 2, 3]])
    expect(simplifyTrack3D([[1, 2, 3], [1, 2, 3]])).toEqual([[1, 2, 3]])
  })

  it('gives a flight with no log a modest flat height', () => {
    expect(fallbackHeight(undefined)).toBe(36)
    expect(fallbackHeight(100)).toBe(60)
    expect(fallbackHeight(500)).toBe(120)
    expect(fallbackHeight(5)).toBe(20)
  })
})

describe('absoluteAltitudes', () => {
  const points: Point3[] = [
    [0, 0, 0],
    [0, 0.001, 50],
    [0, 0.002, 100],
  ]

  it('is terrain at takeoff plus the exaggerated height above takeoff', () => {
    const out = absoluteAltitudes(points, {takeoffElevation: 300, exaggeration: 1.4, terrainAt: () => null})
    expect(out).toEqual([300, 300 + 70, 300 + 140])
  })

  it('never dips under the terrain, keeping a little clearance', () => {
    const ridge = (_lng: number, lat: number) => (lat > 0.0015 ? 600 : 300)
    const out = absoluteAltitudes(points, {takeoffElevation: 300, exaggeration: 1, terrainAt: ridge})
    expect(out[2]).toBe(600 + GROUND_CLEARANCE_METERS) // lifted over the ridge
    expect(out[1]).toBe(350) // fine where it was already above ground
  })

  it('lifts a point that would sit on the ground, and ignores negative heights', () => {
    const out = absoluteAltitudes([[0, 0, -5]], {takeoffElevation: 100, exaggeration: 1, terrainAt: () => 100})
    expect(out).toEqual([100 + GROUND_CLEARANCE_METERS])
  })
})

describe('replay tracks', () => {
  const series = [sample(1000, -74, 40, 0), sample(1010, -74, 40.001, 20), sample(1020, -74, 40.002, 40)]

  it('builds a flight replay from its log, in real time from zero', () => {
    const track = flightReplayTrack(series)!
    expect(track.kind).toBe('flight')
    expect(track.durationSeconds).toBe(20)
    expect(track.points.map((p) => p.t)).toEqual([0, 10, 20])
    expect(track.lengthMeters).toBeCloseTo(distanceMeters(-74, 40, -74, 40.002), 0)
    expect(track.start).toEqual({lng: -74, lat: 40})
  })

  it('refuses logs it cannot replay', () => {
    expect(flightReplayTrack(null)).toBeNull()
    expect(flightReplayTrack([sample(0, 1, 1)])).toBeNull()
    expect(flightReplayTrack([sample(5, 1, 1), sample(5, 2, 2)])).toBeNull() // no time passes
  })

  it('skips samples whose time does not move forward', () => {
    const track = flightReplayTrack([sample(0, 0, 0), sample(10, 0, 0.001), sample(10, 0, 0.0011), sample(20, 0, 0.002)])!
    expect(track.points.map((p) => p.t)).toEqual([0, 10, 20])
  })

  it('says how far along the path (by distance) it has got, for the trail', () => {
    const track = routeReplayTrack([[-74, 40], [-74, 40.01], [-74, 40.03]], 'bike')!
    expect(sampleReplay(track, 0).distanceFraction).toBe(0)
    expect(sampleReplay(track, track.durationSeconds).distanceFraction).toBe(1)
    // the second leg is twice as long, so a third of the way (by distance) is the end of the first leg
    expect(sampleReplay(track, track.durationSeconds / 3).distanceFraction).toBeCloseTo(1 / 3, 3)
  })

  it('interpolates position and height at any time, and clamps outside it', () => {
    const track = flightReplayTrack(series)!
    const mid = sampleReplay(track, 5)
    expect(mid.lat).toBeCloseTo(40.0005, 6)
    expect(mid.height).toBeCloseTo(10, 6)
    expect(mid.fraction).toBeCloseTo(0.25, 6)
    expect(sampleReplay(track, -3).t).toBe(0)
    expect(sampleReplay(track, 999).fraction).toBe(1)
  })

  it('points the course along the direction of travel', () => {
    const north = flightReplayTrack(series)!
    expect(courseAt(north, 10)).toBeCloseTo(0, 0)
    const east = flightReplayTrack([sample(0, -74, 40), sample(10, -73.999, 40), sample(20, -73.998, 40)])!
    expect(courseAt(east, 10)).toBeCloseTo(90, 0)
  })

  it('falls back to the logged heading when it never moves', () => {
    const still = flightReplayTrack([sample(0, -74, 40, 5, 123), sample(10, -74, 40, 5, 123)])!
    expect(courseAt(still, 5)).toBe(123)
  })

  it('replays a route at a steady pace by distance, faster for a bike than a hike', () => {
    const coords: [number, number][] = [[-74, 40], [-74, 40.01], [-74, 40.02]]
    const bike = routeReplayTrack(coords, 'bike')!
    const hike = routeReplayTrack(coords, 'hike')!
    expect(bike.kind).toBe('route')
    expect(bike.durationSeconds).toBeCloseTo(bike.lengthMeters / ROUTE_SPEED_MPS.bike!, 5)
    expect(hike.durationSeconds).toBeGreaterThan(bike.durationSeconds)
    // halfway by distance is halfway by time
    expect(sampleReplay(bike, bike.durationSeconds / 2).lat).toBeCloseTo(40.01, 4)
    expect(sampleReplay(bike, 10).height).toBe(0)
  })

  it('drops repeated points and refuses a route with no length', () => {
    expect(routeReplayTrack([[1, 1]])).toBeNull()
    expect(routeReplayTrack([[1, 1], [1, 1]])).toBeNull()
    expect(routeReplayTrack([[1, 1], [1, 1], [1, 1.01]])!.points).toHaveLength(2)
  })

  it('finds the time at a distance along the path', () => {
    const track = routeReplayTrack([[-74, 40], [-74, 40.01], [-74, 40.02]], 'bike')!
    expect(timeAtDistance(track, 0)).toBe(0)
    expect(timeAtDistance(track, track.lengthMeters)).toBeCloseTo(track.durationSeconds, 6)
    expect(timeAtDistance(track, track.lengthMeters / 2)).toBeCloseTo(track.durationSeconds / 2, 3)
    expect(timeAtDistance(track, -50)).toBe(0)
  })

  it('computes bearings around the compass', () => {
    expect(bearingDegrees(0, 0, 0, 1)).toBeCloseTo(0, 3)
    expect(bearingDegrees(0, 0, 1, 0)).toBeCloseTo(90, 3)
    expect(bearingDegrees(0, 0, 0, -1)).toBeCloseTo(180, 3)
    expect(bearingDegrees(0, 0, -1, 0)).toBeCloseTo(270, 3)
  })

  it('offers 1x/32x/64x for flights and bike routes, and 1x/100x/500x for hikes and runs', () => {
    expect(replaySpeedsFor('route', 'hike')).toEqual([1, 100, 500])
    expect(replaySpeedsFor('route', 'run')).toEqual([1, 100, 500])
    expect(replaySpeedsFor('route', 'bike')).toEqual([1, 32, 64])
    expect(replaySpeedsFor('route', 'other')).toEqual([1, 32, 64])
    expect(replaySpeedsFor('flight')).toEqual([1, 32, 64])
    expect(replaySpeedsFor(null)).toEqual([1, 32, 64])
  })

  it('starts hikes and runs at 100x and long bike routes at no more than 32x', () => {
    expect(defaultReplaySpeed(36000, 'route', 'hike')).toBe(100)
    expect(defaultReplaySpeed(36000, 'route', 'run')).toBe(100)
    expect(defaultReplaySpeed(36000, 'route', 'bike')).toBe(32)
  })

  it('picks the slowest speed that watches in about a minute and a half (not hikes)', () => {
    expect(defaultReplaySpeed(60)).toBe(1)
    expect(defaultReplaySpeed(90)).toBe(1)
    expect(defaultReplaySpeed(300)).toBe(32)
    expect(defaultReplaySpeed(1200)).toBe(32)
    expect(defaultReplaySpeed(36000)).toBe(32)
    expect(defaultReplaySpeed(60, 'route', 'hike')).toBe(100)
  })
})

describe('camera easing', () => {
  it('finds the short way round the compass', () => {
    expect(shortestAngleDelta(350, 10)).toBe(20)
    expect(shortestAngleDelta(10, 350)).toBe(-20)
    expect(shortestAngleDelta(0, 180)).toBe(-180)
    expect(shortestAngleDelta(90, 90)).toBe(0)
  })

  it('eases a bearing across north without spinning the long way', () => {
    const step = easeBearing(350, 10, 0.1, 1)
    expect(step).toBeGreaterThan(350)
    expect(step).toBeLessThan(360)
    let b = 350
    for (let i = 0; i < 200; i += 1) b = easeBearing(b, 10, 0.05, 1)
    expect(b).toBeCloseTo(10, 1)
  })

  it('does not move with no time passing, and lands on the target with a zero time constant', () => {
    expect(easeToward(5, 9, 0, 1)).toBe(5)
    expect(easeToward(5, 9, 1, 0)).toBe(9)
    expect(easeToward(0, 10, 1, 1)).toBeCloseTo(6.32, 1)
  })

  it('is frame-rate independent: two half steps equal one whole step', () => {
    const whole = easeToward(0, 10, 0.2, 0.7)
    const halves = easeToward(easeToward(0, 10, 0.1, 0.7), 10, 0.1, 0.7)
    expect(halves).toBeCloseTo(whole, 8)
  })
})

describe('neon trail colours', () => {
  const hue = (hex: string) => {
    const n = Number.parseInt(hex.slice(1), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }

  it('is neon green for a hike and neon blue for a bike ride', () => {
    const [hr, hg, hb] = hue(neonTrailColor('hike'))
    expect(hg).toBeGreaterThan(220)
    expect(hg).toBeGreaterThan(hr + 100)
    expect(hg).toBeGreaterThan(hb + 60)
    const [br, bg, bb] = hue(neonTrailColor('bike'))
    expect(bb).toBeGreaterThan(220)
    expect(bb).toBeGreaterThan(br + 150)
    expect(bb).toBeGreaterThan(bg + 40)
  })

  it('is brighter than the route’s own line colour', () => {
    const light = (hex: string) => Math.max(...hue(hex))
    for (const activity of ['hike', 'run', 'bike', 'other'] as const) {
      expect(light(neonTrailColor(activity))).toBeGreaterThan(light(trackColor(activity)))
    }
  })

  it('uses purple for a run', () => {
    expect(trackColor('run')).toBe('#8e44ad')
    expect(neonTrailColor('run')).toBe('#d46bff')
  })
})

describe('smoothDamp (the spring that moves the camera)', () => {
  const run = (target: number, seconds: number, fps = 60) => {
    let value = 0
    let velocity = 0
    const path: number[] = []
    for (let i = 0; i < seconds * fps; i += 1) {
      ;[value, velocity] = smoothDamp(value, target, velocity, 0.5, 1 / fps)
      path.push(value)
    }
    return path
  }

  it('starts from rest: the first frame barely moves, then it speeds up', () => {
    const path = run(100, 2)
    const first = path[0]!
    const second = path[1]! - path[0]!
    const later = path[10]! - path[9]!
    expect(first).toBeLessThan(0.5)
    expect(later).toBeGreaterThan(second)
  })

  it('arrives without overshooting', () => {
    const path = run(100, 4)
    expect(Math.max(...path)).toBeLessThanOrEqual(100.0001)
    expect(path[path.length - 1]).toBeCloseTo(100, 2)
  })

  it('moves the same whether the frames are fast or slow', () => {
    expect(run(100, 1, 120)[119]).toBeCloseTo(run(100, 1, 30)[29]!, 0)
  })

  it('never moves with no time passing', () => {
    expect(smoothDamp(5, 10, 2, 0.5, 0)).toEqual([5, 2])
  })

  it('turns a bearing the short way round', () => {
    let value = 350
    let velocity = 0
    for (let i = 0; i < 20; i += 1) {
      ;[value, velocity] = smoothDampAngle(value, 10, velocity, 0.5, 1 / 60)
      expect(value > 345 || value < 15).toBe(true)
    }
  })
})

describe('smoothRelativeHeights', () => {
  it('smooths height spikes without moving lat/lng', async () => {
    const {smoothRelativeHeights} = await import('./path-heights')
    const points = [
      [0, 0, 10],
      [0, 0, 80],
      [0, 0, 12],
    ] as [number, number, number][]
    const out = smoothRelativeHeights(points, 1)
    expect(out[1]![2]).toBeLessThan(80)
    expect(out[1]![2]).toBeGreaterThan(30)
    expect(out[1]![0]).toBe(0)
  })
})

describe('LowPass', () => {
  it('smooths jitter, and glides through a big sudden change instead of jumping', () => {
    const filter = new LowPass(0.2)
    expect(filter.next(100, 1 / 60)).toBe(100)
    const jittered = filter.next(104, 1 / 60)
    expect(jittered).toBeGreaterThan(100)
    expect(jittered).toBeLessThan(102)
    // a terrain tile loads and the ground is suddenly 500 m higher: it eases there
    const first = filter.next(600, 1 / 60)
    expect(first).toBeLessThan(150)
    let value = first
    for (let i = 0; i < 120; i += 1) value = filter.next(600, 1 / 60)
    expect(value).toBeGreaterThan(595)
  })

  it('forgets its history on reset', () => {
    const filter = new LowPass()
    filter.next(100, 1 / 60)
    filter.reset()
    expect(filter.next(300, 1 / 60)).toBe(300)
  })
})

describe('CameraFollower', () => {
  const target: CameraPose = {lng: -74, lat: 40, elevation: 300, bearing: 10, pitch: 66, zoom: 16}
  const start: CameraPose = {lng: -74.01, lat: 40.01, elevation: 0, bearing: 350, pitch: 0, zoom: 12}

  it('glides toward the target and is settled once it arrives', () => {
    const follower = new CameraFollower()
    follower.reset(start)
    expect(follower.isSettled(target)).toBe(false)
    let pose = start
    for (let i = 0; i < 400; i += 1) pose = follower.step(1 / 60, target)
    expect(pose.lng).toBeCloseTo(-74, 5)
    expect(pose.bearing).toBeCloseTo(10, 1)
    expect(pose.pitch).toBeCloseTo(66, 0)
    expect(follower.isSettled(target)).toBe(true)
  })

  it('turns across north the short way while it glides', () => {
    const follower = new CameraFollower()
    follower.reset(start)
    for (let i = 0; i < 20; i += 1) {
      const pose = follower.step(1 / 60, target)
      expect(pose.bearing > 340 || pose.bearing < 20).toBe(true)
    }
  })

  it('starts from rest: the first frame is tiny, even for a far target', () => {
    const follower = new CameraFollower()
    follower.reset(start)
    const pose = follower.step(1 / 60, target)
    expect(Math.abs(pose.lng - start.lng)).toBeLessThan(Math.abs(target.lng - start.lng) * 0.01)
    expect(pose.pitch).toBeLessThan(0.5)
    expect(pose.zoom - start.zoom).toBeLessThan(0.05)
  })

  it('follows a moving target closely without ever running ahead of it', () => {
    const follower = new CameraFollower()
    follower.reset({...target, lng: -74})
    let lag = 0
    for (let i = 0; i < 600; i += 1) {
      const t = i / 60
      const moving = {...target, lng: -74 + t * 0.0001}
      const pose = follower.step(1 / 60, moving)
      lag = moving.lng - pose.lng
      expect(lag).toBeGreaterThanOrEqual(-1e-9)
    }
    // about 0.28 s behind at 0.0001 deg/s
    expect(lag).toBeLessThan(0.0001 * 0.6)
  })

  it('starts on the target when it has no pose yet', () => {
    const follower = new CameraFollower()
    expect(follower.step(1 / 60, target)).toEqual(target)
  })
})

describe('ReplayController at the route speeds', () => {
  it('plays a hike at 500x faster than at 100x', () => {
    let clock = 0
    const queue: (() => void)[] = []
    const make = () => {
      const c = new ReplayController({now: () => clock, raf: (cb) => queue.push(cb), caf: () => void (queue.length = 0)})
      c.load(routeReplayTrack(Array.from({length: 200}, (_, i): [number, number] => [-74, 40 + i * 0.001]), 'hike'))
      return c
    }
    const run = (speed: 100 | 500) => {
      clock = 0
      const c = make()
      c.setSpeed(speed)
      c.play()
      for (let i = 0; i < 10; i += 1) {
        clock += 100
        queue.splice(0).forEach((cb) => cb())
      }
      return c.getFrame()!.t
    }
    const slow = run(100)
    const fast = run(500)
    expect(fast).toBeGreaterThan(slow * 4)
    expect(fast).toBeLessThan(slow * 6)
  })

  it('plays a bike route at 64x, covering far more ground than at 32x', () => {
    let clock = 0
    const queue: (() => void)[] = []
    const make = () => {
      const c = new ReplayController({now: () => clock, raf: (cb) => queue.push(cb), caf: () => void (queue.length = 0)})
      c.load(routeReplayTrack(Array.from({length: 200}, (_, i): [number, number] => [-74, 40 + i * 0.001]), 'bike'))
      return c
    }
    const run = (speed: 32 | 64) => {
      clock = 0
      const c = make()
      c.setSpeed(speed)
      c.play()
      for (let i = 0; i < 10; i += 1) {
        clock += 100
        queue.splice(0).forEach((cb) => cb())
      }
      return c.getFrame()!.t
    }
    const slow = run(32)
    const fast = run(64)
    expect(fast).toBeGreaterThan(slow * 1.5)
    expect(fast).toBeLessThan(slow * 2.5)
  })

  it('accepts 32x and 64x on a bike route, and ignores invalid speeds', () => {
    const c = new ReplayController()
    c.load(routeReplayTrack([[-74, 40], [-74, 40.01]], 'bike'))
    c.setSpeed(32)
    expect(c.getState().speed).toBe(32)
    c.setSpeed(64)
    expect(c.getState().speed).toBe(64)
    c.setSpeed(100)
    expect(c.getState().speed).toBe(64)
  })

  it('starts a hike at 100x when first loaded', () => {
    const c = new ReplayController()
    c.load(routeReplayTrack([[-74, 40], [-74, 40.01], [-74, 40.02]], 'hike')!)
    expect(c.getState()).toMatchObject({speed: 100, routeActivity: 'hike'})
  })

  it('keeps 1x when switching from a flight to a hike, and resets invalid speed on flight', () => {
    const c = new ReplayController()
    const flight = flightReplayTrack([sample(0, -74, 40, 0), sample(100, -74, 40.01, 50), sample(200, -74, 40.02, 0)])!
    c.load(flight)
    c.setSpeed(1)
    c.load(routeReplayTrack([[-74, 40], [-74, 40.01]], 'hike')!)
    expect(c.getState().speed).toBe(1)
    c.setSpeed(500)
    c.load(flight)
    expect(c.getState().speed).toBe(32)
  })

  it('finishes a long hike at 500x without NaN and fires ended once', () => {
    const hike = routeReplayTrack(
      Array.from({length: 400}, (_, i): [number, number] => [-74, 40 + i * 0.0005]),
      'hike',
    )!
    let clock = 0
    const queue: (() => void)[] = []
    const c = new ReplayController({now: () => clock, raf: (cb) => queue.push(cb), caf: () => void (queue.length = 0)})
    let ended = 0
    c.subscribeEnded(() => (ended += 1))
    c.load(hike)
    c.setSpeed(500)
    c.play()
    for (let i = 0; i < 5000; i += 1) {
      clock += 100
      const batch = queue.splice(0)
      if (batch.length === 0 && !c.getState().playing) break
      batch.forEach((cb) => cb())
    }
    const frame = c.getFrame()!
    expect(Number.isFinite(frame.t)).toBe(true)
    expect(Number.isFinite(frame.fraction)).toBe(true)
    expect(frame.fraction).toBe(1)
    expect(c.getState().playing).toBe(false)
    expect(ended).toBe(1)
  })
})

describe('ReplayController', () => {
  function rig() {
    let clock = 0
    const queue: (() => void)[] = []
    const controller = new ReplayController({
      now: () => clock,
      raf: (cb) => queue.push(cb),
      caf: () => {
        queue.length = 0
      },
    })
    const advance = (ms: number, frames = 1) => {
      for (let i = 0; i < frames; i += 1) {
        clock += ms / frames
        const next = queue.splice(0)
        next.forEach((cb) => cb())
      }
    }
    return {controller, advance}
  }
  const flight = () => flightReplayTrack([sample(0, -74, 40, 0), sample(100, -74, 40.01, 50), sample(200, -74, 40.02, 0)])!

  it('starts paused and hidden, at a speed that suits the length', () => {
    const {controller} = rig()
    controller.load(flight())
    expect(controller.getState()).toMatchObject({hasTrack: true, playing: false, visible: false, speed: 32, kind: 'flight'})
  })

  it('plays in real time scaled by the speed', () => {
    const {controller, advance} = rig()
    controller.load(flight())
    controller.setSpeed(32)
    controller.play()
    advance(2000, 20) // 2 s of wall time -> 64 s of flight
    expect(controller.getFrame()!.t).toBeCloseTo(64, 0)
    expect(controller.getState()).toMatchObject({playing: true, visible: true})
  })

  it('does not leap after a slow frame', () => {
    const {controller, advance} = rig()
    controller.load(flight())
    controller.setSpeed(1)
    controller.play()
    advance(5000, 1) // one frame after 5 s asleep
    expect(controller.getFrame()!.t).toBeLessThanOrEqual(0.26)
  })

  it('pauses, resumes from where it was, and stops at the end', () => {
    const {controller, advance} = rig()
    controller.load(flight())
    controller.setSpeed(32)
    controller.play()
    advance(1000, 10) // 32 s
    controller.pause()
    const paused = controller.getFrame()!.t
    advance(1000, 10)
    expect(controller.getFrame()!.t).toBe(paused)
    controller.play()
    advance(20000, 400)
    expect(controller.getState().playing).toBe(false)
    expect(controller.getFrame()!.fraction).toBe(1)
    controller.play() // at the end, play starts over
    expect(controller.getFrame()!.t).toBe(0)
    expect(controller.getState().playing).toBe(true)
  })

  it('scrubbing pauses, shows the marker, and moves it', () => {
    const {controller, advance} = rig()
    controller.load(flight())
    controller.setSpeed(32)
    controller.play()
    advance(500, 5)
    controller.seekSeconds(100)
    expect(controller.getState()).toMatchObject({playing: false, visible: true})
    expect(controller.getFrame()!.lat).toBeCloseTo(40.01, 5)
    advance(1000, 10)
    expect(controller.getFrame()!.t).toBe(100) // stays put
    controller.seekFraction(0.25)
    expect(controller.getFrame()!.t).toBe(50)
    controller.seekMeters(controller.getTrack()!.lengthMeters)
    expect(controller.getFrame()!.fraction).toBe(1)
    controller.seekSeconds(-5)
    expect(controller.getFrame()!.t).toBe(0)
  })

  it('sends a frame for every tick and for every seek, to every listener, until unsubscribed', () => {
    const {controller, advance} = rig()
    controller.load(flight())
    const a: ReplayFrame[] = []
    const stop = controller.subscribeFrames((f) => a.push(f))
    controller.seekSeconds(10)
    controller.play()
    advance(100, 4)
    expect(a.length).toBeGreaterThanOrEqual(5)
    stop()
    const count = a.length
    advance(100, 4)
    expect(a.length).toBe(count)
  })

  it('tells state listeners only when something they show changes, not on every frame', () => {
    const {controller, advance} = rig()
    controller.load(flight())
    let changes = 0
    controller.subscribeState(() => (changes += 1))
    controller.play()
    const afterPlay = changes
    advance(1000, 20)
    expect(changes).toBe(afterPlay)
    controller.setSpeed(1)
    expect(changes).toBe(afterPlay + 1)
    controller.setSpeed(1)
    expect(changes).toBe(afterPlay + 1)
  })

  it('follows the camera until the person takes over, and a re-center resumes it', () => {
    const {controller} = rig()
    controller.load(flight())
    controller.play()
    expect(controller.getState().following).toBe(true)
    controller.releaseCamera()
    expect(controller.getState().following).toBe(false)
    controller.recenter()
    expect(controller.getState().following).toBe(true)
  })

  it('never follows by itself with reduced motion, and re-center does nothing', () => {
    const {controller} = rig()
    controller.setReducedMotion(true)
    controller.load(flight())
    controller.play()
    expect(controller.getState()).toMatchObject({following: false, reducedMotion: true})
    controller.recenter()
    expect(controller.getState().following).toBe(false)
  })

  it('loading another path (or none) starts over', () => {
    const {controller} = rig()
    controller.load(flight())
    controller.play()
    controller.load(null)
    expect(controller.getState()).toMatchObject({hasTrack: false, playing: false, visible: false})
    expect(controller.getFrame()).toBeNull()
    controller.play() // nothing to play: no effect
    expect(controller.getState().playing).toBe(false)
  })

  it('says when a replay plays to its end, once, and not for a pause, a scrub or a reload', () => {
    const {controller, advance} = rig()
    controller.load(flight())
    let ended = 0
    controller.subscribeEnded(() => (ended += 1))
    controller.setSpeed(32)
    controller.play()
    advance(2000, 40)
    controller.pause()
    controller.seekFraction(1)
    controller.load(flight())
    expect(ended).toBe(0)
    controller.setSpeed(32)
    controller.play()
    advance(20000, 400)
    expect(ended).toBe(1)
    expect(controller.getState().playing).toBe(false)
    advance(5000, 50)
    expect(ended).toBe(1)
  })

  it('holds the clock still while keeping frames coming, then sets off', () => {
    const {controller, advance} = rig()
    controller.load(flight())
    controller.setSpeed(32)
    controller.play()
    controller.hold(1000)
    const frames: number[] = []
    controller.subscribeFrames((f) => frames.push(f.t))
    advance(900, 9)
    expect(controller.getFrame()!.t).toBe(0)
    expect(frames.length).toBeGreaterThan(3) // still sending frames (the camera is flying in)
    advance(2000, 20)
    expect(controller.getFrame()!.t).toBeGreaterThan(16)
  })

  it('a pause cancels a hold', () => {
    const {controller, advance} = rig()
    controller.load(flight())
    controller.play()
    controller.hold(5000)
    controller.pause()
    controller.play()
    advance(1000, 10)
    expect(controller.getFrame()!.t).toBeGreaterThan(0)
  })

  it('hide() takes the marker away but keeps the path', () => {
    const {controller} = rig()
    controller.load(flight())
    controller.seekSeconds(50)
    controller.hide()
    expect(controller.getState()).toMatchObject({visible: false, playing: false, hasTrack: true})
    expect(controller.getFrame()!.t).toBe(0)
  })
})

describe('course windows', () => {
  const track = routeReplayTrack(
    [
      [0, 0],
      [0, 0.01],
      [0.01, 0.01],
    ],
    'bike',
  )!

  it('craft window is shorter than the camera window at street scale', () => {
    const mpp = 0.5
    expect(craftCourseWindow(mpp)).toBeLessThan(cameraCourseWindow(mpp))
    expect(craftCourseWindow(mpp)).toBeCloseTo(30, 0)
  })

  it('courseOver returns a bearing along the path', () => {
    const meters = track.lengthMeters / 2
    const course = courseOver(track, meters, 40)
    expect(course).not.toBeNull()
    expect(course!).toBeGreaterThan(0)
    expect(course!).toBeLessThan(180)
  })
})

describe('replay follow padding', () => {
  it('centers the focal point in the open map when focus fraction is 0.5', () => {
    const h = 844
    const top = 118
    const bottom = 320
    const open = openMapHeight(h, top, bottom)
    const padding = replayFollowPadding({
      mapHeight: h,
      topChromeInset: top,
      bottomInset: bottom,
      verticalFocusFraction: 0.5,
    })
    const focalY = (h - padding.bottom + padding.top) / 2
    expect(focalY).toBeCloseTo(top + open / 2, 5)
    expect(padding.top).toBe(top)
    expect(padding.bottom).toBe(bottom)
  })

  it('shifts the focal point downward for elevated flight replay', () => {
    const h = 800
    const top = 112
    const bottom = 72
    const open = openMapHeight(h, top, bottom)
    const padding = replayFollowPadding({
      mapHeight: h,
      topChromeInset: top,
      bottomInset: bottom,
      verticalFocusFraction: FLIGHT_REPLAY_FOCUS_FRACTION,
    })
    const focalY = (h - padding.bottom + padding.top) / 2
    expect(focalY).toBeGreaterThan(top + open * 0.55)
    expect(focalY).toBeLessThan(top + open * 0.62)
    expect(replayFocusFraction('flight', true)).toBe(FLIGHT_REPLAY_FOCUS_FRACTION)
  })

  it('matches desktop and phone viewport shapes', () => {
    const desktop = replayFollowPadding({
      mapHeight: 800,
      topChromeInset: 100,
      bottomInset: 56,
      desktopInsetLeft: 0,
      verticalFocusFraction: 0.58,
    })
    expect(desktop.left).toBeGreaterThanOrEqual(32)

    const phone = replayFollowPadding({
      mapHeight: 844,
      topChromeInset: 120,
      bottomInset: 300,
      verticalFocusFraction: FLIGHT_REPLAY_FOCUS_FRACTION,
    })
    const open = openMapHeight(844, 120, 300)
    const focalY = (844 - phone.bottom + phone.top) / 2
    expect((focalY - 120) / open).toBeCloseTo(FLIGHT_REPLAY_FOCUS_FRACTION, 2)
  })

  it('offsets look-at forward for chase framing', () => {
    const ahead = flightChaseLookAheadMeters(40.7, 17.15, 62)
    expect(ahead).toBeGreaterThanOrEqual(40)
    expect(ahead).toBeLessThan(200)
    const start = {lng: -74, lat: 40.7}
    const shifted = offsetLngLatMeters(start, 90, ahead)
    expect(shifted.lng).toBeGreaterThan(start.lng)
    expect(shifted.lat).toBeCloseTo(start.lat, 5)
  })
})

describe('framed follow camera', () => {
  const track = flightReplayTrack(
    Array.from({length: 20}, (_, i) => ({
      t: i,
      lng: -105 + i * 0.001,
      lat: 39 + i * 0.0005,
      height: 50,
      speed: 8,
      heading: 90,
      gimbalPitch: 0,
      battery: 90,
      mode: 'P',
    })),
  )!

  it('keeps the anchor still inside the deadzone', () => {
    const anchor = {lng: -105, lat: 39}
    const near = {lng: -105.00005, lat: 39.00002}
    const deadzone = followDeadzoneMeters(39, 16, 1280)
    expect(nudgeFramedCenter(anchor, near, deadzone)).toEqual(anchor)
  })

  it('nudges the anchor only when the drone leaves the deadzone', () => {
    const anchor = {lng: -105, lat: 39}
    const far = {lng: -104.99, lat: 39.01}
    const deadzone = 80
    const moved = nudgeFramedCenter(anchor, far, deadzone, 1)
    expect(moved.lng).toBeGreaterThan(anchor.lng)
    expect(moved.lat).toBeGreaterThan(anchor.lat)
    const distBefore = Math.hypot(far.lng - anchor.lng, far.lat - anchor.lat)
    const distAfter = Math.hypot(far.lng - moved.lng, far.lat - moved.lat)
    expect(distAfter).toBeLessThan(distBefore)
  })

  it('picks a stable initial bearing from the path', () => {
    const bearing = initialFollowBearing(track, 16, 39)
    expect(bearing).toBeGreaterThan(0)
    expect(bearing).toBeLessThan(180)
    expect(initialFollowBearing(track, 16, 39)).toBeCloseTo(bearing, 5)
  })

  it('does not chase a changing bearing once the camera has settled', () => {
    const follower = new CameraFollower()
    const locked: CameraPose = {lng: -74, lat: 40, elevation: 300, bearing: 42, pitch: 66, zoom: 16}
    follower.reset({...locked, bearing: 42})
    for (let i = 0; i < 200; i += 1) follower.step(1 / 60, locked)
    for (let deg = 0; deg < 120; deg += 15) {
      const wobble = {...locked, lng: locked.lng + deg * 1e-6, bearing: 42}
      const pose = follower.step(1 / 60, wobble)
      expect(Math.abs(shortestAngleDelta(pose.bearing, 42))).toBeLessThan(0.5)
    }
  })
})

describe('craft models', () => {
  it('maps route activity to a visual', () => {
    expect(craftVisualForRouteActivity('bike')).toBe('bike')
    expect(craftVisualForRouteActivity('hike')).toBe('hike')
    expect(craftVisualForRouteActivity('run')).toBe('hike')
    expect(CRAFT_MODELS.hike.url).toBe('/flyover/hike.glb')
    expect(CRAFT_MODELS.hike.yawMode).toBe('nose-x')
    expect(CRAFT_MODELS.hike.referenceLengthM).toBe(1.72)
    expect(CRAFT_MODELS.hike.scaleFloor).toBe(1)
    expect(CRAFT_MODELS.flight.url).toBe('/flyover/mini3.glb')
  })

  it('flat-y yaw points the arrow tip along bearing (layer −Y = north on map)', () => {
    const north = flatTipDirection(0)
    expect(north.x).toBeCloseTo(0, 5)
    expect(north.y).toBeCloseTo(1, 5)
    const east = flatTipDirection(90)
    expect(east.x).toBeCloseTo(1, 5)
    expect(east.y).toBeCloseTo(0, 5)
    const south = flatTipDirection(180)
    expect(south.x).toBeCloseTo(0, 5)
    expect(south.y).toBeCloseTo(-1, 5)
    expect(craftHolderYawRad(0, 'flat-y')).toBeCloseTo(Math.PI, 10)
    expect(craftHolderYawRad(90, 'flat-y')).toBeCloseTo(Math.PI / 2, 5)
    expect(craftHolderYawRad(0, 'nose-z')).toBeCloseTo(Math.PI, 5)
  })

  it('DOM marker rotation matches clockwise course', () => {
    expect(domMarkerHeadingDeg(90)).toBe(90)
    expect(domMarkerHeadingDeg(-10)).toBe(350)
  })

  it('mini3 rotor spin signs alternate on diagonal pairs', () => {
    expect(MINI3_ROTOR_NODE_NAMES).toHaveLength(4)
    expect(flightRotorSpinSign(0)).toBe(1)
    expect(flightRotorSpinSign(3)).toBe(1)
    expect(flightRotorSpinSign(1)).toBe(-1)
    expect(flightRotorSpinSign(2)).toBe(-1)
  })

  it('advances prop angle with clamped dt', () => {
    const a0 = advanceFlightRotorAngle(0, 0.016)
    expect(a0).toBeCloseTo(FLIGHT_ROTOR_RAD_PER_SEC * 0.016, 6)
    const a1 = advanceFlightRotorAngle(1, 0.2)
    expect(a1).toBeCloseTo(1 + FLIGHT_ROTOR_RAD_PER_SEC * 0.05, 6)
    expect(advanceFlightRotorAngle(2, -1)).toBe(2)
  })

  it('keeps craft readable on screen at follow zoom', () => {
    const mpp = (78271.517 * Math.cos((45 * Math.PI) / 180)) / 2 ** 17.15
    const px = craftScreenPx(mpp, CRAFT_MODELS.flight)
    expect(px).toBeGreaterThan(48)
    expect(px).toBeLessThan(80)
    expect(craftScaleMultiplier(mpp, CRAFT_MODELS.flight)).toBeGreaterThan(1)
  })

  it('sizes the hiker 70–90 px tall at 32× route follow (zoom 15.2)', () => {
    const mpp = (78271.517 * Math.cos((42.1 * Math.PI) / 180)) / 2 ** 15.2
    const apparent = craftApparentScreenPx(mpp, CRAFT_MODELS.hike)
    expect(apparent).toBeGreaterThanOrEqual(70)
    expect(apparent).toBeLessThanOrEqual(90)
  })

  it('caps the hiker near 110 px when zoomed in and keeps ≥40 px zoomed out', () => {
    const lat = 42.1
    const mppIn = (78271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** 18.6
    const mppOut = (78271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** 14.8
    const tall = craftApparentScreenPx(mppIn, CRAFT_MODELS.hike)
    const small = craftApparentScreenPx(mppOut, CRAFT_MODELS.hike)
    expect(tall).toBeLessThanOrEqual(112)
    expect(small).toBeGreaterThanOrEqual(40)
  })
})

describe('browsePoseAfterExit', () => {
  const pose = {lng: -74, lat: 40, elevation: 120, bearing: 45, pitch: 66, zoom: 16}

  it('flattens to browse 2D when the toggle is off', () => {
    const out = browsePoseAfterExit(pose, false)
    expect(out.pitch).toBe(0)
    expect(out.bearing).toBe(0)
    expect(out.lng).toBe(pose.lng)
  })

  it('uses normal 3D browse tilt when the toggle is on', () => {
    const out = browsePoseAfterExit(pose, true)
    expect(out.pitch).toBe(62)
    expect(out.bearing).toBe(45)
  })
})

describe('followView', () => {
  it('raises and flattens the camera on fast route replay', () => {
    const slow = followView('route', 1)
    const mid = followView('route', 100)
    const fast = followView('route', 500)
    expect(mid.zoom).toBeLessThan(slow.zoom)
    expect(mid.pitch).toBeLessThan(slow.pitch)
    expect(followView('route', 32)).toEqual(mid)
    expect(fast.zoom).toBeLessThan(mid.zoom)
    expect(fast.pitch).toBeLessThan(mid.pitch)
    expect(followView('route', 64)).toEqual(fast)
  })

  it('keeps flight follow settings across speeds', () => {
    const a = followView('flight', 1)
    const b = followView('flight', 64)
    expect(a).toEqual(b)
  })

  it('uses top-down pitch in 2D flyover', () => {
    expect(followView('flight', 1, false).pitch).toBe(0)
    expect(followView('route', 64, false).pitch).toBe(0)
    expect(followView('route', 64, false).zoom).toBeLessThan(followView('route', 1, false).zoom)
  })
})

describe('johnFollowView', () => {
  it('matches 3D presets when tilted', () => {
    expect(johnFollowView(150, true).pitch).toBe(72)
  })

  it('flattens for 2D follow', () => {
    const flat = johnFollowView(150, false)
    expect(flat.pitch).toBe(0)
    expect(flat.zoom).toBeLessThan(johnFollowView(150, true).zoom)
  })
})
