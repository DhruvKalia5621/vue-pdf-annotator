<!--
  playground/PlaygroundNav.vue
  The bar at the top of the playground: one tab per demo, the current one
  highlighted. Full viewer, Building blocks and Slots are routes of the app (a
  click only changes the # in the address); mountPages() is its own page.
  mount.html has the same bar written in HTML.
-->
<script setup>
import './nav.css'
import { computed } from 'vue'
import { pages } from './pages.js'

const props = defineProps({
  /** The href of the current demo, from pages.js. */
  current: { type: String, required: true },
})
const hint = computed(() => pages.find((p) => p.href === props.current)?.hint)
</script>

<template>
  <nav class="pg-nav" aria-label="Playground demos">
    <span class="pg-nav__brand">
      <span class="pg-nav__logo" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 16 16"><path d="M4 8h8M4 5h8M4 11h5" stroke="#fff" stroke-width="1.6" stroke-linecap="round" /></svg>
      </span>
      vue-pdf-annotator
      <span class="pg-nav__tag">playground</span>
    </span>
    <div class="pg-nav__tabs">
      <a v-for="p in pages" :key="p.href" class="pg-nav__tab" :href="p.href" :title="p.hint"
        :aria-current="p.href === current ? 'page' : undefined">{{ p.label }}</a>
    </div>
    <span class="pg-nav__hint">{{ hint }}</span>
  </nav>
</template>
