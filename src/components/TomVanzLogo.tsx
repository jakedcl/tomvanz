type Props = {
  siteName: string
  className?: string
}

/** Header logo sized for map chrome (~2× retina). */
export function TomVanzLogo({siteName, className = 'h-5 w-auto md:h-7'}: Props) {
  return (
    <picture>
      <source srcSet="/tom-vanz-logo.webp" type="image/webp" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/tom-vanz-logo-map.png" alt={siteName} width={120} height={40} className={className} />
    </picture>
  )
}