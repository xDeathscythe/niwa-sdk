<script lang="ts">
  import { page } from '$app/state'
  import { languageOf } from '../../sanity/languages.ts'
  import { words } from '../i18n/index.ts'
  import '../styles.css'

  const t = $derived(words(languageOf(page.url.pathname)))
</script>

<svelte:head>
  <title>{t.errorTitle}</title>
</svelte:head>

<main class="wrap py-28">
  <h1 class="title-1">{t.errorTitle}</h1>
  <p class="mt-8"><a href={page.url.pathname} class="button">{t.retry}</a></p>
</main>
