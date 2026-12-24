<script setup lang="ts">
  import Picture from '../Picture.vue'
  import Heading from './Heading.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'quotes'> } & Context>()
</script>

<template>
  <div class="wrap">
    <Heading :heading="section.heading" />
    <div :class="['grid gap-10', section.items.length > 1 && 'md:grid-cols-2']">
      <figure v-for="item in section.items" :key="item._key">
        <blockquote class="font-display text-2xl leading-snug">{{ item.quote }}</blockquote>
        <figcaption class="text-soft mt-5 flex items-center gap-3">
          <Picture :value="item.image" :ratio="1" sizes="3rem" class="size-12 rounded-full" />
          <span><span class="text-ink block">{{ item.person }}</span>{{ item.position }}</span>
        </figcaption>
      </figure>
    </div>
  </div>
</template>
