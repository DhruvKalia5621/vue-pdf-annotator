<script setup>
import { ref } from 'vue'
import { createPdfAnnotator } from 'vue-pdf-annotator/core'

// Which tool buttons to show
const props = defineProps({
  tools: { type: Array, default: () => ['select', 'rectangle', 'ellipse', 'arrow', 'freehand', 'text', 'comment'] },
})

/** The names people see for the tools. */
const NAMES = { select: 'Select', rectangle: 'Rectangle', ellipse: 'Ellipse', arrow: 'Arrow', freehand: 'Pen', text: 'Text box', comment: 'Comment' }

const user = { id: '7', name: 'Ana' }
const annotator = createPdfAnnotator({ src: '/quick-tour.pdf', user, tools: props.tools })
const state = annotator.state

// ----- The page, as an image -----
const page = ref(null) // { url, width, height }
annotator.on('document-loaded', async () => {
  page.value = await annotator.createThumbnailUrl({ pageNumber: 1, maxWidth: 560 })
})

// ----- Drawing -----
const words = ref('New text') // for text, comment, replace and insert
const path = ref([]) // the points of the drag, as fractions of the page

/** Where the pointer is, as a fraction of the page (0 to 1). */
function position(event) {
  const box = event.currentTarget.getBoundingClientRect()
  const clamp = (value) => Math.min(Math.max(value, 0), 1)
  return { x: clamp((event.clientX - box.left) / box.width), y: clamp((event.clientY - box.top) / box.height) }
}

/** The box between two points. */
const boxOf = (a, b) => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
})

/** What each tool makes from a drag. */
function shapeFrom(type, points) {
  const start = points[0]
  const end = points[points.length - 1]
  const text = words.value
  if (type === 'comment') return { geometry: start, content: { text } }
  if (type === 'insert') return { geometry: { x: start.x, y: start.y - 0.0075, height: 0.015 }, content: { text } }
  if (type === 'arrow') return { geometry: { points: [start, end] } }
  if (type === 'freehand') return { geometry: { points } }
  const box = boxOf(start, end)
  if (box.width < 0.005 || box.height < 0.005) return null // only a click
  if (type === 'text') return { geometry: box, content: { text, autoSize: false } }
  if (type === 'replace') return { geometry: { rects: [box] }, content: { text } }
  if (['highlight', 'underline', 'strikeout'].includes(type)) return { geometry: { rects: [box] } }
  return { geometry: box } // rectangle, ellipse
}

function down(event) {
  annotator.selectAnnotation(null)
  if (state.activeTool === 'select') return
  event.currentTarget.setPointerCapture(event.pointerId)
  path.value = [position(event)]
}
function move(event) {
  if (path.value.length) path.value = [...path.value, position(event)]
}
function up() {
  const type = state.activeTool
  const shape = path.value.length ? shapeFrom(type, path.value) : null
  path.value = []
  if (!shape) return
  annotator.addAnnotation({
    type,
    pageNumber: 1,
    ...shape,
    appearance: annotator.getToolStyle(type),
    author: user,
  })
}

// ----- Showing: from fractions to the pixels of the image -----
const X = (value) => value * page.value.width
const Y = (value) => value * page.value.height
const pixels = (box) => ({ x: X(box.x), y: Y(box.y), width: X(box.width), height: Y(box.height) })
const line = (points) => points.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')

/** The line of an underline (low) or a strikeout / replacement (in the middle). */
function bar(rect, type) {
  const from = type === 'underline' ? 0.86 : 0.48
  return pixels({ ...rect, y: rect.y + rect.height * from, height: rect.height * 0.08 })
}

/** The three corners of an arrow's head. */
function arrowHead([from, to], size) {
  const angle = Math.atan2(Y(to.y) - Y(from.y), X(to.x) - X(from.x))
  const corner = (turn) => `${X(to.x) - size * Math.cos(angle + turn)},${Y(to.y) - size * Math.sin(angle + turn)}`
  return `${X(to.x)},${Y(to.y)} ${corner(0.4)} ${corner(-0.4)}`
}
</script>

