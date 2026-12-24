<script lang="ts">
  import { page } from '$app/state'
  import NotFound from '../../components/NotFound.svelte'
  import { words } from '../../i18n/index.ts'

  const { site, language } = $derived(page.data)
  const t = $derived(words(language))
  const missing = $derived(page.status === 404)
</script>

<svelte:head>
  <title>{missing ? t.notFoundTitle : t.errorTitle} | {site.name}</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#if missing}
  <NotFound {language} />
{:else}
  <div class="wrap py-28"><h1 class="title-1">{t.errorTitle}</h1></div>
{/if}
