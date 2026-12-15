<script setup lang="ts">
import type { Locale } from '../domain/catalog'
import type { LibraryGame } from '../domain/game-library'
import { useI18n } from 'vue-i18n'
import switch2Logo from '../assets/nintendo-switch-2.svg'
import switchLogo from '../assets/nintendo-switch.svg'
import { gameName } from '../domain/catalog'

defineProps<{ games: LibraryGame[] }>()
const { locale, t } = useI18n()
const logos = { 'Switch': switchLogo, 'Switch 2': switch2Logo, 'Wii U': undefined, '3DS': undefined }
</script>

<template>
  <section class="game-library" :aria-label="t('games')">
    <p v-if="!games.length" class="empty-state" role="status">
      {{ t('noGames') }}
    </p>
    <div v-else class="game-grid">
      <a v-for="entry in games" :key="entry.href" :href="entry.href" class="game-card">
        <span class="cartridge">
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
