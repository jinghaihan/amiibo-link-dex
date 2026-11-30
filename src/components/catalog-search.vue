<script setup lang="ts">
import type { Suggestion } from '../domain/catalog'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import amiiboLogo from '../assets/amiibo-logo.svg'

const props = defineProps<{ options: Suggestion[], activeGame?: string }>()
const emit = defineEmits<{ select: [option: Suggestion], clearGame: [] }>()
const query = defineModel<string>({ required: true })
const { t } = useI18n()
const focused = ref(false)
const active = ref(0)
const expanded = computed(() => focused.value && props.options.length > 0 && query.value.trim().length > 0)
const input = ref<HTMLInputElement>()
watch(query, () => {
  active.value = 0
})

function select(option: Suggestion) {
  focused.value = false
  emit('select', option)
}
function keydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && expanded.value) {
    focused.value = false
    event.stopPropagation()
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (!props.options.length)
      return
    event.preventDefault()
    if (!expanded.value) {
      active.value = 0
      focused.value = true
      return
    }
    active.value = (active.value + (event.key === 'ArrowDown' ? 1 : -1) + props.options.length) % props.options.length
    document.getElementById(`suggestion-${active.value}`)?.scrollIntoView({ block: 'nearest' })
  }
  if (event.key === 'Enter' && expanded.value && props.options[active.value]) {
    event.preventDefault()
    select(props.options[active.value]!)
  }
}
</script>

<template>
  <div class="search-shell">
    <div class="search-field" @click="input?.focus()">
      <span class="search-brand">
        <img :src="amiiboLogo" alt="amiibo" width="86" height="20">
      </span>
      <span class="i-lucide-search search-icon" aria-hidden="true" />
      <button v-if="activeGame" class="game-chip" type="button" :aria-label="t('clearGame')" :title="activeGame" @click.stop="emit('clearGame'); input?.focus()">
        <span class="game-chip-label">{{ activeGame }}</span>
        <span class="i-lucide-x" aria-hidden="true" />
      </button>
      <input
        ref="input" v-model="query" :placeholder="t('search')" :aria-label="t('search')" role="combobox"
        autocomplete="off" spellcheck="false" aria-autocomplete="list" aria-controls="suggestions" :aria-expanded="expanded"
        :aria-activedescendant="expanded ? `suggestion-${active}` : undefined"
        @focus="focused = true" @blur="focused = false" @input="focused = true" @keydown="keydown"
      >
    </div>
    <ul v-show="expanded" id="suggestions" class="suggestions" role="listbox" :aria-label="t('search')">
      <li
        v-for="(option, index) in options" :id="`suggestion-${index}`" :key="option.key"
        class="suggestion" :class="{ 'suggestion-selected': index === active }"
        role="option" :aria-selected="index === active" @pointermove="active = index"
        @pointerdown.prevent @click="select(option)"
      >
        <span :class="option.kind === 'game' ? 'i-lucide-gamepad-2' : 'i-lucide-box'" aria-hidden="true" />
        <span class="suggestion-label">{{ option.label }}</span>
        <span class="muted">{{ option.subtitle || t(option.kind === 'game' ? 'games' : 'figures') }}</span>
        <span v-if="index === active" class="i-lucide-corner-down-left muted" aria-hidden="true" />
      </li>
    </ul>
  </div>
</template>
