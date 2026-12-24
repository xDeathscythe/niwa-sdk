<script setup lang="ts">
  import Media from '../Media.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'mediaSection'> } & Context>()
</script>

<template>
  <figure :class="section.width === 'full' ? '' : 'wrap'">
    <Media :value="section.media" class="w-full" />
    <figcaption v-if="section.caption" :class="['text-soft mt-3 text-sm', section.width === 'full' && 'wrap']">
      {{ section.caption }}
    </figcaption>
  </figure>
</template>
