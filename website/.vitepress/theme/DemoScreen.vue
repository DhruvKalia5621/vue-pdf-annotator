<!--
  One live demo on the whole screen: the pages in website/demo/. It shows the same
  component as the guide, and only gives it more room (see the styles below).
-->
<script setup>
import { withBase } from 'vitepress'

defineProps({
  name: { type: String, required: true },
  component: { type: String, required: true }, // registered in index.js
  guide: { type: String, required: true },
})
</script>

<template>
  <div class="demo-screen">
    <header>
      <a class="home" :href="withBase('/')" aria-label="vue-pdf-annotator, home page">
        <img :src="withBase('/logo.svg')" alt="" width="24" height="24" />
        <span>vue-pdf-annotator</span>
      </a>
      <h1>{{ name }}</h1>
      <a class="back" :href="withBase(guide)">Back to the guide</a>
    </header>
    <main class="live-demo"><component :is="component" /></main>
  </div>
</template>

<style scoped>
.demo-screen { display: flex; flex-direction: column; height: 100vh; height: 100dvh; background: var(--vp-c-bg); }
header { display: flex; gap: 16px; align-items: center; padding: 10px 20px; border-bottom: 1px solid var(--vp-c-divider); font-size: 15px; }
header a { white-space: nowrap; }
.home { display: flex; gap: 8px; align-items: center; font-weight: 650; color: var(--vp-c-text-1); }
h1 { flex: 1; overflow: hidden; color: var(--vp-c-text-2); text-overflow: ellipsis; white-space: nowrap; }
.back { color: var(--vp-c-brand-1); }
.back:hover { text-decoration: underline; }
main { display: flex; flex: 1; flex-direction: column; min-height: 0; margin: 0; padding: 12px 20px 20px; overflow: auto; }

main > :deep(*) { flex-shrink: 0; } /* nothing gets squeezed: a small screen scrolls */

/* The last element of each demo is the viewer. In the guides it has a fixed height; here it takes the room that is left. */
main > :deep(:last-child) { flex: 1 0 420px; height: auto !important; min-height: 0; }

/* The headless demo: its buttons, then the pages next to the list. */
main > :deep(.mount-demo) { display: flex; flex-direction: column; }
main :deep(.mount-demo .columns) { flex: 1; flex-wrap: nowrap; min-height: 0; }
main :deep(.mount-demo .pages), main :deep(.mount-demo .list) { height: auto; max-height: none; }

@media (max-width: 640px) {
  header { padding-inline: 12px; }
  .home span { display: none; }
  main { padding-inline: 12px; }
  main > :deep(:last-child) { flex-basis: 560px; }
  main :deep(.mount-demo .columns) { flex-direction: column; }
  main :deep(.mount-demo .pages) { flex: 3 1 0; min-height: 300px; }
}
</style>
