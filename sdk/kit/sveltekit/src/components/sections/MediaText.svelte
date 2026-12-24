<script lang="ts">
  import Buttons from '../Buttons.svelte'
  import Media from '../Media.svelte'
  import RichText from '../RichText.svelte'
  import type { Props } from './props.ts'

  const { heading, body, links, media, side }: Props<'mediaText'> = $props()
</script>

<div class="wrap grid items-center gap-12 md:grid-cols-2">
  <div class={side === 'left' ? 'md:order-last' : ''}>
    <h2 class="title-2">{heading}</h2>
    <RichText value={body} class="mt-5" />
    <Buttons value={links} />
  </div>
  <Media value={media} ratio={4 / 3} sizes="(min-width: 48rem) 50vw, 100vw" class="w-full rounded" />
</div>
