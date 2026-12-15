export default function MapLoading() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-[#0a0a0b] text-[15px] text-white/75">
      <div className="tv-skeleton h-4 w-32 rounded-full" aria-hidden />
      <p>Loading map</p>
    </div>
  )
}
