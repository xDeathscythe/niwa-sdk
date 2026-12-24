<!-- @component Links to this page in the other languages. A page without a translation leads to that homepage. -->
<script lang="ts">
  import { homePath, publicLanguages } from '../../sanity/languages.ts'
  import type { Page } from '../../sanity/types.ts'
  import { words } from '../i18n/index.ts'

  const { language, translations }: { language: string; translations: Page['translations'] } = $props()
</script>

{#if publicLanguages.length > 1}
  <nav aria-label={words(language).language}>
    <ul class="flex flex-wrap gap-5">
      {#each publicLanguages as { id, title }}
        <li>
          <a
            href={translations.find((item) => item.language === id)?.path ?? homePath(id)}
            lang={id}
            hreflang={id}
            aria-current={id === language ? 'true' : undefined}
            class="nav-link"
            >{title}</a
          >
        </li>
      {/each}
    </ul>
  </nav>
{/if}
