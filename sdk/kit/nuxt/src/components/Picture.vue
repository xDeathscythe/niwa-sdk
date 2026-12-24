<script setup lang="ts">
  import type { Picture } from '../../sanity/types.ts'
  import { imageSource } from '../server/image.ts'

  const {
    value,
    ratio,
    sizes = '100vw',
    first,
    transition,
  } = defineProps<{
    value: Picture | null | undefined
    /** Width divided by height. The hotspot stays in the picture. */
    ratio?: number
    sizes?: string
    /** For the first image of a page. */
    first?: boolean
    transition?: string
  }>()
  const source = imageSource(value, ratio)
  const preview = value?.asset?.preview
  const style = {
    ...(ratio && { aspectRatio: ratio, objectFit: 'cover' as const }),
    ...(preview && { backgroundImage: `url(${preview})`, backgroundSize: 'cover' }),
    ...(transition && { viewTransitionName: transition }),
  }
</script>

<template>
  <img
    v-if="source"
    :src="source.src"
    :srcset="source.srcSet"
    :sizes="source.srcSet && sizes"
    :width="source.width"
    :height="source.height"
    :alt="value?.alt ?? ''"
    :loading="first ? 'eager' : 'lazy'"
    :fetchpriority="first ? 'high' : undefined"
    decoding="async"
    :style
  />
</template>
