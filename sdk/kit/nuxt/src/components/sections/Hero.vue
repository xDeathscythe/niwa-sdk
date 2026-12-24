<script setup lang="ts">
  import Buttons from '../Buttons.vue'
  import Media from '../Media.vue'
  import type { Context, SectionOf } from './props.ts'

  const { section } = defineProps<{ section: SectionOf<'hero'> } & Context>()
  const layout = section.layout === 'text' || !section.media ? 'text' : (section.layout ?? 'split')
  const frames = {
    text: { outer: 'wrap pt-20 pb-10 md:pt-28', copy: '' },
    cover: { outer: '', copy: 'wrap pt-16 pb-12 md:pt-24' },
    split: { outer: 'wrap grid items-center gap-12 pt-14 md:grid-cols-[1.1fr_1fr] md:pt-20', copy: '' },
  }
</script>

<template>
  <div :class="frames[layout].outer">
    <div :class="frames[layout].copy">
      <div :class="section.layout === 'text' ? 'max-w-4xl' : 'max-w-2xl'">
        <h1 class="title-1">{{ section.heading }}</h1>
        <p v-if="section.text" class="lead mt-6">{{ section.text }}</p>
        <Buttons :value="section.links" />
      </div>
    </div>
    <Media v-if="layout === 'cover'" :value="section.media" :ratio="21 / 9" first class="w-full" />
    <Media
      v-else-if="layout === 'split'"
      :value="section.media"
      :ratio="4 / 5"
      first
      sizes="(min-width: 48rem) 45vw, 100vw"
      class="w-full rounded"
    />
  </div>
</template>
