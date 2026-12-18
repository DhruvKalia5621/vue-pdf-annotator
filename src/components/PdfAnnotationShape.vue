<!--
  src/components/PdfAnnotationShape.vue
  Draws ONE annotation as SVG. It is used for saved annotations and for the
  "draft" shape you see while dragging. (Text annotations are HTML, see
  PdfTextBox.vue: SVG text cannot wrap and would be stretched.)

  The parent <svg> has viewBox="0 0 1 1" stretched over the page, so the
  numbers here are the NORMALIZED coordinates (0 to 1) straight from
  `annotation.geometry`: the shape follows the page at every zoom level.
  The look comes from `annotation.appearance`.

  Two tricks keep lines right in that stretched box:
   - vector-effect="non-scaling-stroke": outlines are exactly `strokeWidth`
     SCREEN pixels thick, whatever the zoom or page proportions.
   - Arrowheads are computed in screen pixels (needs `pageSize`) and then
     converted back, so they are never squashed.
-->
<script setup>
import { computed } from 'vue'
import { smoothPath } from '../annotations/geometry.js'
import { stripOf } from '../annotations/textDirection.js'

const props = defineProps({
  // { type, geometry, appearance }
  annotation: { type: Object, required: true },
  // true while the user is still dragging.
  draft: { type: Boolean, default: false },
  // The page size on screen in CSS pixels; needed for arrowheads.
  pageSize: { type: Object, default: () => ({ width: 0, height: 0 }) },
})

/** Invisible stroke around lines that makes thin lines easy to click (screen pixels). */
const HIT_WIDTH = 14

const geometry = computed(() => props.annotation.geometry)
const appearance = computed(() => props.annotation.appearance)

// Outline + fill (rectangle, ellipse).
const paint = computed(() => {
  const { strokeColor, strokeWidth, fillColor, fillOpacity, opacity } = appearance.value
  return {
    stroke: strokeColor ?? 'none',
    'stroke-width': strokeWidth,
    fill: fillColor ?? 'none', // null means "no fill"
    'fill-opacity': fillOpacity,
    opacity,
    'vector-effect': 'non-scaling-stroke',
  }
})

// Lines (arrow, freehand).
const linePaint = computed(() => ({
  stroke: appearance.value.strokeColor,
  'stroke-width': appearance.value.strokeWidth,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  fill: 'none',
  'vector-effect': 'non-scaling-stroke',
}))

const hitPaint = {
  stroke: 'transparent',
  'stroke-width': HIT_WIDTH,
  'stroke-linecap': 'round',
  fill: 'none',
  'vector-effect': 'non-scaling-stroke',
}

// ----- Arrow -----

/**
 * The visible line (shortened under each head, so a thick line never pokes
 * out of the tip) and the heads as SVG polygons, all in normalized units.
 */
const arrow = computed(() => {
  if (props.annotation.type !== 'arrow') return null
  const [start, end] = geometry.value.points
  const { width: W, height: H } = props.pageSize
  const { strokeWidth, startStyle, endStyle } = appearance.value
  if (!W || !H) return { line: { start, end }, heads: [] } // not laid out yet: no heads

  const headLength = Math.max(9, strokeWidth * 4)
  const toPx = (p) => ({ x: p.x * W, y: p.y * H })
  const toUnit = (p) => ({ x: p.x / W, y: p.y / H })
  const a = toPx(start)
  const b = toPx(end)
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const ux = (b.x - a.x) / length
  const uy = (b.y - a.y) / length

  /** Triangle with its tip at `tip`, pointing along (dx, dy). */
  const head = (tip, dx, dy) => {
    const spread = 0.45 // half-width of the head relative to its length
    const baseX = tip.x - dx * headLength
    const baseY = tip.y - dy * headLength
    const corners = [
      tip,
      { x: baseX - dy * headLength * spread, y: baseY + dx * headLength * spread },
      { x: baseX + dy * headLength * spread, y: baseY - dx * headLength * spread },
    ]
    return corners.map(toUnit).map((p) => `${p.x},${p.y}`).join(' ')
  }

  // Leave room for the heads, but never more than the line itself.
  const inset = Math.min(headLength * 0.8, length / 2)
  const lineStart = startStyle === 'arrow' ? { x: a.x + ux * inset, y: a.y + uy * inset } : a
  const lineEnd = endStyle === 'arrow' ? { x: b.x - ux * inset, y: b.y - uy * inset } : b

  const heads = []
  if (endStyle === 'arrow') heads.push(head(b, ux, uy))
  if (startStyle === 'arrow') heads.push(head(a, -ux, -uy))
  return { line: { start: toUnit(lineStart), end: toUnit(lineEnd) }, heads }
})

