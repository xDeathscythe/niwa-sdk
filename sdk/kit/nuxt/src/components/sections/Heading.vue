<script setup lang="ts">
  defineProps<{ heading?: string | null; text?: string | null }>()
</script>

<template>
  <div v-if="heading" class="mb-10 max-w-2xl">
    <h2 class="title-2">{{ heading }}</h2>
    <p v-if="text" class="lead mt-4">{{ text }}</p>
  </div>
</template>
