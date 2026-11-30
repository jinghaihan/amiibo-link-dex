<script setup lang="ts">
import type { Protocol } from '../bluetooth/protocol'
import type { Figure } from '../domain/catalog'
import type { LocalDump } from '../storage/dumps'
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useKeychain } from '../composables/keychain-connection'
import { figureKey } from '../domain/catalog'
import { dumpIdentity, matchesFigure } from '../domain/dump'
import { canGenerate, generateDump } from '../domain/generate-dump'
import { dumps } from '../storage/dumps'

const props = defineProps<{ figure: Figure }>()
const { t } = useI18n()
const { device, state, disconnect, write } = useKeychain()
const key = computed(() => figureKey(props.figure))
const supported = computed(() => canGenerate(props.figure))
const active = computed(() => state.figureKey === key.value)
const pickingProtocol = computed(() => active.value && (state.status === 'protocol' || (state.status === 'failed' && device.value)))
const file = shallowRef<LocalDump>()
const input = ref<HTMLInputElement>()
const error = ref('')
const protocol = ref<Protocol>()
const importing = ref(false)
const loadingFile = ref(true)

onMounted(async () => {
  try {
    if (supported.value)
      file.value = await dumps.get(key.value)
  }
  catch {
    error.value = 'importFailed'
  }
  finally {
    loadingFile.value = false
  }
})

async function importFile(event: Event) {
  const target = event.target as HTMLInputElement
  const selected = target.files?.[0]
  target.value = ''
  if (!selected)
    return
  error.value = ''
  importing.value = true
  try {
    const data = await selected.arrayBuffer()
    const bytes = new Uint8Array(data)
    if (!dumpIdentity(bytes)) {
      error.value = 'invalidFile'
      return
    }
    if (!matchesFigure(bytes, props.figure)) {
      error.value = 'unsupportedFile'
      return
    }
    const record = { figureKey: key.value, filename: selected.name, data }
    await dumps.put(record)
    file.value = record
  }
  catch {
    error.value = 'importFailed'
  }
  finally {
    importing.value = false
  }
}

function download() {
  if (!file.value)
    return
  const url = URL.createObjectURL(new Blob([file.value.data], { type: 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.value.filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function transmit() {
  const { figure } = props
  const saved = file.value
  error.value = ''
  void write(key.value, () => saved ? new Uint8Array(saved.data) : generateDump(figure), pickingProtocol.value ? protocol.value : undefined)
}
</script>

<template>
  <div v-if="supported" class="detail-actions">
    <input ref="input" type="file" accept=".bin,application/octet-stream" hidden @change="importFile">
    <div v-if="device" class="file-status">
      <span class="status-dot" aria-hidden="true" /> {{ t('connected', { name: device.name }) }}
      <button class="text-button" type="button" :disabled="state.busy" @click="disconnect">
        {{ t('disconnect') }}
      </button>
    </div>
    <p v-if="error" class="action-error" role="alert">
      {{ t(error) }}
    </p>
    <template v-else-if="active">
      <p v-if="state.status === 'written'" class="success" role="status">
        {{ t('written') }}
      </p>
      <p v-if="state.status === 'failed'" class="action-error" role="alert">
        {{ t('deviceFailed') }}
      </p>
      <p v-if="state.status === 'unsupported'" class="action-error" role="alert">
        {{ t('unsupportedBluetooth') }}
      </p>
      <p v-if="state.status === 'prepareFailed'" class="action-error" role="alert">
        {{ t('generationFailed') }}
      </p>
      <p v-if="state.status === 'preparing'" role="status">
        {{ t('preparingTag') }}
      </p>
      <p v-if="state.status === 'writing'" role="status">
        {{ state.total ? t('progress', { done: state.progress, total: state.total }) : t('writing') }}
      </p>
      <fieldset v-if="pickingProtocol" class="protocol-choice">
        <legend>{{ t('chooseProtocol') }}</legend>
        <p class="muted">
          {{ t('unknownProtocol') }}
        </p>
        <label><input v-model="protocol" type="radio" value="v1" name="protocol"> {{ t('protocolV1') }}</label>
        <label><input v-model="protocol" type="radio" value="v2" name="protocol"> {{ t('protocolV2') }}</label>
      </fieldset>
    </template>
    <p v-if="file" class="file-status" :title="file.filename">
      <span class="i-lucide-file-check" aria-hidden="true" /> {{ file.filename }}
    </p>
    <div class="detail-buttons">
      <button class="button" type="button" :disabled="state.busy || importing || loadingFile" @click="input?.click()">
        <span class="i-lucide-upload" aria-hidden="true" /> {{ t('importFile') }}
      </button>
      <button v-if="file" class="button file-download" type="button" :aria-label="t('saveFile')" :title="t('saveFile')" @click="download">
        <span class="i-lucide-download" aria-hidden="true" />
      </button>
      <button
        class="button primary" type="button"
        :disabled="state.busy || importing || loadingFile || (pickingProtocol && !protocol)" @click="transmit"
      >
        {{ pickingProtocol ? t('confirmProtocol') : t('write') }}
      </button>
    </div>
  </div>
  <div v-else class="detail-actions muted">
    <p>{{ t('unsupportedTag') }}</p>
  </div>
</template>
