<script lang="ts" module>
  /** The cover has the same name in the list and on its page, so the browser moves it from one to the other. */
  export const coverName = (id: string) => `cover-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`
</script>

<script lang="ts">
  import type { ArticleCard } from '../../sanity/types.ts'
  import { formatDate, words } from '../i18n/index.ts'
  import Picture from './Picture.svelte'

  const { articles, language }: { articles: ArticleCard[]; language: string } = $props()
</script>

{#if articles.length}
  <ul class="grid gap-x-8 gap-y-12 md:grid-cols-3">
    {#each articles as article}
      <li>
        <a href={article.path} class="group block">
          <Picture
            value={article.cover}
            ratio={3 / 2}
            sizes="(min-width: 48rem) 33vw, 100vw"
            class="mb-4 w-full rounded"
            transition={coverName(article._id)}
          />
          <h3 class="title-3 group-hover:underline">{article.title}</h3>
        </a>
        <p class="text-soft mt-2">{article.excerpt}</p>
        <p class="text-soft mt-3 text-sm">
          <time datetime={article.publishedAt}>{formatDate(article.publishedAt, language)}</time>{#if article.category}
            {`, ${article.category}`}
          {/if}
        </p>
      </li>
    {/each}
  </ul>
{:else}
  <p class="text-soft">{words(language).noArticles}</p>
{/if}
