<!-- Puts the plain JavaScript demo (render-page.html, .js and .css) on this website. -->
<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData } from 'vitepress'
import html from './render-page.html?raw'
import { start } from './render-page.js'
import './render-page.css'

const { isDark } = useData()
const root = ref(null)
let demo

onMounted(() => (demo = start(root.value, { theme: isDark.value ? 'dark' : 'light' })))
onBeforeUnmount(() => demo?.annotator.destroy())
// The pages follow the website's light or dark mode.
watch(isDark, (dark) => demo?.setTheme(dark ? 'dark' : 'light'))
</script>

<template>
  <div ref="root" class="render-demo" v-html="html" />
</template>
