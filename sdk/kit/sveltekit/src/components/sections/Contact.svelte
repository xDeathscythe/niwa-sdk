<script lang="ts">
  import ContactForm from '../ContactForm.svelte'
  import type { Props } from './props.ts'

  const { heading, text, language, path }: Props<'contact'> = $props()
</script>

<div class="wrap grid gap-10 md:grid-cols-[1fr_1.3fr]">
  <div>
    <h2 class="title-2">{heading}</h2>
    {#if text}
      <p class="lead mt-4">{text}</p>
    {/if}
  </div>
  <ContactForm {language} {path} />
</div>
