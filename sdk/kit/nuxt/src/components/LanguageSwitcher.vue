<script setup lang="ts">
  import { homePath, publicLanguages } from '../../sanity/languages.ts'
  import type { Page } from '../../sanity/types.ts'
  import { words } from '../i18n/index.ts'

  /** Links to this page in the other languages. A page without a translation leads to that homepage. */
  defineProps<{ language: string; translations: Page['translations'] }>()
</script>

<template>
  <nav v-if="publicLanguages.length > 1" :aria-label="words(language).language">
    <ul class="flex flex-wrap gap-5">
      <li v-for="{ id, title } in publicLanguages" :key="id">
        <a
          :href="translations.find((item) => item.language === id)?.path ?? homePath(id)"
          :lang="id"
          :hreflang="id"
          :aria-current="id === language ? 'true' : undefined"
          class="nav-link"
          >{{
            title
          }}</a
        >
      </li>
    </ul>
  </nav>
</template>
