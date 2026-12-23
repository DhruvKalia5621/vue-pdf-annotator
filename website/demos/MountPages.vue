<!-- Puts the plain JavaScript demo (mount-pages.html, .js and .css) on this website. -->
<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData } from 'vitepress'
import html from './mount-pages.html?raw'
import { start } from './mount-pages.js'
import './mount-pages.css'

const props = defineProps({ tools: { type: Array, default: undefined } })
const { isDark } = useData()
const root = ref(null)
let demo

onMounted(() => (demo = start(root.value, { tools: props.tools, theme: isDark.value ? 'dark' : 'light' })))
onBeforeUnmount(() => demo?.annotator.destroy())
// The pages follow the website's light or dark mode.
watch(isDark, (dark) => demo?.pages.update({ theme: dark ? 'dark' : 'light' }))
</script>

<template>
  <div ref="root" class="mount-demo" v-html="html" />
</template>
