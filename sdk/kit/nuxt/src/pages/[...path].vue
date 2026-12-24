<script setup lang="ts">
  import { program } from '../client/address.ts'
  import NotFound from '../components/NotFound.vue'
  import PageView from '../components/PageView.vue'
  import Shell from '../components/Shell.vue'
  import { words } from '../i18n/index.ts'
  import '../styles.css'

  // Pages are made on the server only, so there is always a request.
  const event = useRequestEvent() as NonNullable<ReturnType<typeof useRequestEvent>>
  const view = await event.context.view()
  const { page, site, language, draft } = view

  if (view.moved) await navigateTo(view.moved.to, { redirectCode: view.moved.permanent ? 308 : 307, external: true })
  else if (!page) setResponseStatus(event, 404)

  const { seo } = view
  useHead({
    title: seo?.title ?? `${words(language).notFoundTitle} | ${site.name}`,
    htmlAttrs: { lang: language },
    link: [
      { rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' },
      ...(seo ? [{ rel: 'canonical' as const, href: seo.canonical }] : []),
      ...(seo?.alternates.map(({ language, url }) => ({ rel: 'alternate' as const, hreflang: language, href: url })) ??
        []),
      ...(seo?.markdown ? [{ rel: 'alternate' as const, type: 'text/markdown' as const, href: seo.markdown }] : []),
    ],
    script: [
      ...(view.structured ? [{ type: 'application/ld+json' as const, innerHTML: view.structured }] : []),
      program('elements'),
      ...(draft ? [program('preview')] : []),
      // kit:niwa
      ...(view.niwa
        ? [{ src: view.niwa.src, defer: true, 'data-store': view.niwa.store, 'data-locale': language }]
        : []),
      // /kit:niwa
      // Vercel Web Analytics counts visits without cookies. Turn it on in the project settings of Vercel.
      ...(process.env.VERCEL ? [{ src: '/_vercel/insights/script.js', defer: true }] : []),
    ],
  })
  useSeoMeta({
    robots: seo?.index ? undefined : 'noindex, nofollow',
    description: seo?.description,
    ogType: seo?.type,
    ogTitle: seo?.title,
    ogDescription: seo?.description,
    ogUrl: seo?.canonical,
    ogSiteName: seo?.siteName,
    ogLocale: seo?.locale,
    ...(seo?.image && {
      ogImage: seo.image.url,
      ogImageWidth: seo.image.width,
      ogImageHeight: seo.image.height,
      ogImageAlt: seo.image.alt,
    }),
    ...(seo?.type === 'article' && { articlePublishedTime: seo.publishedAt, articleModifiedTime: seo.updatedAt }),
    twitterCard: seo && (seo.image ? 'summary_large_image' : 'summary'),
  })
</script>

<template>
  <Shell :site :language :translations="page?.translations" :preview="draft">
    <PageView v-if="page" :page :offers="view.offers" />
    <NotFound v-else :language />
  </Shell>
</template>
