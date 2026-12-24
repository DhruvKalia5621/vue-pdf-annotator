<!--
  playground/Slots.vue  (the playground's /#/slots route)
  SCOPED SLOTS demo: the FULL viewer, with single parts replaced.
  Each switch on the left turns one slot on or off, so you can see exactly
  which part it replaces while everything else stays built-in.
-->
<script setup>
import { computed, reactive, ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
import { PDFS, START_PDF } from './pdfs.js'

// Which slots are switched on.
const on = reactive({
  headerActions: true,
  toolbar: false,
  sidebar: false,
  annotationPanel: false,
  annotationItem: true,
  emptyAnnotations: true,
  messages: true, // #loading, #error, #empty
  selectionMenu: false,
  selectionPopover: false,
})

const switches = [
  { key: 'headerActions', slot: '#header-actions', what: 'adds buttons to the header' },
  { key: 'toolbar', slot: '#toolbar', what: 'the whole toolbar' },
  { key: 'sidebar', slot: '#sidebar', what: 'the whole left panel' },
  { key: 'annotationPanel', slot: '#annotation-panel', what: 'the whole right panel (header included)' },
  { key: 'annotationItem', slot: '#annotation-item', what: 'one row of the list' },
  { key: 'emptyAnnotations', slot: '#empty-annotations', what: 'the "no annotations" message' },
  { key: 'messages', slot: '#loading #error #empty', what: 'the page-area messages' },
  { key: 'selectionMenu', slot: '#selection-menu', what: 'the buttons of the menu next to a selected annotation' },
  { key: 'selectionPopover', slot: '#selection-popover', what: 'the whole menu: your own card, we only place it' },
]

const opacities = [1, 0.6, 0.3]

// Files, to see #loading, #error and #empty.
const files = [
  { label: 'Quick tour', url: PDFS.quickTour },
  { label: 'Test PDF', url: PDFS.test },
  { label: 'Missing file', url: '/does-not-exist.pdf' },
  { label: 'No file', url: '' },
]
const src = ref(START_PDF)

const annotations = ref([])
const user = { id: '7', name: 'Ana' }
const shared = ref('')

const myTools = [
  { id: 'select', label: '👆 Select' },
  { id: 'rectangle', label: '▭ Box' },
  { id: 'arrow', label: '↗ Arrow' },
  { id: 'text', label: 'T Text' },
  { id: 'highlight', label: '🖍 Highlight' },
]

// A note under the switches when one slot hides another.
const hiddenNote = computed(() =>
  [
    on.annotationPanel && (on.annotationItem || on.emptyAnnotations) &&
      '#annotation-panel replaces the whole right panel, so #annotation-item and #empty-annotations are not used while it is on.',
    on.selectionPopover && on.selectionMenu &&
      '#selection-popover replaces the whole menu, so #selection-menu is not used while it is on.',
  ].filter(Boolean).join(' '),
)
</script>

<template>
  <main class="slots">
    <aside class="slots__controls">
      <h2>Slots demo</h2>
      <p class="slots__muted">The full viewer. Switch a slot on to replace that part; the rest stays built-in.</p>

      <label v-for="s in switches" :key="s.key" class="slots__switch">
        <input v-model="on[s.key]" type="checkbox" />
        <span>
          <code>{{ s.slot }}</code>
          <small>{{ s.what }}</small>
        </span>
      </label>
      <p v-if="hiddenNote" class="slots__note">{{ hiddenNote }}</p>

      <h3>File</h3>
      <div class="slots__files">
        <button v-for="f in files" :key="f.label" :class="{ on: src === f.url }" @click="src = f.url">{{ f.label }}</button>
      </div>
    </aside>

    <div class="slots__viewer">
      <!-- Both tabs: #annotation-item and #empty-annotations are slots of the Annotations tab -->
      <PdfAnnotatorViewer v-model:annotations="annotations" :src="src" :user="user" :panel-tabs="['annotations', 'comments']" title="Slots demo">
        <!-- #header-actions: extra buttons in the header -->
        <template v-if="on.headerActions" #header-actions>
          <button class="my-btn" @click="shared = 'Link copied!'">🔗 Share</button>
          <span class="my-muted">{{ shared }}</span>
        </template>

        <!-- #toolbar: a completely different toolbar -->
        <template v-if="on.toolbar" #toolbar="{ annotator, state }">
          <div class="my-toolbar">
            <button class="my-btn" :disabled="!state.canGoPrev" @click="annotator.prevPage()">◀</button>
            <b>{{ state.totalPages ? `${state.currentPage} / ${state.totalPages}` : '– / –' }}</b>
            <button class="my-btn" :disabled="!state.canGoNext" @click="annotator.nextPage()">▶</button>
            <span class="my-sep" />
            <button
              v-for="t in myTools"
              :key="t.id"
              class="my-btn"
              :class="{ 'my-btn--on': state.activeTool === t.id }"
              @click="annotator.setTool(t.id)"
            >
              {{ t.label }}
            </button>
            <span class="my-sep" />
            <button class="my-btn" @click="annotator.zoomOut()">−</button>
            <span>{{ Math.round(state.scale * 100) }}%</span>
            <button class="my-btn" @click="annotator.zoomIn()">+</button>
          </div>
        </template>

        <!-- #sidebar: our own left panel -->
        <template v-if="on.sidebar" #sidebar="{ annotator, state }">
          <div class="my-sidebar">
            <h4>Jump to</h4>
            <button
              v-for="n in state.totalPages"
              :key="n"
              class="my-page"
              :class="{ 'my-page--on': n === state.currentPage }"
              @click="annotator.goToPage(n)"
            >
              Page {{ n }}
              <small v-if="state.annotations.some((a) => a.pageNumber === n)">
                · {{ state.annotations.filter((a) => a.pageNumber === n).length }} ✎
              </small>
            </button>
          </div>
        </template>

        <!-- #annotation-panel: our own right panel, header included -->
        <template v-if="on.annotationPanel" #annotation-panel="{ annotator, state }">
          <div class="my-panel">
            <h4>Review comments ({{ state.annotations.length }})</h4>
            <p v-if="!state.annotations.length" class="my-muted">Nothing to review yet.</p>
            <div
              v-for="a in state.annotations"
              :key="a.id"
              class="my-card"
              :class="{ 'my-card--on': a.id === state.selectedId }"
              @click="annotator.selectAnnotation(a.id); annotator.goToPage(a.pageNumber)"
            >
              <div><b>{{ a.author?.name ?? 'Someone' }}</b> · page {{ a.pageNumber }} · {{ a.type }}</div>
              <div v-if="a.content?.text || a.content?.quote" class="my-muted">{{ a.content.text ?? a.content.quote }}</div>
              <button class="my-btn" @click.stop="annotator.deleteAnnotation(a.id)">✓ Resolve</button>
            </div>
          </div>
        </template>

        <!-- #annotation-item: only ONE row of the built-in list -->
        <template v-if="on.annotationItem" #annotation-item="{ annotation, label, snippet, selected, locked, select, remove }">
          <div class="my-row" :class="{ 'my-row--on': selected }" @click="select">
            <div>
              <b>{{ annotation.author?.name ?? 'Someone' }}</b> added a {{ label.toLowerCase() }}
              <span class="my-muted">· page {{ annotation.pageNumber }}</span>
            </div>
            <div v-if="snippet" class="my-quote">{{ snippet }}</div>
            <button class="my-btn" :disabled="locked" @click.stop="remove">{{ locked ? '🔒 Locked' : 'Remove' }}</button>
          </div>
        </template>

        <!-- #empty-annotations: the list's empty message -->
        <template v-if="on.emptyAnnotations" #empty-annotations="{ readOnly }">
          <p class="my-empty">
            {{ readOnly ? 'Read-only proof.' : 'No comments yet: pick a tool and be the first to review! ✍️' }}
          </p>
        </template>

        <!-- #selection-menu: your buttons inside our dark menu box -->
        <template v-if="on.selectionMenu" #selection-menu="{ annotation, locked, update, remove }">
          <span v-if="locked">🔒 Locked</span>
          <template v-else>
            <button
              v-for="o in opacities"
              :key="o"
              class="my-menu-btn"
              :class="{ on: annotation.appearance.opacity === o }"
              @click="update({ appearance: { opacity: o } })"
            >
              {{ Math.round(o * 100) }}%
            </button>
            <button class="my-menu-btn" @click="remove">🗑</button>
          </template>
        </template>

        <!-- #selection-popover: your own card; we only place it next to the annotation -->
        <template v-if="on.selectionPopover" #selection-popover="{ annotation, locked, placement, remove, close }">
          <div class="my-card" :class="`is-${placement}`">
            <strong>{{ annotation.type }}</strong>
            <small>by {{ annotation.author?.name ?? 'someone' }} · page {{ annotation.pageNumber }}</small>
            <div class="my-card__row">
              <button class="my-btn" :disabled="locked" @click="remove">Remove</button>
              <button class="my-btn" @click="close">Close</button>
            </div>
          </div>
        </template>

        <!-- #loading, #error, #empty: the page-area messages -->
        <template v-if="on.messages" #loading>⏳ Opening your proof…</template>
        <template v-if="on.messages" #error="{ message }">
          <div class="my-error">😕 We couldn't open this file.<br /><small>{{ message }}</small></div>
        </template>
        <template v-if="on.messages" #empty>📄 Choose a file to start proofing.</template>
      </PdfAnnotatorViewer>
    </div>
  </main>
</template>

<style>
.my-menu-btn {
  border: 0;
  border-radius: 6px;
  padding: 4px 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.my-menu-btn:hover,
.my-menu-btn.on {
  background: rgba(255, 255, 255, 0.18);
}
.my-card {
  position: relative;
  display: grid;
  gap: 4px;
  min-width: 180px;
  padding: 10px 12px;
  border: 1px solid #fde68a;
  border-radius: 10px;
  background: #fffbeb;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.15);
  font-size: 13px;
}
.my-card strong {
  text-transform: capitalize;
}
.my-card::before {
  content: '';
  position: absolute;
  left: calc(50% - 6px);
  width: 10px;
  height: 10px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  transform: rotate(45deg);
}
.my-card.is-below::before {
  top: -6px;
  border-right: 0;
  border-bottom: 0;
}
.my-card.is-above::before {
  bottom: -6px;
  border-left: 0;
  border-top: 0;
}
.my-card__row {
  display: flex;
  gap: 6px;
}
.slots {
  display: flex;
  gap: 16px;
  height: calc(100vh - 52px);
  padding: 12px 20px;
  box-sizing: border-box;
}
.slots__controls {
  flex: none;
  width: 270px;
  overflow: auto;
  padding: 14px;
  box-sizing: border-box;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  font-size: 14px;
}
.slots__controls h2 {
  margin: 0 0 4px;
}
.slots__switch {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  padding: 6px 0;
  cursor: pointer;
}
.slots__switch span {
  display: flex;
  flex-direction: column;
}
.slots__switch small,
.slots__muted {
  color: #6b7488;
}
.slots__note {
  padding: 8px;
  font-size: 12px;
  background: #fff7cc;
  border-radius: 6px;
}
.slots__files {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.slots__files button {
  padding: 5px 10px;
  background: #fff;
  border: 1px solid #d1d5db;
  border-radius: 999px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.slots__files button.on {
  border-color: #2f5bea;
  color: #fff;
  background: #2f5bea;
}
.slots__viewer {
  flex: 1;
  min-width: 0;
}

/* ----- the "developer's" own slot content ----- */
.my-btn {
  padding: 3px 8px;
  font: inherit;
  font-size: 12px;
  background: #fff;
  border: 1px solid #cbd2de;
  border-radius: 6px;
  cursor: pointer;
}
.my-btn--on {
  color: #fff;
  background: #16a34a;
  border-color: #16a34a;
}
.my-muted {
  color: #6b7488;
  font-size: 12px;
}
.my-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  padding: 8px 12px;
  background: linear-gradient(90deg, #ecfdf5, #eff6ff);
  border-bottom: 1px solid #dfe3ea;
}
.my-sep {
  width: 1px;
  height: 20px;
  margin: 0 4px;
  background: #cbd2de;
}
.my-sidebar,
.my-panel {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
}
.my-sidebar {
  width: 170px;
}
.my-panel {
  width: 280px;
}
.my-sidebar h4,
.my-panel h4 {
  margin: 0 0 6px;
}
.my-page {
  padding: 8px;
  text-align: left;
  font: inherit;
  background: none;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
}
.my-page--on {
  background: #ecfdf5;
  border-color: #16a34a;
}
.my-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
  padding: 10px;
  font-size: 13px;
  border: 1px solid #dfe3ea;
  border-radius: 8px;
  cursor: pointer;
}
.my-card--on {
  border-color: #16a34a;
  box-shadow: 0 0 0 2px #bbf7d0;
}
.my-row {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
  padding: 8px 10px;
  font-size: 13px;
  cursor: pointer;
}
.my-quote {
  padding-left: 8px;
  color: #374151;
  border-left: 3px solid #16a34a;
}
.my-empty {
  padding: 0 12px;
  color: #16a34a;
  font-weight: 600;
}
.my-error {
  color: #b91c1c;
}
</style>
