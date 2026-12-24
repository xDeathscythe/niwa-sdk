import { createImageUrlBuilder } from '@sanity/image-url'
import { dataset, projectId } from '../../sanity/project.ts'
import type { Picture } from '../../sanity/types.ts'

const builder = createImageUrlBuilder({ projectId: projectId || 'demo', dataset })
const sizes = [400, 640, 828, 1200, 1600, 2000, 2600]

/** Addresses of one image in several widths, cut the way the editor set it. */
export function imageSource(picture: Picture | null | undefined, ratio?: number) {
  const asset = picture?.asset
  if (!asset) return null
  const crop = picture?.crop ?? { top: 0, bottom: 0, left: 0, right: 0 }
  const fullWidth = Math.round(asset.width * (1 - crop.left - crop.right))
  const fullHeight = Math.round(asset.height * (1 - crop.top - crop.bottom))
  const height = (width: number) => Math.round(ratio ? width / ratio : (width * fullHeight) / fullWidth)
  const at = (width: number) => {
    // Seed images are plain files without a resizing service.
    if (asset.url.startsWith('/')) return asset.url
    return builder
      .image({ asset: { _ref: asset._id }, crop, hotspot: picture?.hotspot ?? undefined } as object)
      .width(width)
      .height(height(width))
      .fit('crop')
      .auto('format')
      .url()
  }
  const widths = sizes.filter((size) => size < fullWidth).concat(Math.min(fullWidth, sizes[sizes.length - 1]))
  const width = Math.min(fullWidth, 1600)
  return {
    src: at(width),
    srcSet: asset.url.startsWith('/')
      ? undefined
      : [...new Set(widths)].map((size) => `${at(size)} ${size}w`).join(', '),
    width,
    height: height(width),
    at,
  }
}

/** 1200 by 630 around the hotspot, for link previews. */
export const shareImage = (picture: Picture | null | undefined) => {
  const url = imageSource(picture, 1200 / 630)?.at(1200)
  return url && { url, width: 1200, height: 630, alt: picture?.alt ?? '' }
}
