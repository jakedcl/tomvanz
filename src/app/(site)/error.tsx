'use client'

// Anything unexpected on a site page lands here instead of a blank screen.
export default function SiteError({
  reset,
}: {
  error: Error & {digest?: string}
  reset: () => void
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#0a0a0b] p-6 text-center text-[15px] text-white">
      <p>Something went wrong loading this page.</p>
      <p className="max-w-sm text-white/75">It’s probably temporary. Try again in a moment.</p>
      <button type="button" onClick={reset} className="tv-glass-1 min-h-11 rounded-full px-5 font-semibold">
        Reload
      </button>
    </div>
  )
}
