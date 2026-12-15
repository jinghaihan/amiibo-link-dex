<script setup lang="ts">
import type { Suggestion } from '../domain/catalog'
import type { LibraryGame } from '../domain/game-library'
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import amiiboLogo from '../assets/amiibo-logo.svg'

const props = defineProps<{ browsing: boolean, scoped?: LibraryGame, options: Suggestion[], activeGame?: string, count?: number, scrolled?: boolean }>()
const emit = defineEmits<{ select: [option: Suggestion], submit: [], clearGame: [] }>()
const query = defineModel<string>({ required: true })
const { locale, t } = useI18n()
const placeholder = computed(() => t(props.browsing ? 'searchGames' : props.scoped ? 'searchInGame' : 'search'))
const numberFormat = computed(() => new Intl.NumberFormat(locale.value))
const showSuggestions = ref(false)
const activeKey = ref<string>()
const activeIndex = computed(() => props.options.findIndex(option => option.key === activeKey.value))
const expanded = computed(() => showSuggestions.value && props.options.length > 0 && query.value.trim().length > 0)
const input = ref<HTMLInputElement>()
watch(query, () => {
  activeKey.value = undefined
})

function dismissSuggestions() {
  showSuggestions.value = false
  activeKey.value = undefined
}

function select(option: Suggestion) {
  dismissSuggestions()
  input.value?.blur()
  emit('select', option)
}

function clearQuery() {
  query.value = ''
  dismissSuggestions()
  input.value?.focus()
}

async function keydown(event: KeyboardEvent) {
  // Safari can report the IME confirmation keydown with isComposing set to false.
  if (event.isComposing || event.keyCode === 229)
    return

  if (event.key === 'Backspace' && !query.value && props.activeGame && !props.scoped) {
    event.preventDefault()
    emit('clearGame')
    return
  }

  if (event.key === 'Escape' && expanded.value) {
    dismissSuggestions()
    event.stopPropagation()
    return
  }

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const count = props.options.length
    if (!count || !query.value.trim())
      return

    event.preventDefault()
    const forward = event.key === 'ArrowDown'
    const current = activeIndex.value
    const next = current < 0 ? (forward ? 0 : count - 1) : (current + (forward ? 1 : -1) + count) % count
    showSuggestions.value = true
    activeKey.value = props.options[next]?.key
    await nextTick()
    document.getElementById(`suggestion-${next}`)?.scrollIntoView({ block: 'nearest' })
    return
  }

  if (event.key === 'Enter') {
    event.preventDefault()
    const option = expanded.value ? props.options[activeIndex.value] : undefined
    if (option) {
      select(option)
    }
    else {
      dismissSuggestions()
      input.value?.blur()
      emit('submit')
    }
  }
}
</script>

<template>
  <div class="search-shell" :class="{ 'search-shell-scrolled': scrolled }">
    <a v-if="scoped" href="#games" class="game-back" :aria-label="t('backToGames')" :title="t('backToGames')">
      <span class="i-lucide-arrow-left" aria-hidden="true" />
      <img v-if="scoped.cover" :src="scoped.cover" alt="" referrerpolicy="no-referrer" @error="($event.target as HTMLImageElement).hidden = true">
      <span class="game-chip-label">{{ activeGame }}</span>
    </a>
    <div class="search-field" @click="input?.focus()">
      <span v-if="!scoped" class="search-brand">
        <img :src="amiiboLogo" alt="amiibo" width="86" height="20">
      </span>
      <span class="i-lucide-search search-icon" aria-hidden="true" />
      <button v-if="activeGame && !scoped" class="game-chip" type="button" :aria-label="t('clearGame')" :title="activeGame" @click.stop="emit('clearGame'); input?.focus()">
        <span class="game-chip-label">{{ activeGame }}</span>
        <span class="i-lucide-x" aria-hidden="true" />
      </button>
      <input
        ref="input" v-model="query" :placeholder="placeholder" :aria-label="placeholder" role="combobox"
        autocomplete="off" enterkeyhint="search" spellcheck="false"
        aria-autocomplete="list" aria-controls="suggestions" :aria-expanded="expanded"
        :aria-activedescendant="expanded && activeIndex >= 0 ? `suggestion-${activeIndex}` : undefined"
        @focus="showSuggestions = true" @blur="dismissSuggestions" @input="showSuggestions = true" @keydown="keydown"
      >
      <button v-if="query" type="button" class="icon-button search-clear" :aria-label="t('clearSearch')" :title="t('clearSearch')" @click.stop="clearQuery">
        <span class="i-lucide-x" aria-hidden="true" />
      </button>
      <span v-if="count !== undefined" class="search-count muted">{{ numberFormat.format(count) }}</span>
    </div>
    <nav v-if="!scoped" class="catalog-views">
      <a href="#amiibo" :aria-current="!browsing ? 'page' : undefined" :aria-label="t('figures')" :title="t('figures')">
        <span class="i-lucide-box" aria-hidden="true" /><span>{{ t('figures') }}</span>
      </a>
      <a href="#games" :aria-current="browsing ? 'page' : undefined" :aria-label="t('games')" :title="t('games')">
        <span class="i-lucide-gamepad-2" aria-hidden="true" /><span>{{ t('games') }}</span>
      </a>
    </nav>
    <ul v-show="expanded" id="suggestions" class="suggestions" role="listbox" :aria-label="placeholder">
      <li
        v-for="(option, index) in options" :id="`suggestion-${index}`" :key="option.key"
        class="suggestion" :class="{ 'suggestion-selected': option.key === activeKey }"
        role="option" :aria-selected="option.key === activeKey"
        @pointerdown.prevent @click="select(option)"
      >
        <span :class="option.kind === 'game' ? 'i-lucide-gamepad-2' : 'i-lucide-box'" aria-hidden="true" />
        <span class="suggestion-label">{{ option.label }}</span>
        <span class="muted">{{ option.subtitle || t(option.kind === 'game' ? 'games' : 'figures') }}</span>
        <span v-if="option.key === activeKey" class="i-lucide-corner-down-left muted" aria-hidden="true" />
      </li>
    </ul>
  </div>
</template>
