<script lang="ts">
  import { words } from '../../i18n/index.ts'
  import Heading from './Heading.svelte'
  import type { Props } from './props.ts'

  const { heading, text, language, offers, count }: Props<'offers'> = $props()
</script>

<div class="wrap">
  <Heading {heading} {text} />
  {#if offers?.length}
    <ul class="grid gap-8 md:grid-cols-3">
      {#each offers.slice(0, count) as offer}
        <li>
          <a href={offer.url} class="group block">
            {#if offer.image}
              <img
                src={offer.image}
                alt={offer.alt}
                loading="lazy"
                class="mb-4 aspect-4/3 w-full rounded object-cover"
              />
            {/if}
            <h3 class="title-3 group-hover:underline">{offer.title}</h3>
            <p class="text-soft mt-1">{offer.price}</p>
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="text-soft">{words(language).offersUnavailable}</p>
  {/if}
</div>
