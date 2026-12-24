<script lang="ts">
  import PageView from '../../../components/PageView.svelte'

  const { data } = $props()
  const { page, offers, seo, structured } = $derived(data)
</script>

<svelte:head>
  <title>{seo.title}</title>
  <meta name="description" content={seo.description} />
  {#if !seo.index}
    <meta name="robots" content="noindex, nofollow" />
  {/if}
  <link rel="canonical" href={seo.canonical} />
  {#each seo.alternates as { language, url }}
    <link rel="alternate" hreflang={language} href={url} />
  {/each}
  {#if seo.markdown}
    <link rel="alternate" type="text/markdown" href={seo.markdown} />
  {/if}
  <meta property="og:type" content={seo.type} />
  <meta property="og:title" content={seo.title} />
  <meta property="og:description" content={seo.description} />
  <meta property="og:url" content={seo.canonical} />
  <meta property="og:site_name" content={seo.siteName} />
  <meta property="og:locale" content={seo.locale} />
  {#if seo.image}
    <meta property="og:image" content={seo.image.url} />
    <meta property="og:image:width" content={String(seo.image.width)} />
    <meta property="og:image:height" content={String(seo.image.height)} />
    <meta property="og:image:alt" content={seo.image.alt} />
  {/if}
  {#if seo.type === 'article'}
    <meta property="article:published_time" content={seo.publishedAt} />
    <meta property="article:modified_time" content={seo.updatedAt} />
  {/if}
  <meta name="twitter:card" content={seo.image ? 'summary_large_image' : 'summary'} />
  <!-- jsonForScript escapes the content. -->
  {@html `<script type="application/ld+json">${structured}<\/script>`}
</svelte:head>

<PageView {page} {offers} />
