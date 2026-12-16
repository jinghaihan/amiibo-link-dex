<script setup lang="ts">
import type { LibraryGame, Locale } from '@amiibo-link/core'
import { gameName } from '@amiibo-link/core'
import { onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import switch2Logo from '../assets/nintendo-switch-2.svg'
import switchLogo from '../assets/nintendo-switch.svg'

defineProps<{ games: LibraryGame[] }>()
const { locale, t } = useI18n()
const logos = { 'Switch': switchLogo, 'Switch 2': switch2Logo, 'Wii U': undefined, '3DS': undefined }

function checkHoverSpace() {
  const card = document.querySelector('.game-card:hover')
  if (!card)
    return
  const header = document.querySelector('.search-shell')
  const gap = card.getBoundingClientRect().top - (header?.getBoundingClientRect().bottom ?? 0)
  card.classList.toggle('near-header', gap < 3)
}

onMounted(() => {
  window.addEventListener('scroll', checkHoverSpace, { passive: true })
  window.addEventListener('resize', checkHoverSpace)
})
onUnmounted(() => {
  window.removeEventListener('scroll', checkHoverSpace)
  window.removeEventListener('resize', checkHoverSpace)
})
</script>

<template>
  <section class="game-library" :aria-label="t('games')">
    <p v-if="!games.length" class="empty-state" role="status">
      {{ t('noGames') }}
    </p>
    <div v-else class="game-grid">
      <a v-for="entry in games" :key="entry.href" :href="entry.href" class="game-card" @pointerenter="checkHoverSpace">
        <span class="cartridge" :data-platform="entry.displayPlatform" aria-hidden="true">
          <span class="game-cover">
            <span class="i-lucide-gamepad-2" aria-hidden="true" />
            <img v-if="entry.cover" :src="entry.cover" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" @error="($event.target as HTMLImageElement).hidden = true">
          </span>
        </span>
        <span class="game-title" :title="gameName(entry.game, locale as Locale)">{{ gameName(entry.game, locale as Locale) }}</span>
        <span class="game-meta">
          <span>{{ entry.count }} amiibo</span>
          <span v-for="platform in entry.platforms" :key="platform" class="game-system">
            <img v-if="logos[platform]" :src="logos[platform]" :alt="platform" :title="platform">
            <template v-else>{{ platform }}</template>
          </span>
        </span>
      </a>
    </div>
  </section>
</template>
