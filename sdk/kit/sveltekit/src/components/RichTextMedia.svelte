<script lang="ts">
  import type { CustomBlockComponentProps } from '@portabletext/svelte'
  import type { Media as MediaValue } from '../../sanity/types.ts'
  import Media from './Media.svelte'

  type Props = { portableText: CustomBlockComponentProps<MediaValue & { _type: 'media' }> }
  const { portableText }: Props = $props()
</script>

<Media value={portableText.value} sizes="(min-width: 48rem) 42rem, 100vw" class="my-8 w-full rounded" />
