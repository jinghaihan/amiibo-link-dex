<script setup lang="ts" generic="T extends string">
defineOptions({ inheritAttrs: false })
defineProps<{ loading?: boolean }>()
const value = defineModel<T>({ required: true })

function onChange(event: Event) {
  const select = event.currentTarget as HTMLSelectElement
  const next = select.value as T
  select.value = value.value
  value.value = next
}
</script>

<template>
  <span class="field-select">
    <select v-bind="$attrs" :value="value" :aria-busy="loading || undefined" @change="onChange">
      <slot />
    </select>
    <span
      class="field-select-chevron" :class="loading ? 'i-lucide-loader-circle field-select-spinner' : 'i-lucide-chevron-down'"
      aria-hidden="true"
    />
  </span>
</template>
