<script setup lang="ts">
import type { Protocol } from '../bluetooth/protocol'
import type { Figure } from '../domain/catalog'
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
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
const pickingProtocol = computed(() => active.value && (state.status === 'protocol' || (state.status === 'failed' && device.value)))
const file = shallowRef<{ name: string, data: Uint8Array }>()
const input = ref<HTMLInputElement>()
const error = ref('')
const protocol = ref<Protocol>()
const reading = ref(false)
let mounted = true
onBeforeUnmount(() => {
  mounted = false
})

const continuing = computed(() => active.value && (state.status === 'connect' || state.status === 'fileFailed') && file.value)
const label = computed(() => {
  if (pickingProtocol.value)
    return 'confirmProtocol'
  if (continuing.value)
    return 'write'
  return generates.value ? 'write' : 'importFile'
})

function transmit() {
  if (reading.value || state.busy)
    return
  const figure = props.figure
  error.value = ''
  if (generates.value && figure)
    void write(key.value, () => generateDump(figure), pickingProtocol.value ? protocol.value : undefined)
  else if ((pickingProtocol.value || continuing.value) && file.value)
    void write(key.value, file.value.data, pickingProtocol.value ? protocol.value : undefined)
  else
    input.value?.click()
}

async function importFile(event: Event) {
  const target = event.target as HTMLInputElement
  const selected = target.files?.[0]
  target.value = ''
  if (!selected || reading.value || state.busy)
    return
  reading.value = true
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
    void write(key.value, data)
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
    <div v-if="error || (active && state.status)" :class="{ 'write-popover': !figure }">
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
      <p v-else-if="state.status === 'fileFailed'" class="action-error" role="alert">
        {{ t('fileTransferFailed') }}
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
      <p v-else-if="state.status === 'writing'" role="status">
        {{ state.total ? t('progress', { done: state.progress, total: state.total }) : t('writing') }}
      </p>
      <fieldset v-if="pickingProtocol" class="protocol-choice">
        <legend>{{ t('chooseProtocol') }}</legend>
        <p class="muted">
          {{ t('unknownProtocol') }}
        </p>
        <label><input v-model="protocol" type="radio" value="v1" :name="`protocol-${key}`"> {{ t('protocolV1') }}</label>
        <label><input v-model="protocol" type="radio" value="v2" :name="`protocol-${key}`"> {{ t('protocolV2') }}</label>
      </fieldset>
    </div>
    <div class="detail-buttons">
      <button
        class="button" :class="{ primary: figure }" type="button"
        :disabled="reading || state.busy || (pickingProtocol && !protocol)" @click="transmit"
      >
        <span v-if="label === 'importFile'" class="i-lucide-upload" aria-hidden="true" /> {{ t(label) }}
      </button>
    </div>
  </div>
</template>
