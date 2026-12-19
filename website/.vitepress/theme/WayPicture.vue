<!-- A small picture of one way to use the library: what comes from us, and what you build. -->
<script setup>
defineProps({ way: { type: String, required: true } })

// [x, y, width, height, kind]   kind: lib = from the library, own = yours, page = the PDF
const WAYS = {
  full: [[8, 8, 184, 12, 'lib'], [8, 24, 184, 12, 'lib'], [8, 40, 34, 72, 'lib'], [150, 40, 42, 72, 'lib'], [62, 44, 68, 68, 'page']],
  slots: [[8, 8, 140, 12, 'lib'], [152, 8, 40, 12, 'own'], [8, 24, 184, 12, 'own'], [8, 40, 34, 72, 'lib'], [150, 40, 42, 72, 'lib'], [155, 46, 32, 12, 'own'], [155, 62, 32, 12, 'own'], [62, 44, 68, 68, 'page']],
  blocks: [[8, 8, 184, 16, 'own'], [8, 30, 50, 82, 'lib'], [80, 34, 62, 58, 'page'], [64, 98, 94, 14, 'lib'], [164, 30, 28, 82, 'lib']],
  headless: [[8, 8, 44, 104, 'own'], [60, 8, 132, 14, 'own'], [60, 28, 84, 84, 'own'], [152, 28, 40, 84, 'own']],
}
</script>

<template>
  <svg class="way-picture" viewBox="0 0 200 120" aria-hidden="true">
    <rect v-for="([x, y, width, height, kind], i) in WAYS[way]" :key="i" :class="kind" v-bind="{ x, y, width, height }" rx="3" />
    <template v-if="way !== 'headless'">
      <g class="ink" :transform="way === 'blocks' ? 'translate(18 -10)' : undefined">
        <path class="mark" d="M72 62h40" />
        <path d="M72 56h34M72 62h40M72 68h28" />
      </g>
    </template>
    <g v-else>
      <circle class="lib" cx="102" cy="70" r="21" />
      <path class="braces" d="M97 61c-4 0-1 9-6 9 5 0 2 9 6 9M107 61c4 0 1 9 6 9-5 0-2 9-6 9" />
    </g>
  </svg>
</template>

<style scoped>
.way-picture { display: block; width: 100%; }
.lib { fill: var(--vp-c-brand-3); }
.own { fill: var(--site-own-fill); stroke: var(--site-own); stroke-width: 1.5; stroke-dasharray: 4 3; }
.page { fill: #fff; stroke: var(--vp-c-divider); }
.ink path { fill: none; stroke: #8b94a8; stroke-width: 2; }
.ink .mark { stroke: #ffd43b; stroke-width: 6; }
.braces { fill: none; stroke: #fff; stroke-width: 2.5; stroke-linecap: round; }
</style>
