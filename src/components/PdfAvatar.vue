<!--
  src/components/PdfAvatar.vue
  A round avatar with a person's initials, in a colour that is always the
  same for that person (from their id, or their name). No pictures: the
  author is only { id, name }.

    <PdfAvatar :author="reply.author" :size="22" />

  Decorative: the name is always written next to it, so screen readers skip it.
-->
<script setup>
import { computed } from 'vue'

const props = defineProps({
  author: { type: Object, default: null },
  size: { type: Number, default: 28 },
})

// Dark enough for white letters, and they read on light and dark panels alike.
const COLORS = ['#1d4ed8', '#7e22ce', '#be123c', '#c2410c', '#0f766e', '#4338ca', '#a21caf', '#0e7490', '#b45309', '#15803d']

/** "Ana Lima" -> "AL", "Ana" -> "A", nobody -> "". */
const initials = computed(() => {
  const words = (props.author?.name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return ''
  const letters = words.length === 1 ? [words[0]] : [words[0], words.at(-1)]
  return letters.map((word) => [...word][0].toUpperCase()).join('')
})

const color = computed(() => {
  const key = props.author?.id || props.author?.name || ''
  if (!key) return null // nobody known: the plain grey of the theme
  let hash = 0
  for (const char of key) hash = (hash * 31 + char.codePointAt(0)) >>> 0
  return COLORS[hash % COLORS.length]
})

const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: `${Math.round(props.size * 0.4)}px`,
  ...(color.value ? { background: color.value, color: '#ffffff' } : {}),
}))
</script>

<template>
  <span class="pdfpv-avatar" :style="style" aria-hidden="true">
    <template v-if="initials">{{ initials }}</template>
    <svg v-else viewBox="0 0 24 24" width="60%" height="60%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  </span>
</template>
