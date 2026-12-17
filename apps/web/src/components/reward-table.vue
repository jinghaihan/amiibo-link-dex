<script setup lang="ts">
import type { Locale, RewardTable } from '@amiibo-link/data'
import { rewardGroups, rewardMatcher, rewardStage } from '@amiibo-link/core'
import { rewardName } from '@amiibo-link/data'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import CatalogImage from './catalog-image.vue'
import RewardRow from './reward-row.vue'

const props = defineProps<{ table: RewardTable, images?: Record<string, string>, query: string }>()
const { t, locale } = useI18n()
const stages = props.table.stages ?? []
const storageKey = `dex.progress.${props.table.key}`
const matches = rewardMatcher(props.query)
const stage = ref(rewardStage(props.table, localStorage.getItem(storageKey), matches))

function selectStage(index: number) {
  stage.value = index
  localStorage.setItem(storageKey, stages[index]!)
}

const number = computed(() => new Intl.NumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 2 }))
function percent(value: number) {
  return number.value.format(value / 100)
}
const groups = computed(() => rewardGroups(props.table, stage.value, matches))
const hasHit = computed(() => groups.value.some(group => group.hit) || props.table.specials?.some(matches))
</script>

<template>
  <div class="reward-table">
    <div v-if="stages.length" class="progress-options" role="group" :aria-label="t('drops.progress')">
      <button
        v-for="(label, index) of stages" :key="label" type="button"
        :aria-pressed="stage === index" @click="selectStage(index)"
      >
        {{ t(`drops.${label}`) }}
      </button>
    </div>
    <p v-if="table.intro" class="drop-note">
      {{ t(`drops.${table.intro}`) }}
    </p>
    <ul v-if="table.specials?.length" class="reward-list">
      <RewardRow
        v-for="item in table.specials" :key="item.name" :class="{ 'drop-match': matches(item) }"
        :name="rewardName(item, locale as Locale)" :note="t(`rewardNotes.${item.note}`)" :image="images?.[item.name]"
      />
    </ul>
    <details
      v-for="(group, index) of groups" :key="group.label" class="drop-group"
      :open="hasHit ? group.hit : index === 0"
    >
      <summary>
        <span class="i-lucide-chevron-right game-chevron" aria-hidden="true" />
        <span>{{ t(`drops.${group.label}`) }}</span>
        <span v-if="group.quantity" class="drop-count">× {{ group.quantity }}</span>
        <span v-if="group.items.length && group.rate != null" class="drop-chance">{{ percent(group.rate) }}</span>
      </summary>
      <p v-if="!group.items.length" class="drop-note">
        {{ t('drops.noDrop') }}
      </p>
      <template v-else>
        <div v-if="group.column" class="drop-columns">
          <span>{{ t('drops.item') }}</span>
          <span>{{ t(`drops.${group.column}`) }}</span>
          <span v-if="group.baseColumn" :title="t('drops.baseInfo')">{{ t(`drops.${group.baseColumn}`) }}</span>
        </div>
        <ul class="reward-list">
          <li
            v-for="item in group.items" :key="`${item.name}/${item.count}`" class="drop-item"
            :class="{ 'drop-match': matches(item) }"
          >
            <span v-if="images" class="drop-icon">
              <CatalogImage v-if="images?.[item.name]" :src="images[item.name]!" class="reward-thumbnail" width="28" height="28" />
            </span>
            <span class="drop-name">{{ rewardName(item, locale as Locale) }}<span v-if="item.count" class="drop-count"> ×{{ item.count }}</span></span>
            <span v-if="item.value != null" class="drop-rate">{{ item.value }}</span>
            <span v-if="item.rate != null" class="drop-rate">{{ percent(item.rate) }}</span>
            <span v-if="group.baseColumn && group.rate != null && item.rate != null" class="drop-rate">
              {{ percent(group.rate * item.rate / 100) }}
            </span>
          </li>
        </ul>
        <div v-if="group.hints?.length || group.locked || group.partial" class="drop-notes">
          <p v-if="group.locked && group.lockedHint">
            {{ t(`drops.${group.lockedHint}`, { rate: percent(group.locked) }) }}
          </p>
          <p v-if="group.partial">
            {{ t('drops.partial', { rate: percent(group.total + group.locked) }) }}
          </p>
          <p v-for="hint of group.hints" :key="hint">
            {{ t(`drops.${hint}`) }}
          </p>
        </div>
      </template>
    </details>
  </div>
</template>

<style>
.progress-options { display: flex; padding: 3px; gap: 2px; border-radius: 8px; border: 1px solid var(--line); background: var(--track); margin: 12px 0; }
.detail-scoped .progress-options { margin-top: 14px; }
.progress-options button { flex: 1; padding: 5px 2px; min-width: 0; line-height: 1.3; font-size: 12px; min-height: 29px; border-radius: 5px; color: var(--muted); border: none; background: none; text-wrap: balance; }
.progress-options button:hover { color: inherit; }
.progress-options button[aria-pressed="true"] { background: var(--active); color: var(--highlight); font-weight: 550; box-shadow: inset 0 1px #ffffff14, 0 1px 3px var(--overlay-shadow); }
.drop-group { border-top: 1px solid var(--line); font-variant-numeric: tabular-nums; }
.drop-group summary { display: flex; align-items: center; gap: 7px; min-height: 42px; font-weight: 550; cursor: pointer; }
.drop-group summary::-webkit-details-marker { display: none; }
.drop-group[open] .game-chevron { transform: rotate(90deg); }
.drop-chance { margin-left: auto; font-size: 13px; }
.drop-count, .drop-columns, .drop-note, .drop-notes { color: var(--muted); font-size: 12px; font-weight: 400; }
.drop-columns, .reward-table .reward-list .drop-item { display: flex; align-items: center; gap: 8px; }
.drop-columns { padding: 0 0 6px; }
.drop-columns > :first-child, .drop-name { flex: 1; overflow-wrap: anywhere; }
.drop-columns > :not(:first-child), .drop-rate { width: max(17%, 50px); text-align: right; overflow-wrap: anywhere; }
.reward-table .reward-list .drop-item { min-height: 38px; padding: 5px 0; font-size: 13px; border-top: 1px solid var(--hairline); }
.drop-icon, .drop-icon .reward-thumbnail { width: 28px; height: 28px; flex: none; }
.drop-match { background: var(--match); border-radius: 5px; }
.drop-notes, .drop-note { margin: 0 0 12px; line-height: 1.6; text-wrap: pretty; }
.drop-notes { padding-top: 7px; border-top: 1px solid var(--hairline); }
.drop-notes p { margin: 0; }
.reward-table { border-bottom: 1px solid var(--line); margin-bottom: 10px; }
@media (max-width: 780px) {
  .detail-scoped:has(.reward-table) { top: calc(var(--gutter) + 58px); }
  .detail-scoped:has(.reward-table) .detail-main { flex: 1; }
  .detail-scoped:has(.reward-table) .detail-heading { flex-direction: row; padding: 0 38px 0 6px; text-align: left; gap: 10px; }
  .detail-scoped:has(.reward-table) .figure-display { width: min(110px, 16dvh); }
}
</style>
