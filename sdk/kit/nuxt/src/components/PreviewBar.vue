<script setup lang="ts">
  import { words } from '../i18n/index.ts'

  const { language } = defineProps<{ language: string }>()
  const t = words(language)
</script>

<template>
  <form action="/api/draft/disable" method="post" class="preview-bar">
    {{ t.previewing }} <button type="submit">{{ t.stopPreview }}</button>
  </form>
</template>
