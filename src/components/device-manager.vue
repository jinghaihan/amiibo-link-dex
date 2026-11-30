<script setup lang="ts">
import type { SavedKeychain } from '../bluetooth/keychain'
import type { DeviceMode } from '../bluetooth/protocol'
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useKeychain } from '../composables/keychain-connection'
import FieldSelect from './field-select.vue'

const { t } = useI18n()
const {
  device,
  state,
  savedKeychains,
  deviceProtocol,
  currentMode,
  changingMode,
  managerError,
  selectDevice,
  disconnect,
  removeDevice,
  refreshMode,
  changeMode,
  canResetDevice,
  resettingDevice,
  factoryReset,
} = useKeychain()
const resetDialog = useTemplateRef<HTMLDialogElement>('resetDialog')
const closeManagerButton = useTemplateRef<HTMLButtonElement>('closeManagerButton')
const resetDoneButton = useTemplateRef<HTMLButtonElement>('resetDoneButton')
const resetTarget = shallowRef<SavedKeychain>()
const resetResult = shallowRef<'resetConfirmed' | 'resetUnconfirmed'>()
const pendingMode = shallowRef<DeviceMode>()
watch(device, () => {
  pendingMode.value = undefined
})
const modeLabels = {
  readWrite: 'modeReadWrite',
  sequential: 'modeSequential',
  infiniteManual: 'modeInfiniteManual',
  infiniteAuto: 'modeInfiniteAuto',
} as const

const modes = computed<DeviceMode[]>(() => deviceProtocol.value === 'v2'
  ? ['readWrite', 'sequential', 'infiniteManual', 'infiniteAuto']
  : ['readWrite', 'sequential', 'infiniteManual'])
function onOpen(event: ToggleEvent) {
  if (event.newState === 'open')
    void refreshMode()
}

function selectMode(mode: DeviceMode | '') {
  if (!mode || mode === currentMode.value || !modes.value.includes(mode))
    return
  if (currentMode.value)
    void changeMode(mode)
  else
    pendingMode.value = mode
}

async function applyMode() {
  const mode = pendingMode.value
  if (!mode || currentMode.value || state.busy || !deviceProtocol.value)
    return
  await changeMode(mode)
  pendingMode.value = undefined
}

function showResetDialog(saved: SavedKeychain) {
  if (state.busy || !canResetDevice.value || device.value?.id !== saved.id)
    return
  resetTarget.value = saved
  resetResult.value = undefined
  resetDialog.value?.showModal()
}

async function confirmReset() {
  if (!resetTarget.value || state.busy || resetResult.value)
    return
  resetResult.value = await factoryReset(resetTarget.value.id) ? 'resetConfirmed' : 'resetUnconfirmed'
  await nextTick()
  resetDoneButton.value?.focus()
}

function cancelReset(event: Event) {
  if (resettingDevice.value)
    event.preventDefault()
}
</script>

