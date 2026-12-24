<script setup lang="ts">
  import Picture from '../Picture.vue'
  import Heading from './Heading.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'gallery'> } & Context>()
</script>

<template>
  <div class="wrap">
    <Heading :heading="section.heading" />
    <ul class="grid grid-cols-2 gap-4 md:grid-cols-3">
      <li v-for="item in section.items" :key="item._key">
        <Picture :value="item" :ratio="1" sizes="(min-width: 48rem) 33vw, 50vw" class="w-full rounded" />
      </li>
    </ul>
  </div>
</template>
