<script lang="ts">
  import Picture from '../Picture.svelte'
  import Heading from './Heading.svelte'
  import type { Props } from './props.ts'

  const { heading, items }: Props<'gallery'> = $props()
</script>

<div class="wrap">
  <Heading {heading} />
  <ul class="grid grid-cols-2 gap-4 md:grid-cols-3">
    {#each items as item}
      <li><Picture value={item} ratio={1} sizes="(min-width: 48rem) 33vw, 50vw" class="w-full rounded" /></li>
    {/each}
  </ul>
</div>
