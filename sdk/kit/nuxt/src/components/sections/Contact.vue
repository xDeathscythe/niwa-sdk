<script setup lang="ts">
  import ContactForm from '../ContactForm.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'contact'> } & Context>()
</script>

<template>
  <div class="wrap grid gap-10 md:grid-cols-[1fr_1.3fr]">
    <div>
      <h2 class="title-2">{{ section.heading }}</h2>
      <p v-if="section.text" class="lead mt-4">{{ section.text }}</p>
    </div>
    <ContactForm :language :path />
  </div>
</template>
