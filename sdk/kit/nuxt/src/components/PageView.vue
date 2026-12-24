<script setup lang="ts">
  import type { Page } from '../../sanity/types.ts'
  import { formatDate, words } from '../i18n/index.ts'
  import type { Offer } from '../server/niwa.ts'
  // kit:blog
  import Article from './Article.vue'
  import BlogIndex from './BlogIndex.vue'
  // /kit:blog
  import RichText from './RichText.vue'
  import Sections from './Sections.vue'

  /** Picks the view for a document type. A type without its own view shows its sections. */
  defineProps<{ page: Page; offers: Offer[] | null }>()
</script>

<template>
  <article v-if="page._type === 'legal'" class="wrap py-16 md:py-24">
    <h1 class="title-1">{{ page.title }}</h1>
    <p v-if="page.validFrom" class="text-soft mt-4">
      {{ words(page.language).validFrom }} {{ formatDate(page.validFrom, page.language) }}
    </p>
    <RichText :value="page.body" class="mt-12" />
  </article>
  <!-- kit:blog -->
  <Article v-else-if="page._type === 'article'" :page />
  <BlogIndex v-else-if="page._type === 'blogIndex'" :page />
  <!-- /kit:blog -->
  <template v-else>
    <div v-if="page.sections?.[0]?._type !== 'hero'" class="wrap pt-16 md:pt-24">
      <h1 class="title-1">{{ page.title }}</h1>
    </div>
    <Sections :sections="page.sections" :language="page.language" :path="page.path" :offers />
  </template>
</template>
