<script setup lang="ts">
  import type { ArticleCard } from '../../sanity/types.ts'
  import { formatDate, words } from '../i18n/index.ts'
  import { coverName } from './coverName.ts'
  import Picture from './Picture.vue'

  defineProps<{ articles: ArticleCard[]; language: string }>()
</script>

<template>
  <ul v-if="articles.length" class="grid gap-x-8 gap-y-12 md:grid-cols-3">
    <li v-for="article in articles" :key="article._id">
      <a :href="article.path" class="group block">
        <Picture
          :value="article.cover"
          :ratio="3 / 2"
          sizes="(min-width: 48rem) 33vw, 100vw"
          class="mb-4 w-full rounded"
          :transition="coverName(article._id)"
        />
        <h3 class="title-3 group-hover:underline">{{ article.title }}</h3>
      </a>
      <p class="text-soft mt-2">{{ article.excerpt }}</p>
      <p class="text-soft mt-3 text-sm">
        <time :datetime="article.publishedAt">{{ formatDate(article.publishedAt, language) }}</time>{{
          article.category ? `, ${article.category}` : ''
        }}
      </p>
    </li>
  </ul>
  <p v-else class="text-soft">{{ words(language).noArticles }}</p>
</template>