// ----- Underline / strikeout: a bar under / through each line of text -----
/** The bar's thickness and place follow the text size (a fraction of the line height), so they zoom with it. */
function markBar(rect) {
  const thickness = 0.08
  const from = props.annotation.type === 'underline' ? 0.86 : 0.52 - thickness / 2
  return stripOf(rect, geometry.value.rotation ?? 0, from, thickness)
}

// ----- Freehand -----
const freehandPath = computed(() => (props.annotation.type === 'freehand' ? smoothPath(geometry.value.points) : ''))
</script>

<template>
  <rect
    v-if="annotation.type === 'rectangle'"
    class="pdfpv-shape pdfpv-shape--box"
    :class="{ 'is-draft': draft }"
    :x="geometry.x"
    :y="geometry.y"
    :width="geometry.width"
    :height="geometry.height"
    v-bind="paint"
  />

  <!-- An ellipse is described by its CENTER (cx, cy) and two radii (rx, ry). -->
  <ellipse
    v-else-if="annotation.type === 'ellipse'"
    class="pdfpv-shape pdfpv-shape--box"
    :class="{ 'is-draft': draft }"
    :cx="geometry.x + geometry.width / 2"
    :cy="geometry.y + geometry.height / 2"
    :rx="geometry.width / 2"
    :ry="geometry.height / 2"
    v-bind="paint"
  />

  <g v-else-if="annotation.type === 'arrow'" class="pdfpv-shape pdfpv-shape--line" :class="{ 'is-draft': draft }" :opacity="appearance.opacity">
    <line class="pdfpv-hit" :x1="geometry.points[0].x" :y1="geometry.points[0].y" :x2="geometry.points[1].x" :y2="geometry.points[1].y" v-bind="hitPaint" />
    <line :x1="arrow.line.start.x" :y1="arrow.line.start.y" :x2="arrow.line.end.x" :y2="arrow.line.end.y" v-bind="linePaint" />
    <polygon v-for="(points, i) in arrow.heads" :key="i" :points="points" :fill="appearance.strokeColor" />
  </g>

  <g v-else-if="annotation.type === 'freehand'" class="pdfpv-shape pdfpv-shape--line" :class="{ 'is-draft': draft }" :opacity="appearance.opacity">
    <path class="pdfpv-hit" :d="freehandPath" v-bind="hitPaint" />
    <path :d="freehandPath" v-bind="linePaint" />
  </g>

  <!-- Underline / strikeout / the old words of a replacement: a bar per line; the whole line is clickable (an invisible box). -->
  <g
    v-else-if="['underline', 'strikeout', 'replace'].includes(annotation.type)"
    class="pdfpv-shape pdfpv-shape--mark"
    :class="{ 'is-draft': draft }"
    :opacity="appearance.opacity"
  >
    <template v-for="(rect, i) in geometry.rects" :key="i">
      <rect class="pdfpv-hit" :x="rect.x" :y="rect.y" :width="rect.width" :height="rect.height" fill="transparent" />
      <rect v-bind="markBar(rect)" :fill="appearance.strokeColor" />
    </template>
  </g>

  <!-- One rectangle per line of highlighted text. The parent SVG blends with "multiply". -->
  <g
    v-else-if="annotation.type === 'highlight'"
    class="pdfpv-shape pdfpv-shape--highlight"
    :class="{ 'is-draft': draft }"
    :opacity="appearance.opacity"
  >
    <rect
      v-for="(rect, i) in geometry.rects"
      :key="i"
      :x="rect.x"
      :y="rect.y"
      :width="rect.width"
      :height="rect.height"
      :fill="appearance.fillColor"
      :fill-opacity="appearance.fillOpacity"
    />
  </g>
</template>
