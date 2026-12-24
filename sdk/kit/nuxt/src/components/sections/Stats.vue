<script setup lang="ts">
  import Heading from './Heading.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'stats'> } & Context>()
</script>

<template>
  <div class="wrap">
    <Heading :heading="section.heading" />
    <dl class="grid grid-cols-2 gap-8 md:grid-cols-4">
      <div v-for="item in section.items" :key="item._key" class="flex flex-col-reverse justify-end">
        <dt class="text-soft mt-1">{{ item.label }}</dt>
        <dd class="font-display text-5xl">{{ item.value }}</dd>
      </div>
    </dl>
  </div>
</template>
