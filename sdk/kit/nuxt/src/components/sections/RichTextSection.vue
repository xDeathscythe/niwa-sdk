<script setup lang="ts">
  import RichText from '../RichText.vue'
  import Heading from './Heading.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'richTextSection'> } & Context>()
</script>

<template>
  <div class="wrap">
    <Heading :heading="section.heading" />
    <RichText :value="section.body" />
  </div>
</template>
