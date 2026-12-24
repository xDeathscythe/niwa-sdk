<script lang="ts">
  import RichText from '../RichText.svelte'
  import Heading from './Heading.svelte'
  import type { Props } from './props.ts'

  const { heading, body }: Props<'richTextSection'> = $props()
</script>

<div class="wrap">
  <Heading {heading} />
  <RichText value={body} />
</div>
