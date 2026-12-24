<!-- @component Image, Mux video, Rive or Lottie. The space is reserved before the file arrives. -->
<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import type { Media } from '../../sanity/types.ts'
  import Picture from './Picture.svelte'

  type Props = Omit<ComponentProps<typeof Picture>, 'value'> & { value: Media | null | undefined }
  const { value, ...picture }: Props = $props()

  const { src, ratio } = $derived.by(() => {
    // kit:mux
    if (value?.kind === 'mux')
      return { src: value.video?.playbackId, ratio: value.video?.ratio?.replace(':', ' / ') ?? '16 / 9' }
    // /kit:mux
    return { src: value?.kind !== 'image' && value?.file, ratio: `${value?.width ?? 16} / ${value?.height ?? 9}` }
  })
  // Svelte writes an attribute named loop without its value. Capitals mean the same in HTML and keep it.
  const loop = $derived(value?.loop ? { LOOP: 'true' } : {})
</script>

{#if src}
  <site-media kind={value?.kind} {src} {...loop} label={value?.image?.alt ?? undefined} style:aspect-ratio={ratio}>
    <Picture value={value?.image} {...picture} />
  </site-media>
{:else}
  <Picture value={value?.image} {...picture} />
{/if}
