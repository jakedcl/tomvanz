/** Stable map UI dates — en-US + Eastern, same on server and client for Tom's map content. */
export const MAP_DATE_TIME_ZONE = 'America/New_York'

const mapDateFormat = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: MAP_DATE_TIME_ZONE,
})

export function formatMapDate(value?: string): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return mapDateFormat.format(date)
}