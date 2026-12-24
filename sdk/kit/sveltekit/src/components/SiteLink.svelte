<!-- @component Every kind of link from the Studio. Without a published target only the label stays. -->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { Link } from '../../sanity/types.ts'
  import { linkHref } from '../server/links.ts'

  type Props = { value: Link | null | undefined; class?: string; children?: Snippet }
  const { value, class: className, children }: Props = $props()
  const href = $derived(linkHref(value))
  const outside = $derived(value?.newTab === true)
</script>

{#snippet label()}
  {#if children}
    {@render children()}
  {:else}
    {value?.label}
  {/if}
{/snippet}

{#if href}
  <a {href} class={className} target={outside ? '_blank' : undefined} rel={outside ? 'noopener' : undefined}
    >{@render label()}</a
  >
{:else if !className}
  {@render label()}
{/if}