<template>
  <div class="app">
    <div class="toolbar">
      <div class="group" role="group" aria-label="Tools">
        <button
          v-for="tool in state.tools"
          :key="tool"
          :aria-pressed="state.activeTool === tool"
          @click="annotator.setTool(tool)"
        >
          {{ NAMES[tool] ?? tool }}
        </button>
      </div>
      <label class="words">Words for text and comments <input v-model="words" /></label>
      <div class="group">
        <button :disabled="!state.canUndo" @click="annotator.undo()">Undo</button>
        <button class="delete" :disabled="!state.selectedId" @click="annotator.deleteAnnotation(state.selectedId)">Delete</button>
      </div>
    </div>

    <div class="desk">
      <div v-if="page" class="page" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="path = []">
        <img :src="page.url" :width="page.width" :height="page.height" alt="" draggable="false" />
        <svg :viewBox="`0 0 ${page.width} ${page.height}`">
          <g
            v-for="a in state.annotations"
            :key="a.id"
            :class="{ selected: a.id === state.selectedId }"
            :opacity="a.appearance.opacity"
            :stroke="a.appearance.strokeColor"
            :stroke-width="a.appearance.strokeWidth"
            @click="state.activeTool === 'select' && annotator.selectAnnotation(a.id)"
          >
            <rect
              v-if="a.type === 'rectangle'"
              v-bind="pixels(a.geometry)"
              :fill="a.appearance.fillColor ?? 'none'"
              :fill-opacity="a.appearance.fillOpacity"
            />

            <ellipse
              v-else-if="a.type === 'ellipse'"
              :cx="X(a.geometry.x + a.geometry.width / 2)"
              :cy="Y(a.geometry.y + a.geometry.height / 2)"
              :rx="X(a.geometry.width / 2)"
              :ry="Y(a.geometry.height / 2)"
              :fill="a.appearance.fillColor ?? 'none'"
              :fill-opacity="a.appearance.fillOpacity"
            />

            <template v-else-if="a.type === 'arrow'">
              <polyline :points="line(a.geometry.points)" />
              <polygon :points="arrowHead(a.geometry.points, 12)" :fill="a.appearance.strokeColor" stroke="none" />
            </template>

            <polyline v-else-if="a.type === 'freehand'" :points="line(a.geometry.points)" fill="none" />

            <g v-else-if="a.type === 'highlight'" class="highlight" stroke="none">
              <rect
                v-for="(rect, i) in a.geometry.rects"
                :key="i"
                v-bind="pixels(rect)"
                :fill="a.appearance.fillColor"
                :fill-opacity="a.appearance.fillOpacity"
              />
            </g>

            <g v-else-if="['underline', 'strikeout', 'replace'].includes(a.type)" :fill="a.appearance.strokeColor" stroke="none">
              <template v-for="(rect, i) in a.geometry.rects" :key="i">
                <rect v-bind="pixels(rect)" fill="transparent" />
                <rect v-bind="bar(rect, a.type)" />
              </template>
              <text v-if="a.type === 'replace'" :x="X(a.geometry.x)" :y="Y(a.geometry.y) - 3" font-size="12">
                {{ a.content.text }}
              </text>
            </g>

            <text
              v-else-if="a.type === 'insert'"
              :x="X(a.geometry.x)"
              :y="Y(a.geometry.y + a.geometry.height) + 8"
              :fill="a.appearance.strokeColor"
              font-size="12"
              stroke="none"
            >
              ‸ {{ a.content.text }}
            </text>

            <!-- HTML inside the SVG, so that long text wraps -->
            <foreignObject v-else-if="a.type === 'text'" v-bind="pixels(a.geometry)">
              <div class="text" :style="{ color: a.appearance.textColor }">{{ a.content.text }}</div>
            </foreignObject>

            <g v-else-if="a.type === 'comment'" stroke="none">
              <circle :cx="X(a.geometry.x)" :cy="Y(a.geometry.y)" r="9" :fill="a.appearance.fillColor" />
              <title>{{ a.content.text }}</title>
            </g>
          </g>

          <!-- While dragging -->
          <polyline v-if="path.length" class="drag" :points="line(path)" fill="none" stroke-dasharray="4 3" />
        </svg>
      </div>
    </div>
  </div>
</template>

<style scoped>
.app {
  --line: #dcdde0;
  --text: #1e1f22;
  --muted: #5f656e;
  --surface: #fff;
  --hover: #f3f3f2;
  --desk: #e8e8e5;
  --accent: #12695f;
  --on-accent: #fff;
  --danger: #b42318;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 6px;
  font: 14px/1.4 system-ui, -apple-system, 'Segoe UI', sans-serif;
  color: var(--text);
  background: var(--surface);
}
/* The website's dark mode */
.dark .app {
  --line: #33363b;
  --text: #e8e9eb;
  --muted: #9ba1a9;
  --surface: #1d1e21;
  --hover: #26282c;
  --desk: #141517;
  --accent: #5cbfb1;
  --on-accent: #0f1a18;
  --danger: #f97066;
}

/* ----- The toolbar ----- */
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  align-items: center;
  padding: 6px 8px;
  border-bottom: 1px solid var(--line);
}
.group {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}
button {
  min-height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 4px;
  font: inherit;
  color: inherit;
  background: none;
  cursor: pointer;
}
button:hover:not(:disabled) {
  background: var(--hover);
}
button[aria-pressed='true'] {
  color: var(--on-accent);
  background: var(--accent);
}
button:disabled {
  color: var(--muted);
  opacity: 0.5;
  cursor: default;
}
button.delete:not(:disabled) {
  color: var(--danger);
  font-weight: 600;
}
button:focus-visible,
input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
.words {
  display: flex;
  flex: 1 1 260px;
  gap: 8px;
  align-items: center;
  color: var(--muted);
}
.words input {
  flex: 1;
  min-width: 0;
  min-height: 30px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 4px;
  font: inherit;
  color: var(--text);
  background: var(--surface);
}

/* ----- The page: a picture with SVG on top, on a grey desk ----- */
.desk {
  padding: 24px;
  background: var(--desk);
}
.page {
  position: relative;
  max-width: 560px;
  margin: 0 auto;
  box-shadow: 0 0 0 1px rgba(20, 22, 24, 0.06), 0 1px 3px rgba(20, 22, 24, 0.1);
  cursor: crosshair;
  touch-action: none;
  user-select: none;
}
.page img {
  display: block;
  width: 100%;
  height: auto; /* the width and height in the tag give its shape, not its size */
}
.page svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.highlight {
  mix-blend-mode: multiply; /* the words stay dark */
}
.selected {
  filter: drop-shadow(0 0 3px var(--accent));
}
.drag {
  stroke: var(--accent);
}
.text {
  font-size: 14px;
  line-height: 1.3;
}
@media (max-width: 640px) {
  .desk {
    padding: 12px;
  }
}
</style>
