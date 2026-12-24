<script setup lang="ts">
  import Picture from '../Picture.vue'
  import SiteLink from '../SiteLink.vue'
  import Heading from './Heading.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'cards'> } & Context>()
</script>

<template>
  <div class="wrap">
    <Heading :heading="section.heading" :text="section.text" />
    <ul class="grid gap-x-8 gap-y-12 md:grid-cols-3">
      <li v-for="item in section.items" :key="item._key" class="border-ink border-t pt-5">
        <Picture
          :value="item.image"
          :ratio="3 / 2"
          sizes="(min-width: 48rem) 33vw, 100vw"
          class="mb-5 w-full rounded"
        />
        <h3 class="title-3">{{ item.heading }}</h3>
        <p v-if="item.text" class="text-soft mt-2">{{ item.text }}</p>
        <p v-if="item.link" class="mt-4"><SiteLink :value="item.link" class="text-link" /></p>
      </li>
    </ul>
  </div>
</template>
