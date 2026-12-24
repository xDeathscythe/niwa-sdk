<script setup lang="ts">
  import type { Link } from '../../sanity/types.ts'
  import { linkHref } from '../server/links.ts'

  /** Every kind of link from the Studio. Without a published target only the label stays. */
  defineOptions({ inheritAttrs: false })
  const { value } = defineProps<{ value: Link | null | undefined }>()
  const href = linkHref(value)
  const outside = value?.newTab === true
</script>

<template>
  <a v-if="href" :href v-bind="$attrs" :target="outside ? '_blank' : undefined" :rel="outside ? 'noopener' : undefined"
    ><slot>{{ value?.label }}</slot></a
  >
  <slot v-else-if="!$attrs.class">{{ value?.label }}</slot>
</template>
