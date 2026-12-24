<script setup lang="ts">
  import Buttons from '../Buttons.vue'
  import Media from '../Media.vue'
  import RichText from '../RichText.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'mediaText'> } & Context>()
</script>

<template>
  <div class="wrap grid items-center gap-12 md:grid-cols-2">
    <div :class="section.side === 'left' ? 'md:order-last' : ''">
      <h2 class="title-2">{{ section.heading }}</h2>
      <RichText :value="section.body" class="mt-5" />
      <Buttons :value="section.links" />
    </div>
    <Media :value="section.media" :ratio="4 / 3" sizes="(min-width: 48rem) 50vw, 100vw" class="w-full rounded" />
  </div>
</template>
