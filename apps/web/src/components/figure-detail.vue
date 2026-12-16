<script setup lang="ts">
import type { Catalog, Figure, Locale } from '@amiibo-link/core'
import { figureDetails, figureKey, figureName, gameName } from '@amiibo-link/core'
import { rewardName } from '@amiibo-link/data'
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import switch2Logo from '../assets/nintendo-switch-2.svg'
import switchLogo from '../assets/nintendo-switch.svg'
import FigureDisplay from './figure-display.vue'
import RewardRow from './reward-row.vue'
import RewardTable from './reward-table.vue'

const props = defineProps<{ scoped: boolean, figure: Figure, catalog: Catalog, gameIndex: number | null, query: string }>()
defineEmits<{ close: [] }>()
const { locale, t } = useI18n()
const panel = ref<HTMLElement>()
const body = ref<HTMLElement>()
const context = computed(() => JSON.stringify([figureKey(props.figure), props.gameIndex, props.query]))
watch(() => props.figure, async () => {
  await nextTick()
  panel.value?.focus({ preventScroll: true })
}, { immediate: true })
const language = computed(() => locale.value as Locale)
const orList = computed(() => new Intl.ListFormat(language.value, { type: 'disjunction' }))
const bellFormat = computed(() => new Intl.NumberFormat(language.value))
const platformLogos = { 'Switch': switchLogo, 'Switch 2': switch2Logo, 'Wii U': undefined, '3DS': undefined }
const records = computed(() => figureDetails(props))

function keepTitleVisible(event: MouseEvent) {
  const section = (event.currentTarget as HTMLElement).parentElement
  if (!body.value || !(section instanceof HTMLDetailsElement) || !section.open)
    return
  const offset = section.getBoundingClientRect().top - body.value.getBoundingClientRect().top
  if (offset < 0)
    body.value.scrollTop += offset
}
</script>

<template>
  <aside ref="panel" class="detail" :class="{ 'detail-scoped': scoped }" tabindex="-1" aria-labelledby="detail-title" data-detail>
    <div class="detail-header">
      <div class="detail-heading">
        <FigureDisplay :figure="figure" eager />
        <h1 id="detail-title">
          {{ figureName(figure, language) }}
        </h1>
      </div>
      <button type="button" class="icon-button detail-close" :aria-label="t('close')" @click="$emit('close')">
        <span class="i-lucide-x" aria-hidden="true" />
      </button>
    </div>
    <div :key="context" ref="body" class="detail-main">
      <p v-if="!records.length" class="muted">
        {{ t('noEffects') }}
      </p>
      <component
        :is="scoped ? 'section' : 'details'" v-for="(record, index) in records"
        :key="record.index" class="game-detail" :class="{ 'game-match': record.matchesReward }" :open="scoped ? undefined : index === 0"
      >
        <summary v-if="!scoped" @click="keepTitleVisible">
          <span>{{ gameName(record.title, language) }}</span>
          <span class="game-platform">
            <template v-for="platform in record.platforms" :key="platform">
              <img v-if="platformLogos[platform]" :src="platformLogos[platform]" :alt="`Nintendo ${platform}`" :title="`Nintendo ${platform}`">
              <span v-else>{{ platform }}</span>
            </template>
          </span>
          <span class="i-lucide-chevron-down game-chevron" aria-hidden="true" />
        </summary>
        <template v-if="record.animalCrossing">
          <ul class="reward-list">
            <li v-if="record.animalCrossing.residents.length">
              <span class="reward-name">
                {{ orList.format(record.animalCrossing.residents.map(names => names[language] ?? names.en)) }}
              </span>
              <span class="reward-note">{{ t(record.animalCrossing.collaboration ? 'acnh.crossoverCamp' : 'acnh.camp') }}</span>
            </li>
            <li v-for="poster in record.animalCrossing.posters" :key="poster.names.en">
              <span class="reward-name">{{ poster.names[language] ?? poster.names.en }}</span>
              <span class="reward-note">{{ t('acnh.poster', { price: bellFormat.format(poster.price) }) }}</span>
            </li>
            <li v-if="record.animalCrossing.photo">
              {{ t('acnh.photo') }}
            </li>
            <li v-if="record.animalCrossing.coffee">
              {{ t('acnh.coffee') }}
            </li>
            <li v-if="record.animalCrossing.vacationHome">
              {{ t('acnh.vacationHome') }}
            </li>
            <li v-if="record.animalCrossing.hotel">
              {{ t('acnh.hotel') }}
            </li>
          </ul>
          <details v-if="record.animalCrossing.shop?.length" class="reward-shop">
            <summary>
              <span>{{ t('acnh.shop', { count: record.animalCrossing.shop.length }) }}</span>
              <span class="i-lucide-chevron-down game-chevron" aria-hidden="true" />
            </summary>
            <ul class="reward-list">
              <RewardRow
                v-for="item in record.animalCrossing.shop" :key="item.names.en"
                :name="item.names[language] ?? item.names.en"
                :note="t('acnh.bells', { price: bellFormat.format(item.price) })"
                :image="record.images?.[item.names.en]"
              />
            </ul>
          </details>
          <div class="reward-sources">
            <a class="source-link" :href="record.animalCrossing.source" target="_blank" rel="noopener noreferrer">{{ t('source') }} <span class="i-lucide-arrow-up-right" aria-hidden="true" /></a>
            <a class="source-link" :href="record.animalCrossing.translations" target="_blank" rel="noopener noreferrer">{{ t('acnh.translations') }} <span class="i-lucide-arrow-up-right" aria-hidden="true" /></a>
          </div>
        </template>
        <RewardTable
          v-else-if="record.verified?.table"
          :table="record.verified.table" :images="record.images" :query="query"
        />
        <ul v-else-if="record.verified" class="reward-list">
          <RewardRow
            v-for="item in record.verified.items" :key="item.name"
            :name="rewardName(item, language)"
            :note="t(`rewardNotes.${item.note}`)"
            :image="record.images?.[item.name]"
          />
        </ul>
        <ul v-else class="reward-list">
          <li v-for="effect in record.effects" :key="effect.text" lang="en">
            {{ effect.text }} <span v-if="effect.write" class="reward-note">{{ t('writesToTag') }}</span>
          </li>
        </ul>
        <a v-if="record.verified" class="source-link" :href="record.verified.url" target="_blank" rel="noopener noreferrer">{{ t('source') }} <span class="i-lucide-arrow-up-right" aria-hidden="true" /></a>
      </component>
    </div>
    <slot />
  </aside>
</template>
