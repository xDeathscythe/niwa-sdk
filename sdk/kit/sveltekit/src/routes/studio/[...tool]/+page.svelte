<script lang="ts">
  import { projectId } from '../../../../sanity/project.ts'
  import { program } from '../../../client/address.ts'
</script>

<svelte:head>
  <title>Studio</title>
  <meta name="robots" content="noindex" />
</svelte:head>

{#if projectId}
  <div id="studio" style="position: fixed; inset: 0;"></div>
  <script type="module" src={program('studio')}></script>
{:else}
  <p style="font: 1rem system-ui; padding: 3rem;">Run “npm run setup” to connect a Sanity project.</p>
{/if}
