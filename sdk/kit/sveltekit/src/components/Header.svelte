<script lang="ts">
  import { homePath } from '../../sanity/languages.ts'
  import type { Site } from '../../sanity/types.ts'
  import { words } from '../i18n/index.ts'
  import { imageSource } from '../server/image.ts'
  import SiteLink from './SiteLink.svelte'

  const { site, language }: { site: Site; language: string } = $props()
  const t = $derived(words(language))
  const logo = $derived(imageSource(site.logo))
</script>

{#snippet links()}
  {#each site.headerLinks ?? [] as link}
    <li><SiteLink value={link} class="nav-link" /></li>
  {/each}
{/snippet}

<header class="border-line border-b">
  <a href="#content" class="skip-link">{t.skip}</a>
  <div class="wrap flex min-h-18 items-center justify-between gap-6">
    <a href={homePath(language)} class="font-display text-xl">
      {#if logo}
        <img src={logo.src} width={logo.width} height={logo.height} alt={site.name} class="h-8 w-auto" />
      {:else}
        {site.name}
      {/if}
    </a>
    {#if site.headerLinks?.length}
      <nav aria-label={t.menu}>
        <ul class="hidden gap-7 md:flex">
          {@render links()}
        </ul>
        <!-- Opens and closes without JavaScript. -->
        <details class="menu md:hidden">
          <summary>{t.menu}</summary>
          <ul>
            {@render links()}
          </ul>
        </details>
      </nav>
    {/if}
  </div>
</header>
