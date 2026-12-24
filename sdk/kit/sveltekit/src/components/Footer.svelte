<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { Site } from '../../sanity/types.ts'
  import SiteLink from './SiteLink.svelte'

  const { site, language, children }: { site: Site; language: string; children?: Snippet } = $props()
  const { street, postalCode, city, country } = $derived(site.address ?? {})

  /** The Studio stores a country code, and the reader sees its name. */
  const countryName = $derived(
    country && /^[A-Z]{2}$/.test(country) ? new Intl.DisplayNames([language], { type: 'region' }).of(country) : country,
  )
  const address = $derived(
    [street, [postalCode, city].filter(Boolean).join(' '), countryName].filter(Boolean).join(', '),
  )
</script>

<footer class="border-line mt-24 border-t">
  <div class="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_auto]">
    <div class="text-soft space-y-3">
      <p class="font-display text-ink text-xl">{site.name}</p>
      {#if address}
        <address class="not-italic">{address}</address>
      {/if}
      {#if site.email}
        <p><a href="mailto:{site.email}" class="text-link">{site.email}</a></p>
      {/if}
      {#if site.phone}
        <p><a href="tel:{site.phone.replace(/[^\d+]/g, '')}" class="text-link">{site.phone}</a></p>
      {/if}
      {#if site.footerText}
        <p>{site.footerText}</p>
      {/if}
    </div>
    <ul class="space-y-2">
      {#each site.footerLinks ?? [] as link}
        <li><SiteLink value={link} class="nav-link" /></li>
      {/each}
    </ul>
    {@render children?.()}
  </div>
</footer>
