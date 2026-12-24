<script setup lang="ts">
  import ArticleList from '../ArticleList.vue'
  import Heading from './Heading.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'latestArticles'> } & Context>()
</script>

<template>
  <div v-if="section.articles.length" class="wrap">
    <Heading :heading="section.heading" />
    <ArticleList :articles="section.articles.slice(0, section.count)" :language />
  </div>
</template>
