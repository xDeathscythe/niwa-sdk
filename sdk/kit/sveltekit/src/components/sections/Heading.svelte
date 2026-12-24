<script lang="ts">
  const { heading, text }: { heading?: string; text?: string } = $props()
</script>

{#if heading}
  <div class="mb-10 max-w-2xl">
    <h2 class="title-2">{heading}</h2>
    {#if text}
      <p class="lead mt-4">{text}</p>
    {/if}
  </div>
{/if}
