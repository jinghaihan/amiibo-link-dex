<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ src: string, eager?: boolean }>()
const failed = ref<string>()

async function reveal(event: Event) {
  const image = event.currentTarget as HTMLImageElement
  await image.decode().catch(() => {})
  if (image.naturalWidth)
    image.dataset.loaded = ''
}
</script>

<template>
  <img
    v-if="failed !== src" :key="src" :src="src" class="catalog-image" alt=""
    :loading="eager ? 'eager' : 'lazy'" decoding="async" referrerpolicy="no-referrer"
    @load="reveal" @error="failed = src"
  >
  <slot v-else />
</template>

<style>
.catalog-image { opacity: 0; transition: opacity 260ms ease-out, transform 180ms; }
.catalog-image[data-loaded] { opacity: 1; }
</style>
