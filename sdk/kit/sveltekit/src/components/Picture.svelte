<script lang="ts">
  import type { Picture } from '../../sanity/types.ts'
  import { imageSource } from '../server/image.ts'

  type Props = {
    value: Picture | null | undefined
    /** Width divided by height. The hotspot stays in the picture. */
    ratio?: number
    sizes?: string
    /** For the first image of a page. */
    first?: boolean
    class?: string
    transition?: string
  }
  const { value, ratio, sizes = '100vw', first, class: className, transition }: Props = $props()
  const source = $derived(imageSource(value, ratio))
  const preview = $derived(value?.asset?.preview)
</script>

{#if source}
  <img
    src={source.src}
    srcset={source.srcSet}
    sizes={source.srcSet && sizes}
    width={source.width}
    height={source.height}
    alt={value?.alt ?? ''}
    loading={first ? 'eager' : 'lazy'}
    fetchpriority={first ? 'high' : undefined}
    decoding="async"
    class={className}
    style:aspect-ratio={ratio}
    style:object-fit={ratio && 'cover'}
    style:background-image={preview && `url(${preview})`}
    style:background-size={preview && 'cover'}
    style:view-transition-name={transition}
  />
{/if}
