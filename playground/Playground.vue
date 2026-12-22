<!--
  playground/Playground.vue
  The playground app: the bar at the top, and under it one of the three Vue demos.
  The demos are routes in the address after the #, so switching is instant and
  the browser's Back and Forward buttons work:
    /#/        the full viewer   (FullViewer.vue)
    /#/blocks  building blocks   (Blocks.vue)
    /#/slots   scoped slots      (Slots.vue)
  mountPages() has its own page (mount.html): it shows the pages WITHOUT a Vue
  app, so it cannot live inside this one.

  No router package: a hash and a `hashchange` listener are all three routes need.
  (A # address also needs no server set-up, and the server keeps answering a real
  404 for a missing file, which the "Missing file (404)" button relies on.)
-->
<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import PlaygroundNav from './PlaygroundNav.vue'
import FullViewer from './FullViewer.vue'
import Blocks from './Blocks.vue'
import Slots from './Slots.vue'
import { pages } from './pages.js'

const views = { '#/': FullViewer, '#/blocks': Blocks, '#/slots': Slots }

/** '#/blocks' for '/#/blocks'; an empty or unknown hash is the full viewer. */
const readHash = () => (views[location.hash] ? location.hash : '#/')
const route = ref(readHash())
const onHashChange = () => (route.value = readHash())
addEventListener('hashchange', onHashChange)
onBeforeUnmount(() => removeEventListener('hashchange', onHashChange))

const view = computed(() => views[route.value])
const page = computed(() => pages.find((p) => p.href === `/${route.value}`))

// Each demo starts fresh (its own PDF instance), at the top, with its own tab title.
watch(
  route,
  () => {
    scrollTo(0, 0)
    document.title = `${page.value.label} · vue-pdf-annotator playground`
  },
  { immediate: true },
)
</script>

<template>
  <PlaygroundNav :current="page.href" />
  <!-- ref "viewer": the browser tests reach the current demo through it
       (the full viewer exposes `instance`, the building blocks `annotator`). -->
  <component :is="view" :key="route" ref="viewer" />
</template>

<style>
body {
  margin: 0;
  color: #111827;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
  background: #f6f7f9;
}
</style>
