<script lang="ts">
  import type { MarkComponentProps } from '@portabletext/svelte'
  import type { Snippet } from 'svelte'
  import type { Link } from '../../sanity/types.ts'
  import SiteLink from './SiteLink.svelte'

  const { portableText, children }: { portableText: MarkComponentProps<Link>; children: Snippet } = $props()
</script>

<SiteLink value={portableText.value} {children} />
