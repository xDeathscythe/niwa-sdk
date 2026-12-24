<script setup lang="ts">
  import Picture from '../Picture.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'logos'> } & Context>()
</script>

<template>
  <div class="wrap">
    <h2 v-if="section.heading" class="text-soft mb-8">{{ section.heading }}</h2>
    <ul class="flex flex-wrap items-center gap-x-12 gap-y-8">
      <li v-for="item in section.items" :key="item._key">
        <Picture :value="item" sizes="10rem" class="h-9 w-auto" />
      </li>
    </ul>
  </div>
</template>
