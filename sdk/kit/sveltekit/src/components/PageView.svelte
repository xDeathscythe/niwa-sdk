<!-- @component Picks the view for a document type. A type without its own view shows its sections. -->
<script lang="ts">
  import type { Page } from '../../sanity/types.ts'
  import { formatDate, words } from '../i18n/index.ts'
  import type { Offer } from '../server/niwa.ts'
  // kit:blog
  import Article from './Article.svelte'
  import BlogIndex from './BlogIndex.svelte'
  // /kit:blog
  import RichText from './RichText.svelte'
  import Sections from './Sections.svelte'

  const { page, offers }: { page: Page; offers: Offer[] | null } = $props()
</script>

{#if page._type === 'legal'}
  <article class="wrap py-16 md:py-24">
    <h1 class="title-1">{page.title}</h1>
    {#if page.validFrom}
      <p class="text-soft mt-4">{words(page.language).validFrom} {formatDate(page.validFrom, page.language)}</p>
    {/if}
    <RichText value={page.body} class="mt-12" />
  </article>
  <!-- kit:blog -->
{:else if page._type === 'article'}
  <Article {page} />
{:else if page._type === 'blogIndex'}
  <BlogIndex {page} />
  <!-- /kit:blog -->
{:else}
  {#if page.sections?.[0]?._type !== 'hero'}
    <div class="wrap pt-16 md:pt-24"><h1 class="title-1">{page.title}</h1></div>
  {/if}
  <Sections sections={page.sections} language={page.language} path={page.path} {offers} />
{/if}
