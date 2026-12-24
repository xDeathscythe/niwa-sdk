<script setup lang="ts">
  import Buttons from '../Buttons.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'callToAction'> } & Context>()
</script>

<template>
  <div class="wrap">
    <div class="bg-ink text-paper rounded px-8 py-14 md:px-14">
      <h2 class="title-2 max-w-2xl">{{ section.heading }}</h2>
      <p v-if="section.text" class="mt-4 max-w-xl text-lg opacity-85">{{ section.text }}</p>
      <Buttons :value="section.links" />
    </div>
  </div>
</template>
