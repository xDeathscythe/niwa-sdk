<script setup lang="ts">
  import type { Component } from 'vue'
  import type { Section } from '../../sanity/types.ts'
  import CallToAction from './sections/CallToAction.vue'
  import Cards from './sections/Cards.vue'
  import Contact from './sections/Contact.vue'
  import Gallery from './sections/Gallery.vue'
  import Hero from './sections/Hero.vue'
  // kit:blog
  import LatestArticles from './sections/LatestArticles.vue'
  // /kit:blog
  import Logos from './sections/Logos.vue'
  import MediaSection from './sections/MediaSection.vue'
  import MediaText from './sections/MediaText.vue'
  // kit:niwa
  import Offers from './sections/Offers.vue'
  // /kit:niwa
  import type { Context } from './sections/props.ts'
  import Questions from './sections/Questions.vue'
  import Quotes from './sections/Quotes.vue'
  import RichTextSection from './sections/RichTextSection.vue'
  import Stats from './sections/Stats.vue'

  const { sections, ...context } = defineProps<{ sections: Section[] | null | undefined } & Context>()

  /** One component for every section in sanity/sections.ts, under the same name. */
  const components: { [name in Section['_type']]?: Component } = {
    hero: Hero,
    richTextSection: RichTextSection,
    mediaText: MediaText,
    mediaSection: MediaSection,
    gallery: Gallery,
    cards: Cards,
    quotes: Quotes,
    logos: Logos,
    stats: Stats,
    questions: Questions,
    callToAction: CallToAction,
    contact: Contact,
    // kit:blog
    latestArticles: LatestArticles,
    // /kit:blog
    // kit:niwa
    offers: Offers,
    // /kit:niwa
  }
  const shown = (sections ?? []).filter((section) => components[section._type])
</script>

<template>
  <section
    v-for="section in shown"
    :id="section.anchor ?? undefined"
    :key="section._key"
    :class="section._type === 'hero' ? '' : 'mt-20 md:mt-28'"
  >
    <component :is="components[section._type]" :section v-bind="context" />
  </section>
</template>
