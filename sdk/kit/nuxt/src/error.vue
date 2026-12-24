<script setup lang="ts">
  import { languageOf } from '../sanity/languages.ts'
  import { words } from './i18n/index.ts'
  import './styles.css'

  const { pathname } = useRequestURL()
  const language = languageOf(pathname)
  const t = words(language)
  useHead({ title: t.errorTitle, htmlAttrs: { lang: language } })
</script>

<template>
  <main class="wrap py-28">
    <h1 class="title-1">{{ t.errorTitle }}</h1>
    <p class="mt-8"><a :href="pathname" class="button">{{ t.retry }}</a></p>
  </main>
</template>
