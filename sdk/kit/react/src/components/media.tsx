import type { Media as MediaValue, Picture as PictureValue } from '../../sanity/types.ts'
import { imageSource } from '../server/image.ts'

type PictureProps = {
  value: PictureValue | null | undefined
  /** Width divided by height. The hotspot stays in the picture. */
  ratio?: number
  sizes?: string
  /** For the first image of a page. */
  first?: boolean
  className?: string
  transition?: string
}

export function Picture({ value, ratio, sizes = '100vw', first, className, transition }: PictureProps) {
  const source = imageSource(value, ratio)
  if (!source) return null
  return (
    <img
      src={source.src}
      srcSet={source.srcSet}
      sizes={source.srcSet && sizes}
      width={source.width}
      height={source.height}
      alt={value?.alt ?? ''}
      loading={first ? 'eager' : 'lazy'}
      fetchPriority={first ? 'high' : undefined}
      decoding="async"
      className={className}
      style={{
        ...(ratio && { aspectRatio: ratio, objectFit: 'cover' }),
        ...(value?.asset?.preview && { backgroundImage: `url(${value.asset.preview})`, backgroundSize: 'cover' }),
        ...(transition && { viewTransitionName: transition }),
      }}
    />
  )
}

/** Image, Mux video, Rive or Lottie. The space is reserved before the file arrives. */
export function Media({ value, ...picture }: Omit<PictureProps, 'value'> & { value: MediaValue | null | undefined }) {
  if (!value) return null
  const still = <Picture value={value.image} {...picture} />
  // kit:mux
  if (value.kind === 'mux') {
    if (!value.video?.playbackId) return still
    return (
      <site-media
        kind="mux"
        src={value.video.playbackId}
        loop={value.loop ? 'true' : undefined}
        label={value.image?.alt ?? undefined}
        style={{ aspectRatio: value.video.ratio?.replace(':', ' / ') ?? '16 / 9' }}
      >
        {still}
      </site-media>
    )
  }
  // /kit:mux
  if (value.kind === 'image' || !value.file) return still
  return (
    <site-media
      kind={value.kind}
      src={value.file}
      loop={value.loop ? 'true' : undefined}
      label={value.image?.alt ?? undefined}
      style={{ aspectRatio: `${value.width ?? 16} / ${value.height ?? 9}` }}
    >
      {still}
    </site-media>
  )
}
