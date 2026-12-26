<!-- types-test/Usage.vue
  Component usage with props, events, slots and template refs.
  Only TYPE-CHECKED (strict templates), never run.
-->
<script setup lang="ts">
import { ref } from 'vue'
import {
  PdfAnnotatorViewer,
  PdfPages,
  PdfThumbnails,
  PdfOutline,
  PdfToolbar,
  PdfAnnotationList,
  PdfStyleBar,
  PdfFindBar,
  PdfComments,
  PdfReviewSummary,
  PdfActivity,
  PdfReplayBar,
  createPdfAnnotator,
  provideAnnotator,
  type Annotation,
  type EventMeta,
  type LayoutMode,
} from 'vue-pdf-annotator'

const viewer = ref<InstanceType<typeof PdfAnnotatorViewer> | null>(null)
const pages = ref<InstanceType<typeof PdfPages> | null>(null)
const annotations = ref<Annotation[]>([])
const layout = ref<LayoutMode>('continuous')
const annotator = provideAnnotator(createPdfAnnotator({ src: '/sample.pdf' }))
const showSummary = ref(false)

function onCreated(annotation: Annotation, meta: EventMeta) {
  console.log(annotation.id, meta.source)
}
function onPage(pageNumber: number) {
  console.log(pageNumber)
}
async function useRef() {
  const instance = viewer.value?.instance
  instance?.goToPage(2)
  await viewer.value?.addAnnotation({ type: 'text', pageNumber: 1, geometry: { x: 0, y: 0, width: 0.2, height: 0.05 } })
  const mode: LayoutMode | undefined = viewer.value?.getLayoutMode()
  pages.value?.scrollToPage(3)
  return mode
}
</script>

