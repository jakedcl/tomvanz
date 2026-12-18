import {FLIGHT_PATH_COLOR} from '@/lib/flight-color'
import {footRouteDashed, trackColor, type TrackActivity} from '@/lib/track-color'

export type MapItemIconKind = 'flight' | 'bike' | 'hike' | 'run' | 'other'

/** Icon tile for flights and routes in detail cards (not a photo placeholder). */
export function MapItemIcon({
  kind,
  accent,
  activity,
  dashed,
  className = 'h-full w-full',
}: {
  kind: 'flight' | 'track'
  accent: string
  activity?: TrackActivity | string
  dashed?: boolean
  className?: string
}) {
  const trackKind: MapItemIconKind =
    kind === 'flight'
      ? 'flight'
      : activity === 'bike'
        ? 'bike'
        : activity === 'hike'
          ? 'hike'
          : activity === 'run'
            ? 'run'
            : 'other'
  const act: TrackActivity =
    activity === 'bike' || activity === 'hike' || activity === 'run' ? activity : 'other'
  const color = kind === 'flight' ? accent || FLIGHT_PATH_COLOR : trackColor(act)
  const routeDashed = dashed ?? (kind === 'track' && footRouteDashed(act))

  return (
    <div
      className={`flex items-center justify-center ${className}`}
      style={{background: `linear-gradient(160deg, ${color} 0%, #1a1a1a 85%)`}}
      aria-hidden
    >
      <svg viewBox="0 0 44 44" className="h-[70%] w-[70%]">
        {trackKind === 'flight' ? (
          <path
            d="M8 28 C16 12, 22 34, 28 20 S36 10, 38 16"
            fill="none"
            stroke="white"
            strokeOpacity="0.9"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        ) : (
          <>
            <path
              d="M9 31 C13 14, 20 36, 25 22 S33 12, 35 14"
              fill="none"
              stroke="white"
              strokeOpacity="0.9"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeDasharray={routeDashed ? '5 4' : undefined}
            />
            <circle cx="9" cy="31" r="3" fill="white" />
            <circle cx="35" cy="14" r="3" fill="white" />
          </>
        )}
      </svg>
    </div>
  )
}