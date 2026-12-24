<script lang="ts" module>
  import type { Component } from 'svelte'
  import type { Section } from '../../sanity/types.ts'
  import CallToAction from './sections/CallToAction.svelte'
  import Cards from './sections/Cards.svelte'
  import Contact from './sections/Contact.svelte'
  import Gallery from './sections/Gallery.svelte'
  import Hero from './sections/Hero.svelte'
  // kit:blog
  import LatestArticles from './sections/LatestArticles.svelte'
  // /kit:blog
  import Logos from './sections/Logos.svelte'
  import MediaSection from './sections/MediaSection.svelte'
  import MediaText from './sections/MediaText.svelte'
  // kit:niwa
  import Offers from './sections/Offers.svelte'
  // /kit:niwa
  import type { Context } from './sections/props.ts'
  import Questions from './sections/Questions.svelte'
  import Quotes from './sections/Quotes.svelte'
  import RichTextSection from './sections/RichTextSection.svelte'
  import Stats from './sections/Stats.svelte'

  /** One component for every section in sanity/sections.ts, under the same name. */
  const components: { [name in Section['_type']]?: unknown } = {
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
</script>

<script lang="ts">
  const { sections, ...context }: { sections: Section[] | null | undefined } & Context = $props()
</script>

{#each sections ?? [] as section}
  {const View = $derived(components[section._type] as Component<Section & Context> | undefined)}
  {#if View}
    <section id={section.anchor} class={section._type === 'hero' ? '' : 'mt-20 md:mt-28'}>
      <View {...section} {...context} />
    </section>
  {/if}
{/each}
