<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ name: string, note: string, image?: string }>()
const loadedImage = ref<string>()
const failedImage = ref<string>()
</script>

<template>
  <li class="reward-row">
    <div class="reward-copy">
      <span class="reward-name">{{ name }}</span>
      <span class="reward-note">{{ note }}</span>
    </div>
    <img
      v-if="image && image !== failedImage"
      :key="image"
      class="reward-thumbnail" :data-loaded="image === loadedImage || undefined"
      :src="image" alt="" width="44" height="44"
      loading="lazy" decoding="async" referrerpolicy="no-referrer"
      @load="loadedImage = image" @error="failedImage = image"
    >
  </li>
</template>
