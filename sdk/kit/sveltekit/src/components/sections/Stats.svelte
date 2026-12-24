<script lang="ts">
  import Heading from './Heading.svelte'
  import type { Props } from './props.ts'

  const { heading, items }: Props<'stats'> = $props()
</script>

<div class="wrap">
  <Heading {heading} />
  <dl class="grid grid-cols-2 gap-8 md:grid-cols-4">
    {#each items as item}
      <div class="flex flex-col-reverse justify-end">
        <dt class="text-soft mt-1">{item.label}</dt>
        <dd class="font-display text-5xl">{item.value}</dd>
      </div>
    {/each}
  </dl>
</div>
