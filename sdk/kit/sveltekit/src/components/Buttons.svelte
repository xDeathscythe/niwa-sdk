<script lang="ts">
  import type { Link } from '../../sanity/types.ts'
  import SiteLink from './SiteLink.svelte'

  const { value }: { value: Link[] | null | undefined } = $props()
</script>

{#if value?.length}
  <p class="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
    {#each value as link, index}
      <SiteLink value={link} class={index === 0 ? 'button' : 'text-link'} />
    {/each}
  </p>
{/if}
