import {createImageUrlBuilder, type SanityImageSource} from '@sanity/image-url'
import {client} from './client'

const builder = createImageUrlBuilder(client)

export function urlFor(source: SanityImageSource) {
  return builder.image(source)
}

/** Map pin marker (~28px css, 2–3× for retina). */
export function mapMarkerThumbUrl(source: SanityImageSource) {
  return urlFor(source).width(84).height(84).fit('crop').auto('format').quality(70).url()
}

/** Strip portrait card (~88–104px wide on screen, 2× asset). */
export function stripPortraitThumbUrl(source: SanityImageSource) {
  return urlFor(source).width(240).height(300).fit('crop').auto('format').quality(70).url()
}

/** Pile / landscape strip card. */
export function stripLandscapeThumbUrl(source: SanityImageSource) {
  return urlFor(source).width(240).height(165).fit('crop').auto('format').quality(70).url()
}

type ImageWithAlt = {
  alt?: string | null
}

/** Prefer explicit alt text on the image; otherwise use the document title or other fallback. */
export function sanityImageAlt(image: ImageWithAlt | undefined, fallback: string): string {
  const alt = image?.alt?.trim()
  return alt || fallback
}

const CARD_WIDTHS = [340, 680, 1000] as const
const LIGHTBOX_WIDTHS = [1000, 1600, 2400] as const

type ImageDims = {width?: number; height?: number; aspectRatio?: number}

function assetDimensions(source: SanityImageSource): ImageDims | undefined {
  if (!source || typeof source !== 'object') return undefined
  const asset = 'asset' in source ? (source as {asset?: unknown}).asset : undefined
  if (!asset || typeof asset !== 'object') return undefined
  const metadata =
    'metadata' in asset ? (asset as {metadata?: {dimensions?: ImageDims}}).metadata : undefined
  return metadata?.dimensions
}

/** Width / height when Sanity asset metadata is on the image (see mapQuery). */
export function sanityImageAspectRatio(source: SanityImageSource): number | undefined {
  const dims = assetDimensions(source)
  if (dims?.width && dims?.height && dims.width > 0 && dims.height > 0) {
    return dims.width / dims.height
  }
  if (dims?.aspectRatio && dims.aspectRatio > 0) return dims.aspectRatio
  return undefined
}

function srcSetMaxWidths(source: SanityImageSource, widths: readonly number[]) {
  const urls = widths.map((w) => ({
    w,
    url: urlFor(source).width(w).auto('format').quality(85).fit('max').url(),
  }))
  const mid = urls[Math.min(1, urls.length - 1)] ?? urls[0]
  return {
    src: mid.url,
    srcSet: urls.map(({w, url}) => `${url} ${w}w`).join(', '),
  }
}

/** Responsive URLs for map popups and collapsed previews (uncropped, native aspect). */
export function infoCardCoverImage(source: SanityImageSource) {
  const {src, srcSet} = srcSetMaxWidths(source, CARD_WIDTHS)
  return {
    src,
    srcSet,
    sizes: 'min(340px, calc(100vw - 24px))',
    aspectRatio: sanityImageAspectRatio(source),
  }
}

/** The photo preview in the details panel (before "View full size"): panel width on desktop, sheet width on phones. */
export function infoCardPanelPreviewImage(source: SanityImageSource) {
  return {...infoCardCoverImage(source), sizes: '(min-width: 768px) 560px, 100vw'}
}

/** Responsive URLs for the full-size lightbox view. */
export function infoCardLightboxImage(source: SanityImageSource) {
  const urls = LIGHTBOX_WIDTHS.map((w) => ({w, url: urlFor(source).width(w).auto('format').quality(85).fit('max').url()}))
  const mid = urls[1] ?? urls[0]
  return {
    src: mid.url,
    srcSet: urls.map(({w, url}) => `${url} ${w}w`).join(', '),
    sizes: '100vw',
  }
}

/** Full-res URLs sized for an expanded desktop panel or edge-to-edge phone sheet. */
export function infoCardPanelExpandedImage(source: SanityImageSource) {
  const base = infoCardLightboxImage(source)
  return {
    ...base,
    sizes: '(min-width: 768px) min(960px, calc(100vw - 120px)), 100vw',
  }
}
