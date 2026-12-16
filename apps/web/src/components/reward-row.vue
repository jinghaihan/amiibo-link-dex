<script setup lang="ts">
import CatalogImage from './catalog-image.vue'

defineProps<{ name: string, note: string, image?: string }>()
</script>

<template>
  <li class="reward-row">
    <div class="reward-copy">
      <span class="reward-name">{{ name }}</span>
      <span class="reward-note">{{ note }}</span>
    </div>
    <CatalogImage v-if="image" :src="image" class="reward-thumbnail" width="44" height="44" />
  </li>
</template>
