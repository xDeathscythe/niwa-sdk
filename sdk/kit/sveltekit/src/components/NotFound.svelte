<script lang="ts">
  import { homePath } from '../../sanity/languages.ts'
  import { words } from '../i18n/index.ts'

  const { language }: { language: string } = $props()
  const t = $derived(words(language))
</script>

<div class="wrap py-28">
  <h1 class="title-1">{t.notFoundTitle}</h1>
  <p class="lead mt-5">{t.notFoundText}</p>
  <p class="mt-8"><a href={homePath(language)} class="button">{t.goHome}</a></p>
</div>
