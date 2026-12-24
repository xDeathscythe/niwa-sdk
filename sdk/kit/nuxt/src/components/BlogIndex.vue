<script setup lang="ts">
  import type { Page } from '../../sanity/types.ts'
  import ArticleList from './ArticleList.vue'

  defineProps<{ page: Page }>()
</script>

<template>
  <div class="wrap py-16 md:py-24">
    <h1 class="title-1">{{ page.title }}</h1>
    <p v-if="page.text" class="lead mt-5 max-w-2xl">{{ page.text }}</p>
    <div class="mt-14"><ArticleList :articles="page.articles ?? []" :language="page.language" /></div>
  </div>
</template>
