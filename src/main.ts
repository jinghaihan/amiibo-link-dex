import { createApp } from 'vue'
import App from './app.vue'
import { i18n } from './modules/i18n'
import '@fontsource-variable/geist'
import 'virtual:uno.css'
import './assets/main.css'

createApp(App).use(i18n).mount('#app')