<template>
  <button class="button device-manager-trigger" type="button" popovertarget="device-manager" :aria-label="t('manageDevices')" :title="t('manageDevices')">
    <span class="i-lucide-bluetooth" aria-hidden="true" />
    <span class="footer-tool-label">{{ t('manageDevices') }}</span>
  </button>
  <section id="device-manager" class="device-manager" popover aria-labelledby="device-manager-title" @toggle="onOpen" @keydown.esc.stop>
    <header class="device-manager-header">
      <h2 id="device-manager-title">
        {{ t('manageDevices') }}
      </h2>
      <button ref="closeManagerButton" class="icon-button" type="button" popovertarget="device-manager" popovertargetaction="hide" :aria-label="t('closeManager')">
        <span class="i-lucide-x" aria-hidden="true" />
      </button>
    </header>

    <div class="device-manager-body" :aria-busy="state.busy">
      <p v-if="!savedKeychains.length" class="devices-empty muted">
        {{ t('noDevices') }}
      </p>
      <ul v-else class="device-list">
        <li v-for="saved in savedKeychains" :key="saved.id" class="device-row" :class="{ 'device-row-connected': device?.id === saved.id }">
          <div class="device-row-main">
            <div class="device-identity">
              <strong :title="saved.name">{{ saved.name || 'AmiiboLink' }}</strong>
              <span class="device-meta">
                <span class="device-dot" aria-hidden="true" />
                {{ t(device?.id === saved.id ? 'deviceConnected' : 'deviceDisconnected') }}
                <span :title="saved.id" class="device-id">{{ saved.id.slice(-6) }}</span>
              </span>
            </div>
            <button
              v-if="device?.id === saved.id" class="icon-button" type="button" :disabled="state.busy"
              :aria-label="t('disconnectDevice')" :title="t('disconnectDevice')" @click="disconnect"
            >
              <span class="i-lucide-unplug" aria-hidden="true" />
            </button>
            <button
              v-else class="icon-button" type="button" :disabled="state.busy"
              :aria-label="t('connectDevice')" :title="t('connectDevice')" @click="selectDevice(saved)"
            >
              <span class="i-lucide-plug" aria-hidden="true" />
            </button>
            <button class="icon-button device-remove" type="button" :disabled="state.busy" :title="t('removeDevice')" :aria-label="t('removeDevice')" @click="removeDevice(saved.id)">
              <span class="i-lucide-trash-2" aria-hidden="true" />
            </button>
          </div>
          <div v-if="device?.id === saved.id" class="device-settings">
            <label for="device-work-mode">{{ t('deviceMode') }}</label>
            <div class="device-mode-controls">
              <FieldSelect
                id="device-work-mode" :model-value="currentMode ?? pendingMode ?? ''"
                :disabled="state.busy || !deviceProtocol" :loading="changingMode && Boolean(currentMode)" @update:model-value="selectMode"
              >
                <option value="" disabled>
                  {{ t('deviceModeUnknown') }}
                </option>
                <option v-for="mode in modes" :key="mode" :value="mode">
                  {{ t(modeLabels[mode]) }}
                </option>
              </FieldSelect>
              <button
                v-if="deviceProtocol && !currentMode" class="button device-mode-apply" type="button"
                :disabled="state.busy || !pendingMode" :aria-busy="changingMode || undefined"
                :aria-label="t('applyMode')" :title="t('applyMode')" @click="applyMode"
              >
                <span
                  :class="changingMode ? 'i-lucide-loader-circle field-select-spinner' : 'i-lucide-check'"
                  aria-hidden="true"
                />
              </button>
            </div>
            <span v-if="changingMode" class="sr-only" role="status">{{ t('changingMode') }}</span>
            <p v-if="managerError === 'modeFailed' || managerError === 'modeUnavailable'" class="action-error device-manager-error" role="alert">
              {{ t(managerError) }}
            </p>
            <button v-if="canResetDevice" class="button device-reset-trigger" type="button" :disabled="state.busy" @click="showResetDialog(saved)">
              {{ t('factoryReset') }}
            </button>
          </div>
        </li>
      </ul>

      <p v-if="managerError && managerError !== 'modeFailed' && managerError !== 'modeUnavailable'" class="action-error device-manager-error" role="alert">
        {{ t(managerError) }}
      </p>
    </div>

    <footer class="device-manager-footer">
      <button class="button primary" type="button" :disabled="state.busy" @click="selectDevice()">
        <span class="i-lucide-plus" aria-hidden="true" /> {{ t('addDevice') }}
      </button>
    </footer>

    <dialog
      ref="resetDialog" class="device-reset-dialog" aria-labelledby="device-reset-title" aria-describedby="device-reset-message"
      @cancel="cancelReset" @close="resetResult && closeManagerButton?.focus()"
    >
      <div class="device-reset-body">
        <h2 id="device-reset-title">
          {{ t('factoryReset') }}
        </h2>
        <p v-if="resetTarget" class="device-reset-target">
          {{ resetTarget.name }} <span aria-hidden="true">·</span> <span>{{ resetTarget.id.slice(-6) }}</span>
        </p>
        <p id="device-reset-message" role="status">
          {{ t(resetResult ?? 'resetWarning') }}
        </p>
      </div>
      <footer class="device-reset-footer">
        <button v-if="resetResult" ref="resetDoneButton" class="button primary" type="button" @click="resetDialog?.close()">
          {{ t('resetClose') }}
        </button>
        <template v-else>
          <button class="button" type="button" autofocus :disabled="resettingDevice" @click="resetDialog?.close()">
            {{ t('resetCancel') }}
          </button>
          <button class="button danger" type="button" :disabled="resettingDevice" @click="confirmReset">
            <span v-if="resettingDevice" class="i-lucide-loader-circle device-reset-spinner" aria-hidden="true" />
            {{ t(resettingDevice ? 'resettingDevice' : 'factoryReset') }}
          </button>
          <span v-if="resettingDevice" class="sr-only" role="status">{{ t('resettingDevice') }}</span>
        </template>
      </footer>
    </dialog>
  </section>
</template>
