<script lang="ts">
  import RichText from '../RichText.svelte'
  import type { Props } from './props.ts'

  const { heading, items }: Props<'questions'> = $props()
</script>

<div class="wrap grid gap-10 md:grid-cols-[1fr_1.6fr]">
  <h2 class="title-2">{heading}</h2>
  <div class="border-line border-t">
    {#each items as item}
      <details class="question border-line border-b">
        <summary><h3 class="title-3">{item.question}</h3></summary>
        <RichText value={item.body} class="pb-6" />
      </details>
    {/each}
  </div>
</div>
