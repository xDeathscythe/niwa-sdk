<!-- @component Header, content and footer around every page, the "not found" page included. -->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { Page, Site } from '../../sanity/types.ts'
  import Footer from './Footer.svelte'
  import Header from './Header.svelte'
  import LanguageSwitcher from './LanguageSwitcher.svelte'
  import PreviewBar from './PreviewBar.svelte'

  type Props = {
    site: Site
    language: string
    translations?: Page['translations']
    preview?: boolean
    children: Snippet
  }
  const { site, language, translations = [], preview, children }: Props = $props()
</script>

<Header {site} {language} />
<main id="content" tabindex="-1">{@render children()}</main>
<Footer {site} {language}><LanguageSwitcher {language} {translations} /></Footer>
{#if preview}
  <PreviewBar {language} />
{/if}
