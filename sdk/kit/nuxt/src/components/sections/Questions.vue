<script setup lang="ts">
  import RichText from '../RichText.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'questions'> } & Context>()
</script>

<template>
  <div class="wrap grid gap-10 md:grid-cols-[1fr_1.6fr]">
    <h2 class="title-2">{{ section.heading }}</h2>
    <div class="border-line border-t">
      <details v-for="item in section.items" :key="item._key" class="question border-line border-b">
        <summary><h3 class="title-3">{{ item.question }}</h3></summary>
        <RichText :value="item.body" class="pb-6" />
      </details>
    </div>
  </div>
</template>
