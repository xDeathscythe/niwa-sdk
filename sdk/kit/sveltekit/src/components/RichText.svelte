<script lang="ts">
  import { PortableText } from '@portabletext/svelte'
  import type { RichText } from '../../sanity/types.ts'
  import RichTextLink from './RichTextLink.svelte'
  import RichTextMedia from './RichTextMedia.svelte'

  const { value, class: className = '' }: { value: RichText | null | undefined; class?: string } = $props()
</script>

{#if value?.length}
  <div class="prose {className}">
    <PortableText {value} components={{ types: { media: RichTextMedia }, marks: { textLink: RichTextLink } }} />
  </div>
{/if}
