<script setup lang="ts">
  import type { Link } from '../../sanity/types.ts'
  import SiteLink from './SiteLink.vue'

  defineProps<{ value: Link[] | null | undefined }>()
</script>

<template>
  <p v-if="value?.length" class="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
    <SiteLink
      v-for="(link, index) in value"
      :key="link._key"
      :value="link"
      :class="index === 0 ? 'button' : 'text-link'"
    />
  </p>
</template>
