<script lang="ts">
  import ArticleList from '../ArticleList.svelte'
  import Heading from './Heading.svelte'
  import type { Props } from './props.ts'

  const { heading, count, articles, language }: Props<'latestArticles'> = $props()
</script>

{#if articles.length}
  <div class="wrap">
    <Heading {heading} />
    <ArticleList articles={articles.slice(0, count)} {language} />
  </div>
{/if}
