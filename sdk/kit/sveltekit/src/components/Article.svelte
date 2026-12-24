<script lang="ts">
  import type { Page } from '../../sanity/types.ts'
  import { formatDate, words } from '../i18n/index.ts'
  import { coverName } from './ArticleList.svelte'
  import Picture from './Picture.svelte'
  import RichText from './RichText.svelte'

  const { page }: { page: Page } = $props()
  const { author, index, publishedAt, language } = $derived(page)
</script>

<article class="wrap py-14 md:py-20">
  {#if index}
    <p class="mb-8"><a href={index.path} class="text-link">{index.title}</a></p>
  {/if}
  <header class="max-w-3xl">
    <h1 class="title-1">{page.title}</h1>
    <p class="lead mt-6">{page.excerpt}</p>
    <p class="text-soft mt-6">
      {author ? `${words(language).by} ${author.name}, ` : ''}{#if publishedAt}
        <time datetime={publishedAt}>{formatDate(publishedAt, language)}</time>
      {/if}
    </p>
  </header>
  <Picture value={page.cover} ratio={2} first class="my-12 w-full rounded" transition={coverName(page._id)} />
  <RichText value={page.body} />
  {#if author?.bio}
    <footer class="border-line mt-16 flex max-w-2xl items-start gap-5 border-t pt-8">
      <Picture value={author.image} ratio={1} sizes="4rem" class="size-16 rounded-full" />
      <div>
        <p>
          {#if author.url}
            <a href={author.url} class="text-link">{author.name}</a>
          {:else}
            {author.name}
          {/if}
        </p>
        <p class="text-soft mt-1">{author.bio}</p>
      </div>
    </footer>
  {/if}
</article>
