<script setup lang="ts">
  import type { Page } from '../../sanity/types.ts'
  import { formatDate, words } from '../i18n/index.ts'
  import { coverName } from './coverName.ts'
  import Picture from './Picture.vue'
  import RichText from './RichText.vue'

  const { page } = defineProps<{ page: Page }>()
  const { author, index, publishedAt, language } = page
</script>

<template>
  <article class="wrap py-14 md:py-20">
    <p v-if="index" class="mb-8"><a :href="index.path" class="text-link">{{ index.title }}</a></p>
    <header class="max-w-3xl">
      <h1 class="title-1">{{ page.title }}</h1>
      <p class="lead mt-6">{{ page.excerpt }}</p>
      <p class="text-soft mt-6">
        {{ author ? `${words(language).by} ${author.name}, ` : ''
        }}<time v-if="publishedAt" :datetime="publishedAt">{{ formatDate(publishedAt, language) }}</time>
      </p>
    </header>
    <Picture :value="page.cover" :ratio="2" first class="my-12 w-full rounded" :transition="coverName(page._id)" />
    <RichText :value="page.body" />
    <footer v-if="author?.bio" class="border-line mt-16 flex max-w-2xl items-start gap-5 border-t pt-8">
      <Picture :value="author.image" :ratio="1" sizes="4rem" class="size-16 rounded-full" />
      <div>
        <p>
          <a v-if="author.url" :href="author.url" class="text-link">{{ author.name }}</a>
          <template v-else>{{ author.name }}</template>
        </p>
        <p class="text-soft mt-1">{{ author.bio }}</p>
      </div>
    </footer>
  </article>
</template>
