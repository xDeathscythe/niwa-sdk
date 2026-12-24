<script setup lang="ts">
  import type { Page, Site } from '../../sanity/types.ts'
  import Footer from './Footer.vue'
  import Header from './Header.vue'
  import LanguageSwitcher from './LanguageSwitcher.vue'
  import PreviewBar from './PreviewBar.vue'

  /** Header, content and footer around every page, the "not found" page included. */
  defineProps<{ site: Site; language: string; translations?: Page['translations']; preview?: boolean }>()
</script>

<template>
  <Header :site :language />
  <main id="content" tabindex="-1"><slot /></main>
  <Footer :site :language><LanguageSwitcher :language :translations="translations ?? []" /></Footer>
  <PreviewBar v-if="preview" :language />
</template>
