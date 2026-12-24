<script lang="ts">
  import { program } from '../client/address.ts'
  // kit:niwa
  import { niwaScript } from '../server/niwa.ts'

  // /kit:niwa

  const props: { language: string; preview: boolean } = $props()
</script>

<svelte:head>
  <script type="module" src={program('elements')}></script>
  {#if props.preview}
    <script type="module" src={program('preview')}></script>
  {/if}
  <!-- kit:niwa -->
  {#if niwaScript}
    <script defer src={niwaScript.src} data-store={niwaScript.store} data-locale={props.language}></script>
  {/if}
  <!-- /kit:niwa -->
  <!-- Vercel Web Analytics counts visits without cookies. Turn it on in the project settings of Vercel. -->
  {#if process.env.VERCEL}
    <script defer src="/_vercel/insights/script.js"></script>
  {/if}
</svelte:head>
