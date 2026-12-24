<script setup lang="ts">
  import { PortableText, type PortableTextComponents } from '@portabletext/vue'
  import { h } from 'vue'
  import type { RichText } from '../../sanity/types.ts'
  import Media from './Media.vue'
  import SiteLink from './SiteLink.vue'

  defineProps<{ value: RichText | null | undefined }>()

  const components: PortableTextComponents = {
    types: {
      media: ({ value }) => h(Media, { value, sizes: '(min-width: 48rem) 42rem, 100vw', class: 'my-8 w-full rounded' }),
    },
    marks: { textLink: ({ value }, { slots }) => h(SiteLink, { value }, slots) },
  }
</script>

<template>
  <div v-if="value?.length" class="prose">
    <PortableText :value="value as never" :components />
  </div>
</template>
