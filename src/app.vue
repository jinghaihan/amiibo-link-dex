<script setup lang="ts">
import type { Catalog, Figure, Locale, Suggestion } from './domain/catalog'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CatalogSearch from './components/catalog-search.vue'
import DeviceManager from './components/device-manager.vue'
import FigureActions from './components/figure-actions.vue'
import FigureDetail from './components/figure-detail.vue'
import { figureKey, figureName, gameName, gameSuggestions, loadCatalog, searchFigures } from './domain/catalog'
import { languages } from './locales/languages'

const { locale, t } = useI18n()
const language = computed(() => locale.value as Locale)
const catalog = shallowRef<Catalog>()
const failed = ref(false)
const query = ref('')
const game = ref<number | null>(null)
const selected = ref<Figure>()
const shown = ref(72)
const scrolled = ref(false)
const trigger = ref<HTMLElement>()
const more = ref<HTMLElement>()
const currentGame = computed(() => game.value === null ? undefined : catalog.value?.games[game.value])
const search = computed(() => catalog.value ? searchFigures(catalog.value, query.value, game.value) : undefined)
const results = computed(() => search.value?.figures ?? [])
const suggestions = computed<Suggestion[]>(() => {
  if (!catalog.value || !query.value.trim())
    return []
  return [
    ...(game.value === null ? gameSuggestions(catalog.value, query.value, language.value) : []),
    ...(search.value?.suggestions ?? []).map(figure => ({
      key: `figure:${figureKey(figure)}`,
      kind: 'figure' as const,
      label: figureName(figure, language.value),
      figure,
    })),
  ]
})

watch([query, game], () => {
  shown.value = 72
})
watch(locale, (value) => {
  localStorage.setItem('dex.locale', value)
  document.documentElement.lang = value
}, { immediate: true })

async function load() {
  failed.value = false
  try {
    catalog.value = await loadCatalog()
  }
  catch {
    failed.value = true
  }
}
function onScroll() {
  scrolled.value = window.scrollY > 4
}
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229 || !selected.value)
    return
  if (document.querySelector('dialog[open], [popover]:popover-open'))
    return
  void closeDetail()
}
onMounted(() => {
  void load()
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('keydown', onKeydown)
})

watch(more, (element, _, cleanup) => {
  if (!element)
    return
  const observer = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting)
      shown.value += 72
  }, { rootMargin: '180px' })
  observer.observe(element)
  cleanup(() => observer.disconnect())
})

function select(option: Suggestion) {
  if (option.game !== undefined) {
    game.value = option.game
    query.value = ''
    selected.value = undefined
  }
  else if (option.figure) {
    trigger.value = document.querySelector<HTMLElement>('.search-field input') ?? undefined
    selected.value = option.figure
  }
}
function openFigure(figure: Figure, event: MouseEvent) {
  trigger.value = event.currentTarget as HTMLElement
  selected.value = figure
}
async function closeDetail() {
  selected.value = undefined
  await nextTick()
  trigger.value?.focus({ preventScroll: true })
}
</script>

<template>
  <main class="app">
    <CatalogSearch
      v-model="query" :options="suggestions" :active-game="currentGame && gameName(currentGame, language)"
      :count="catalog ? results.length : undefined" :scrolled="scrolled"
      @select="select" @submit="selected = undefined" @clear-game="game = null"
    />
    <p v-if="failed" class="empty-state">
      {{ t('unavailable') }} <button class="button" type="button" @click="load">
        {{ t('retry') }}
      </button>
    </p>
    <p v-else-if="!catalog" role="status" class="empty-state">
      {{ t('loading') }}
    </p>
    <div v-else class="workspace" :class="{ 'with-detail': selected }">
      <section class="collection" :aria-label="t('figures')">
        <p v-if="!results.length" role="status" class="empty-state">
          {{ t('noResults') }}
        </p>
        <div v-else class="catalog-grid" data-catalog>
          <button
            v-for="(figure, index) in results.slice(0, shown)" :key="figureKey(figure)" type="button"
            class="figure-card" :class="{ 'figure-selected': selected && figureKey(selected) === figureKey(figure) }"
            :aria-pressed="Boolean(selected && figureKey(selected) === figureKey(figure))"
            :data-figure="figureKey(figure)" @click="openFigure(figure, $event)"
          >
            <span class="figure-name">{{ figureName(figure, language) }}</span>
            <img :src="figure.image" alt="" :loading="index < 24 ? 'eager' : 'lazy'" decoding="async" referrerpolicy="no-referrer">
          </button>
        </div>
        <button v-if="shown < results.length" ref="more" type="button" class="button show-more" @click="shown += 72">
          {{ t('more') }}
        </button>
      </section>
      <FigureDetail v-if="selected" :figure="selected" :catalog="catalog" :game-index="game" :query="query" @close="closeDetail">
        <FigureActions :key="figureKey(selected)" :figure="selected" />
      </FigureDetail>
    </div>
    <div class="footer-tools">
      <label class="locale-button">
        <span class="i-lucide-languages" aria-hidden="true" />
        <select v-model="locale" :aria-label="t('language')">
          <option v-for="(name, code) in languages" :key="code" :value="code" :lang="code">{{ name }}</option>
        </select>
        <span class="i-lucide-chevron-down locale-chevron" aria-hidden="true" />
      </label>
      <DeviceManager />
      <FigureActions />
    </div>
  </main>
</template>
