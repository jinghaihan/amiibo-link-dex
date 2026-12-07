<script setup lang="ts">
import type { Figure } from '../domain/catalog'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { supportsWebBluetooth } from '../bluetooth/keychain'
import { useKeychain } from '../composables/keychain-connection'
import { figureKey } from '../domain/catalog'
import { dumpIdentity, matchesFigure } from '../domain/dump'
import { canGenerate, generateDump } from '../domain/generate-dump'

const props = defineProps<{ figure?: Figure }>()
const { t } = useI18n()
const { device, state, write } = useKeychain()
const key = computed(() => props.figure ? figureKey(props.figure) : 'local-file')
const generates = computed(() => props.figure && canGenerate(props.figure))
const active = computed(() => state.figureKey === key.value)
const file = shallowRef<{ name: string, data: Uint8Array }>()
const input = ref<HTMLInputElement>()
const error = ref('')
const reading = ref(false)
const transmitting = ref(false)
const dismissed = ref(false)
let mounted = true
onBeforeUnmount(() => {
  mounted = false
})

const working = computed(() =>
  reading.value
  || transmitting.value
  || (state.busy && active.value && (state.status === 'preparing' || state.status === 'detecting' || state.status === 'writing')),
)
const progressPercent = computed(() => state.total ? Math.min(100, Math.round((state.progress / state.total) * 100)) : 0)

const showStatus = computed(() => {
  const hasMessage = Boolean(error.value || (active.value && state.status))
  if (props.figure)
    return Boolean(device.value || hasMessage)
  return !dismissed.value && hasMessage
})

watch([error, () => active.value ? state.status : ''], ([nextError, nextStatus]) => {
  if (nextError || nextStatus)
    dismissed.value = false
})

const continuing = computed(() => active.value && (state.status === 'connect' || state.status === 'fileFailed' || state.status === 'detectionFailed') && file.value)
const label = computed(() => {
  if (state.status === 'connect' && (generates.value || continuing.value))
    return 'reselectDevice'
  if (continuing.value)
    return 'write'
  return generates.value ? 'write' : 'importFile'
})

async function runWrite(prepare: Uint8Array | (() => Promise<Uint8Array>)) {
  transmitting.value = true
  try {
    await write(key.value, prepare)
  }
  finally {
    transmitting.value = false
  }
}

function transmit() {
  if (reading.value || state.busy)
    return
  dismissed.value = false
  if (!supportsWebBluetooth()) {
    error.value = 'unsupportedBluetooth'
    return
  }
  const figure = props.figure
  if (generates.value && figure) {
    error.value = ''
    void runWrite(() => generateDump(figure))
  }
  else if (continuing.value && file.value) {
    error.value = ''
    void runWrite(file.value.data)
  }
  else {
    input.value?.click()
  }
}

async function importFile(event: Event) {
  const target = event.target as HTMLInputElement
  const selected = target.files?.[0]
  target.value = ''
  if (!selected || reading.value || state.busy)
    return
  reading.value = true
  dismissed.value = false
  file.value = undefined
  error.value = ''
  try {
    const data = new Uint8Array(await selected.arrayBuffer())
    if (!mounted)
      return
    const tag = dumpIdentity(data)
    if (!tag) {
      error.value = 'invalidFile'
      return
    }
    if (props.figure && !matchesFigure(tag, props.figure)) {
      error.value = 'unsupportedFile'
      return
    }
    file.value = { name: selected.name, data }
    void runWrite(data)
  }
  catch {
    error.value = 'importFailed'
  }
  finally {
    reading.value = false
  }
}
</script>

<template>
  <div :class="figure ? 'detail-actions' : 'global-write'">
    <input v-if="!generates" ref="input" type="file" accept=".bin,application/octet-stream" hidden @change="importFile">
    <div v-if="showStatus" :class="figure ? 'detail-status' : 'write-popover'">
      <button v-if="!figure && !reading && !state.busy" class="icon-button write-popover-close" type="button" :aria-label="t('dismiss')" @click="dismissed = true">
        <span class="i-lucide-x" aria-hidden="true" />
      </button>
      <span v-if="figure && device" class="write-target muted" :title="device.name || 'AmiiboLink'">
        {{ t('writeTarget', { name: device.name || 'AmiiboLink' }) }}
      </span>
      <template v-if="error || (active && state.status)">
        <p v-if="file && !error" class="file-status">
          <span class="i-lucide-file-check" aria-hidden="true" /> {{ file.name }}
        </p>
        <p v-if="error" class="action-error" role="alert">
          {{ t(error) }}
        </p>
        <p v-else-if="state.status === 'written'" class="success" role="status">
          {{ state.deviceFile ? t('fileWritten', { name: state.deviceFile }) : t('written') }}
        </p>
        <p v-else-if="state.status === 'failed'" class="action-error" role="alert">
          {{ t('deviceFailed') }}
        </p>
        <p v-else-if="state.status === 'connect'" class="action-error" role="alert">
          {{ t('writeConnectionFailed') }}
        </p>
        <p v-else-if="state.status === 'fileFailed'" class="action-error" role="alert">
          {{ t('fileTransferFailed') }}
        </p>
        <p v-else-if="state.status === 'detectionFailed'" class="action-error" role="alert">
          {{ t('keychainUnidentified') }}
        </p>
        <p v-else-if="state.status === 'detecting'" role="status">
          {{ t('detectingKeychain') }}
        </p>
        <p v-else-if="state.status === 'unsupported'" class="action-error" role="alert">
          {{ t('unsupportedBluetooth') }}
        </p>
        <p v-else-if="state.status === 'prepareFailed'" class="action-error" role="alert">
          {{ t('generationFailed') }}
        </p>
        <p v-else-if="state.status === 'preparing'" role="status">
          {{ t('preparingTag') }}
        </p>
        <div v-else-if="state.status === 'writing'" class="write-progress" role="status">
          <p>{{ state.total ? t('progress', { done: state.progress, total: state.total }) : t('writing') }}</p>
          <div v-if="state.total" class="write-progress-track" aria-hidden="true">
            <div class="write-progress-fill" :style="{ width: `${progressPercent}%` }" />
          </div>
        </div>
      </template>
    </div>
    <button
      class="button" :class="{ primary: figure }" type="button"
      :aria-label="!figure ? t(label) : undefined" :title="!figure ? t(label) : undefined"
      :aria-busy="working || undefined"
      :disabled="reading || state.busy" @click="transmit"
    >
      <span v-if="working" class="i-lucide-loader-circle write-spinner" aria-hidden="true" />
      <span v-else-if="label === 'importFile'" class="i-lucide-upload" aria-hidden="true" />
      <span v-else-if="!figure" class="i-lucide-send" aria-hidden="true" />
      <span :class="{ 'footer-tool-label': !figure }">{{ t(label) }}</span>
    </button>
  </div>
</template>
