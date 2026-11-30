import { icons as lucide } from '@iconify-json/lucide'
import { defineConfig, presetIcons, presetWind4 } from 'unocss'

export default defineConfig({
  presets: [presetWind4(), presetIcons({ scale: 1.1, collections: { lucide: () => lucide } })],
})
