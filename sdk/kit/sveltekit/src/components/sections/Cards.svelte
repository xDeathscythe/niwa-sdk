<script lang="ts">
  import Picture from '../Picture.svelte'
  import SiteLink from '../SiteLink.svelte'
  import Heading from './Heading.svelte'
  import type { Props } from './props.ts'

  const { heading, text, items }: Props<'cards'> = $props()
</script>

<div class="wrap">
  <Heading {heading} {text} />
  <ul class="grid gap-x-8 gap-y-12 md:grid-cols-3">
    {#each items as item}
      <li class="border-ink border-t pt-5">
        <Picture value={item.image} ratio={3 / 2} sizes="(min-width: 48rem) 33vw, 100vw" class="mb-5 w-full rounded" />
        <h3 class="title-3">{item.heading}</h3>
        {#if item.text}
          <p class="text-soft mt-2">{item.text}</p>
        {/if}
        {#if item.link}
          <p class="mt-4"><SiteLink value={item.link} class="text-link" /></p>
        {/if}
      </li>
    {/each}
  </ul>
</div>
