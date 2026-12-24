<script setup lang="ts">
  import type { Media } from '../../sanity/types.ts'
  import Picture from './Picture.vue'

  /** Image, Mux video, Rive or Lottie. The space is reserved before the file arrives. Other attributes go to the image. */
  defineOptions({ inheritAttrs: false })
  const { value } = defineProps<{ value: Media | null | undefined }>()

  function player() {
    // kit:mux
    if (value?.kind === 'mux')
      return { src: value.video?.playbackId, ratio: value.video?.ratio?.replace(':', ' / ') ?? '16 / 9' }
    // /kit:mux
    return { src: value?.kind !== 'image' && value?.file, ratio: `${value?.width ?? 16} / ${value?.height ?? 9}` }
  }
  const { src, ratio } = player()
  // Vue writes an attribute named loop without its value. Capitals mean the same in HTML and keep it.
  const loop = value?.loop ? { LOOP: 'true' } : {}
</script>

<template>
  <site-media
    v-if="src"
    :kind="value?.kind"
    :src
    v-bind="loop"
    :label="value?.image?.alt ?? undefined"
    :style="{ aspectRatio: ratio }"
  >
    <Picture :value="value?.image" v-bind="$attrs" />
  </site-media>
  <Picture v-else :value="value?.image" v-bind="$attrs" />
</template>
