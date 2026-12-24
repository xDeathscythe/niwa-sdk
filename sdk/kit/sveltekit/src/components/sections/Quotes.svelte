<script lang="ts">
  import Picture from '../Picture.svelte'
  import Heading from './Heading.svelte'
  import type { Props } from './props.ts'

  const { heading, items }: Props<'quotes'> = $props()
</script>

<div class="wrap">
  <Heading {heading} />
  <div class={['grid gap-10', items.length > 1 && 'md:grid-cols-2']}>
    {#each items as item}
      <figure>
        <blockquote class="font-display text-2xl leading-snug">{item.quote}</blockquote>
        <figcaption class="text-soft mt-5 flex items-center gap-3">
          <Picture value={item.image} ratio={1} sizes="3rem" class="size-12 rounded-full" />
          <span><span class="text-ink block">{item.person}</span>{item.position}</span>
        </figcaption>
      </figure>
    {/each}
  </div>
</div>
