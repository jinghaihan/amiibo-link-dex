<script setup lang="ts">
import type { Catalog, Figure, Locale, Suggestion } from '@amiibo-link/core'
import { figureKey, figureName, filterLibrary, gameLibrary, gameName, gameSuggestions, searchFigures } from '@amiibo-link/core'
import { languages } from '@amiibo-link/data'
import { useColorMode } from '@vueuse/core'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CatalogSearch from './components/catalog-search.vue'
import DeviceManager from './components/device-manager.vue'
import FigureActions from './components/figure-actions.vue'
import FigureDetail from './components/figure-detail.vue'
import FigureDisplay from './components/figure-display.vue'
import GameLibrary from './components/game-library.vue'
import { loadCatalog } from './domain/catalog'

const { locale, t } = useI18n()
const theme = useColorMode({
  storageKey: 'dex.theme',
  initialValue: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  onChanged(mode, apply) {
    apply(mode)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'dark' ? '#0a0a0a' : '#ffffff')
  },
})
const nextTheme = computed(() => theme.value === 'dark' ? 'light' : 'dark')
const themeLabel = computed(() => t(`theme.${nextTheme.value}`))
const language = computed(() => locale.value as Locale)
const catalog = shallowRef<Catalog>()
const failed = ref(false)
const route = ref(location.hash)
const library = computed(() => catalog.value ? gameLibrary(catalog.value) : [])
const scoped = computed(() => route.value.startsWith('#games/') ? library.value.find(entry => entry.href === route.value) : undefined)
const browsing = computed(() => route.value === '#games' || (route.value.startsWith('#games/') && !scoped.value))
const queries = reactive({ games: '', scoped: '', figures: '' })
const view = computed(() => browsing.value ? 'games' : scoped.value ? 'scoped' : 'figures')
const query = computed({
  get: () => queries[view.value],
  set: (text: string) => { queries[view.value] = text },
})
const visibleGames = computed(() => catalog.value ? filterLibrary(catalog.value, library.value, queries.games) : [])
let libraryScroll = 0
const game = ref<number | null>(null)
const selected = ref<Figure>()
const shown = ref(72)
const scrolled = ref(false)
const trigger = ref<HTMLElement>()
const more = ref<HTMLElement>()
const gameIndex = computed(() => scoped.value?.index ?? game.value)
const currentGame = computed(() => gameIndex.value === null ? undefined : catalog.value?.games[gameIndex.value])
const search = computed(() => catalog.value && !browsing.value ? searchFigures(catalog.value, query.value, gameIndex.value, Boolean(scoped.value)) : undefined)
const results = computed(() => search.value?.figures ?? [])
const suggestions = computed<Suggestion[]>(() => {
  if (browsing.value || !catalog.value || !query.value.trim())
    return []
  return [
    ...(gameIndex.value === null ? gameSuggestions(catalog.value, query.value, language.value) : []),
    ...(search.value?.suggestions ?? []).map(figure => ({
      key: `figure:${figureKey(figure)}`,
      kind: 'figure' as const,
      label: figureName(figure, language.value),
      figure,
    })),
  ]
})

watch([query, route, game], () => {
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
async function onNavigate() {
  const previous = scoped.value
  route.value = location.hash
  selected.value = undefined
  queries.scoped = ''
  await nextTick()
  window.scrollTo(0, browsing.value ? libraryScroll : 0)
  if (previous && browsing.value)
    document.querySelector<HTMLElement>(`.game-card[href="${previous.href}"]`)?.focus({ preventScroll: true })
}
function onScroll() {
  scrolled.value = window.scrollY > 4
  if (browsing.value)
    libraryScroll = window.scrollY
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
  window.addEventListener('hashchange', onNavigate)
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('hashchange', onNavigate)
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
      v-model="query" :options="suggestions" :active-game="!browsing && currentGame ? gameName(currentGame, language) : undefined"
      :browsing="browsing" :scoped="scoped"
      :count="catalog ? (browsing ? visibleGames.length : results.length) : undefined" :scrolled="scrolled"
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
    <GameLibrary v-else-if="browsing" :games="visibleGames" />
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
            <FigureDisplay :figure="figure" :eager="index < 24" />
            <span class="figure-caption">
              <span class="figure-name" :title="figureName(figure, language)">{{ figureName(figure, language) }}</span>
            </span>
          </button>
        </div>
        <button v-if="shown < results.length" ref="more" type="button" class="button show-more" @click="shown += 72">
          {{ t('more') }}
        </button>
      </section>
      <button v-if="scoped && selected" type="button" class="detail-backdrop" :aria-label="t('close')" tabindex="-1" @click="closeDetail" />
      <FigureDetail v-if="selected" :figure="selected" :catalog="catalog" :game-index="gameIndex" :scoped="Boolean(scoped)" :query="query" @close="closeDetail">
        <FigureActions :key="figureKey(selected)" :figure="selected" />
      </FigureDetail>
    </div>
    <div class="footer-tools">
      <button
        type="button" class="button theme-button" :title="themeLabel" :aria-label="themeLabel"
        @click="theme = nextTheme"
      >
        <span :class="theme === 'dark' ? 'i-lucide-moon' : 'i-lucide-sun'" aria-hidden="true" />
      </button>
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
