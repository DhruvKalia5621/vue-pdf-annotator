<!-- Puts the plain JavaScript demo (mount-pages.html and mount-pages.js) on this website. -->
<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import html from './mount-pages.html?raw'
import { start } from './mount-pages.js'

const props = defineProps({ tools: { type: Array, default: undefined } })
const root = ref(null)
let annotator

onMounted(() => (annotator = start(root.value, props.tools)))
onBeforeUnmount(() => annotator?.destroy())
</script>

<template>
  <div ref="root" class="mount-demo" v-html="html" />
</template>

<style>
.mount-demo .bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
}
.mount-demo .bar button,
.mount-demo .list button,
.mount-demo .menu button {
  padding: 4px 12px;
  border: 1px solid #8a94a6;
  border-radius: 6px;
}
.mount-demo button:disabled {
  opacity: 0.4;
}
.mount-demo button[aria-pressed='true'] {
  color: #fff;
  background: #2f5bea;
}
.mount-demo .columns {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
}
.mount-demo .pages {
  flex: 3 1 420px;
  min-width: 0;
  height: 600px;
}
.mount-demo .list {
  flex: 1 1 200px;
  max-height: 600px;
  padding: 0;
  overflow: auto;
  list-style: none;
}
.mount-demo .list li {
  margin-bottom: 8px;
  overflow-wrap: anywhere;
}
.mount-demo .menu {
  padding: 10px 12px;
  color: #111;
  background: #fff;
  border: 1px solid #8a94a6;
  border-radius: 8px;
}
</style>
