<script lang="ts">
  import Picture from '../Picture.svelte'
  import type { Props } from './props.ts'

  const { heading, items }: Props<'logos'> = $props()
</script>

<div class="wrap">
  {#if heading}
    <h2 class="text-soft mb-8">{heading}</h2>
  {/if}
  <ul class="flex flex-wrap items-center gap-x-12 gap-y-8">
    {#each items as item}
      <li><Picture value={item} sizes="10rem" class="h-9 w-auto" /></li>
    {/each}
  </ul>
</div>