<template>
  <PdfAnnotatorViewer
    ref="viewer"
    src="/sample.pdf"
    password="secret"
    load-on-demand
    :tools="['select', 'rectangle', 'text-select', 'comment']"
    title="Brochure"
    scroll-marks="comments"
    theme="dark"
    :user="{ id: 7, name: 'Ana' }"
    :hooks="{ beforeDelete: (a) => !a.readOnly }"
    :layout-style="{ height: '600px' }"
    v-model:annotations="annotations"
    v-model:layout-mode="layout"
    @annotation-created="onCreated"
    @page-change="onPage"
    @error="(e) => console.log(e.code, e.status)"
  >
    <template #header-actions><button>Save</button></template>
    <template #scroll-mark="{ marks, color, resolved, selected }">
      <i :class="{ on: selected, done: resolved }" :style="{ background: color ?? 'grey' }" :title="`${marks.length}: ${marks[0].annotation.type}`" />
    </template>
    <template #toolbar="{ annotator: p, state }">
      <button @click="p.zoomIn()">{{ state.scale }}</button>
    </template>
    <template #annotation-item="{ annotation, selected, label, select, remove }">
      <span :class="{ on: selected }" @click="select">{{ label }} {{ annotation.pageNumber }}</span>
      <button @click="remove">x</button>
    </template>
    <template #empty-annotations="{ readOnly }">{{ readOnly ? 'Locked' : 'Draw something' }}</template>
    <template #error="{ message, passwordCancelled, retryPassword }">
      {{ message.toUpperCase() }}
      <button v-if="passwordCancelled" @click="retryPassword()">Unlock</button>
    </template>
    <template #password-prompt="{ incorrect, submit, cancel }">
      <input type="password" :class="{ bad: incorrect }" @change="submit(($event.target as HTMLInputElement).value)" />
      <button @click="cancel()">Cancel</button>
    </template>
    <template #selection-menu="{ annotation: a, locked: isLocked, update, remove }">
      <button :disabled="isLocked" @click="update({ appearance: { opacity: 0.5 } })">Fade {{ a.type }}</button>
      <button @click="remove">Delete</button>
    </template>
    <template #selection-popover="{ placement, close }">
      <div :class="placement === 'above' ? 'arrow-down' : 'arrow-up'"><button @click="close">x</button></div>
    </template>
  </PdfAnnotatorViewer>
  <PdfAnnotatorViewer :show-selection-menu="false" />
  <PdfPages :selection-menu="false" :colors="['#000']">
    <template #selection-menu="{ placement }">{{ placement === 'above' }}</template>
  </PdfPages>

  <!-- @vue-expect-error unknown theme -->
  <PdfAnnotatorViewer theme="blue" />
  <!-- @vue-expect-error unknown layout -->
  <PdfAnnotatorViewer layout-mode="grid" />

  <PdfToolbar />
  <PdfFindBar theme="dark" />
  <PdfAnnotatorViewer :find="false" @find-change="(info) => console.log(info.total, info.result?.pageNumber)">
    <template #find-bar="{ annotator: p, state }">
      <input :value="state.find.query" @input="p.find(($event.target as HTMLInputElement).value)" />
      <button :disabled="!state.find.total" @click="p.findNext()">{{ state.find.current + 1 }} of {{ state.find.total }}</button>
    </template>
  </PdfAnnotatorViewer>
  <!-- @vue-expect-error find is true or false -->
  <PdfAnnotatorViewer find="yes" />
  <PdfAnnotatorViewer title="Q1 plan" :comment-arrows="false" :summary="false" />
  <PdfComments :comment-arrows="true" :summary="false" />
  <PdfComments :person-filter="false" />
  <PdfComments>
    <template #empty="{ filter, person }">{{ person ? `${person.name} has nothing ${filter}` : `Nothing ${filter}` }}</template>
  </PdfComments>
  <PdfAnnotatorViewer :person-filter="false" />
  <!-- @vue-expect-error person-filter is true or false -->
  <PdfComments person-filter="ben" />
  <PdfReviewSummary v-model:open="showSummary" title="Q1 plan" :text-changes="false" theme="dark" />
  <PdfReviewSummary :open="showSummary" @update:open="(open) => (showSummary = open)" />
  <!-- @vue-expect-error open is true or false -->
  <PdfReviewSummary open="yes" />
  <PdfAnnotatorViewer :panel-tabs="['comments', 'activity']" />
  <PdfActivity theme="dark" @select="(annotation) => console.log(annotation?.pageNumber)" />
  <PdfActivity :annotator="annotator" />
  <!-- @vue-expect-error the Activity list has no filter -->
  <PdfActivity default-filter="open" />
  <PdfReplayBar />
  <PdfReplayBar :annotator="annotator" theme="dark" />
  <PdfAnnotatorViewer :replay="false" @replay-change="(info) => console.log(info.step, info.total, info.playing)" />
  <PdfAnnotatorViewer>
    <template #replay-bar="{ annotator: p, state }">
      <button @click="p.playReplay()">{{ state.replay.step }} of {{ state.replay.total }}</button>
    </template>
  </PdfAnnotatorViewer>
  <!-- @vue-expect-error replay is true or false -->
  <PdfAnnotatorViewer replay="yes" />
  <PdfStyleBar :colors="['#e11d48', '#2563eb']" />
  <PdfAnnotatorViewer :show-style-bar="false" :colors="['red']" :tool-styles="{ text: { fontSize: 20 } }">
    <template #style-bar="{ annotator: p }"><button @click="p.setToolStyle('rectangle', null)">reset</button></template>
  </PdfAnnotatorViewer>
  <!-- @vue-expect-error colors is a list -->
  <PdfStyleBar colors="red" />
  <PdfPages ref="pages" :annotator="annotator" theme="amber">
    <template #error="{ message }">{{ message }}</template>
  </PdfPages>
  <PdfThumbnails :width="100" @select="(n) => onPage(n)" />
  <PdfOutline @select="onPage" />
  <PdfAnnotationList @select="(a) => a && console.log(a.type)">
    <template #item="{ annotation, snippet }">{{ annotation.type }} {{ snippet }}</template>
  </PdfAnnotationList>

  <!-- @vue-expect-error width is a number -->
  <PdfThumbnails width="wide" />
  <!-- @vue-expect-error the annotator prop takes an instance -->
  <PdfPages :annotator="'oops'" />

  <button @click="useRef">go</button>
</template>
