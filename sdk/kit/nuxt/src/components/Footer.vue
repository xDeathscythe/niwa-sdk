<script setup lang="ts">
  import type { Site } from '../../sanity/types.ts'
  import SiteLink from './SiteLink.vue'

  const { site, language } = defineProps<{ site: Site; language: string }>()
  const { street, postalCode, city, country } = site.address ?? {}

  /** The Studio stores a country code, and the reader sees its name. */
  const countryName =
    country && /^[A-Z]{2}$/.test(country) ? new Intl.DisplayNames([language], { type: 'region' }).of(country) : country
  const address = [street, [postalCode, city].filter(Boolean).join(' '), countryName].filter(Boolean).join(', ')
</script>

<template>
  <footer class="border-line mt-24 border-t">
    <div class="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_auto]">
      <div class="text-soft space-y-3">
        <p class="font-display text-ink text-xl">{{ site.name }}</p>
        <address v-if="address" class="not-italic">{{ address }}</address>
        <p v-if="site.email"><a :href="`mailto:${site.email}`" class="text-link">{{ site.email }}</a></p>
        <p v-if="site.phone">
          <a :href="`tel:${site.phone.replace(/[^\d+]/g, '')}`" class="text-link">{{ site.phone }}</a>
        </p>
        <p v-if="site.footerText">{{ site.footerText }}</p>
      </div>
      <ul class="space-y-2">
        <li v-for="link in site.footerLinks" :key="link._key"><SiteLink :value="link" class="nav-link" /></li>
      </ul>
      <slot />
    </div>
  </footer>
</template>
