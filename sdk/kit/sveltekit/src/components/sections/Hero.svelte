<script lang="ts">
  import Buttons from '../Buttons.svelte'
  import Media from '../Media.svelte'
  import type { Props } from './props.ts'

  const { heading, text, links, media, layout = 'split' }: Props<'hero'> = $props()
</script>

{#snippet copy()}
  <div class={layout === 'text' ? 'max-w-4xl' : 'max-w-2xl'}>
    <h1 class="title-1">{heading}</h1>
    {#if text}
      <p class="lead mt-6">{text}</p>
    {/if}
    <Buttons value={links} />
  </div>
{/snippet}

{#if layout === 'text' || !media}
  <div class="wrap pt-20 pb-10 md:pt-28">{@render copy()}</div>
{:else if layout === 'cover'}
  <div>
    <div class="wrap pt-16 pb-12 md:pt-24">{@render copy()}</div>
    <Media value={media} ratio={21 / 9} first class="w-full" />
  </div>
{:else}
  <div class="wrap grid items-center gap-12 pt-14 md:grid-cols-[1.1fr_1fr] md:pt-20">
    {@render copy()}
    <Media value={media} ratio={4 / 5} first sizes="(min-width: 48rem) 45vw, 100vw" class="w-full rounded" />
  </div>
{/if}
