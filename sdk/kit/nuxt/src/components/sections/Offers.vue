<script setup lang="ts">
  import { words } from '../../i18n/index.ts'
  import Heading from './Heading.vue'
  import type { Context, SectionOf } from './props.ts'

  defineProps<{ section: SectionOf<'offers'> } & Context>()
</script>

<template>
  <div class="wrap">
    <Heading :heading="section.heading" :text="section.text" />
    <ul v-if="offers?.length" class="grid gap-8 md:grid-cols-3">
      <li v-for="offer in offers.slice(0, section.count)" :key="offer.id">
        <a :href="offer.url" class="group block">
          <img
            v-if="offer.image"
            :src="offer.image"
            :alt="offer.alt"
            loading="lazy"
            class="mb-4 aspect-4/3 w-full rounded object-cover"
          />
          <h3 class="title-3 group-hover:underline">{{ offer.title }}</h3>
          <p class="text-soft mt-1">{{ offer.price }}</p>
        </a>
      </li>
    </ul>
    <p v-else class="text-soft">{{ words(language).offersUnavailable }}</p>
  </div>
</template>
