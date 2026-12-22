// playground/main.js
// Entry point of the playground: the app with the three Vue demos (Playground.vue).
// mountPages() has its own page, mount.html.
import { createApp } from 'vue'
import Playground from './Playground.vue'

createApp(Playground).mount('#app')
