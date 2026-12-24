<script setup lang="ts">
  import { homePath } from '../../sanity/languages.ts'
  import type { Site } from '../../sanity/types.ts'
  import { words } from '../i18n/index.ts'
  import { imageSource } from '../server/image.ts'
  import SiteLink from './SiteLink.vue'

  const { site, language } = defineProps<{ site: Site; language: string }>()
  const t = words(language)
  const logo = imageSource(site.logo)
</script>

<template>
  <header class="border-line border-b">
    <a href="#content" class="skip-link">{{ t.skip }}</a>
    <div class="wrap flex min-h-18 items-center justify-between gap-6">
      <a :href="homePath(language)" class="font-display text-xl">
        <img
          v-if="logo"
          :src="logo.src"
          :width="logo.width"
          :height="logo.height"
          :alt="site.name"
          class="h-8 w-auto"
        />
        <template v-else>{{ site.name }}</template>
      </a>
      <nav v-if="site.headerLinks?.length" :aria-label="t.menu">
        <ul class="hidden gap-7 md:flex">
          <li v-for="link in site.headerLinks" :key="link._key"><SiteLink :value="link" class="nav-link" /></li>
        </ul>
        <!-- Opens and closes without JavaScript. -->
        <details class="menu md:hidden">
          <summary>{{ t.menu }}</summary>
          <ul>
            <li v-for="link in site.headerLinks" :key="link._key"><SiteLink :value="link" class="nav-link" /></li>
          </ul>
        </details>
      </nav>
    </div>
  </header>
</template>
