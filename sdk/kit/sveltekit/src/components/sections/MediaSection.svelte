<script lang="ts">
  import Media from '../Media.svelte'
  import type { Props } from './props.ts'

  const { media, caption, width }: Props<'mediaSection'> = $props()
</script>

<figure class={width === 'full' ? '' : 'wrap'}>
  <Media value={media} class="w-full" />
  {#if caption}
    <figcaption class={['text-soft mt-3 text-sm', width === 'full' && 'wrap']}>{caption}</figcaption>
  {/if}
</figure>
