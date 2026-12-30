<!--
  src/components/PdfAnnotatorViewer.vue
  THE built-in viewer. It owns no logic of its own: it creates an annotator
  INSTANCE (src/core/createPdfAnnotator.js) and renders it.

  It fills the height of the element around it. With no height there, it fills
  the rest of the window, and says so once in the console (src/utils/height.js).

    core instance (all state + methods + events)
          |
          v
    PdfAnnotatorViewer   props  -> instance setters      (source: 'sync')
                     clicks -> instance methods      (source: 'user')
                     instance events -> Vue events   (same names, same payloads)
          |
          +-- PdfHeader           title + panel toggles
          +-- PdfToolbar          page, zoom, layout, tools, Find (building block)
          +-- PdfFindBar          Find in the PDF, floating over the pages (building block)
          +-- PdfSidebar          tabs: PdfThumbnails, PdfOutline (building blocks)
          +-- PdfPages            the pages, drawing, keys        (building block)
          +-- right panel         see `panelTabs`; by default only the comments:
                PdfComments         conversations and replies, the arrows to the next
                                    open comment (N), the People and Summary buttons (building block)
                PdfAnnotationList   annotation list, when asked for (building block)

  The building blocks are exported too: developers can place them in their
  own layout around their own createPdfAnnotator() instance.

  SLOTS: replace one part, keep the rest (all optional).
    #header-actions                       extra buttons in the header
    #toolbar="{ annotator, state }"        the whole toolbar
    #sidebar="{ annotator, state }"        the whole left panel
    #annotation-panel="{ annotator, state }"  the whole right panel (all its tabs)
    #annotation-item="{ annotation, selected, locked, label, icon, snippet, select, remove }"
                                          one row of the annotation list (needs the
                                          'annotations' tab in panelTabs)
    #empty-annotations="{ readOnly }"     the list's "no annotations" message (the same)
    #loading                              while the PDF opens
    #password-prompt="{ incorrect, submit, cancel }"  your own box for a protected PDF's password
    #error="{ message, passwordCancelled, retryPassword }"  when it failed
    #empty                                when no PDF is given
    #scroll-mark="{ marks, color, resolved, selected }"  one line of the strip next to the scrollbar
    #find-bar="{ annotator, state }"       your own find bar (shown while Find is open)
    #replay-bar="{ annotator, state }"     your own replay bar (shown while a replay is on)
  `annotator` is the instance (same as the template ref's `instance`),
  `state` is annotator.state.

  Developers reach the same instance through a template ref:
    <PdfAnnotatorViewer ref="viewer" />   ->   viewer.value.instance.on('annotation-created', ...)
-->
<script setup>
import { computed, onBeforeUnmount, onMounted, provide, ref, toRaw, useSlots, watch, watchEffect } from 'vue'
import PdfHeader from './PdfHeader.vue'
import PdfToolbar from './PdfToolbar.vue'
import PdfStyleBar from './PdfStyleBar.vue'
import PdfFindBar from './PdfFindBar.vue'
import PdfSidebar from './PdfSidebar.vue'
import PdfPages from './PdfPages.vue'
import PdfAnnotationList from './PdfAnnotationList.vue'
import PdfComments from './PdfComments.vue'
import PdfActivity from './PdfActivity.vue'
import PdfReplayBar from './PdfReplayBar.vue'
import { createPdfAnnotator, INTERNAL } from '../core/createPdfAnnotator.js'
import { provideAnnotator, THEME_ROOT_KEY, TOP_INSET_KEY } from '../core/context.js'
import { EVENTS } from '../core/events.js'
import { handleAnnotationKey } from '../utils/annotationKeys.js'
import { isSameSource } from '../pdf/pdfSource.js'
import { growsWithContent, noteOnce, restOfWindow } from '../utils/height.js'
import { isConversation, sanitizeList } from '../annotations/annotationModel.js'
import { LAYOUTS, DEFAULT_LAYOUT } from '../layouts.js'
import { PANEL_TABS, THEMES, ZOOM_DEFAULT } from '../constants.js'


// ----- Public props (the developer's "settings") -----
const props = defineProps({
  // The PDF. Any of:
  //   "/sample.pdf" or a URL object          a URL
  //   file (from <input type="file">)        a File / Blob
  //   new Uint8Array(...) / an ArrayBuffer    the bytes (your array is never emptied)
  //   { url, httpHeaders, withCredentials }   a URL that needs a login header / cookies
  // Change it and the new PDF opens. (See src/pdf/pdfSource.js.)
  src: { type: [String, Object], default: '' },
  // OPTIONAL: URL of the PDF.js worker file. Leave empty to use the one bundled
  // with this library. It must be the same version as the library's PDF.js
  // (see `pdfjsVersion`), or the viewer shows a "version mismatch" error.
  workerSrc: { type: String, default: '' },
  // OPTIONAL: the password of `src`, if it is protected. Missing or wrong: the
  // viewer asks for it (or your #password-prompt slot does). Kept in memory only.
  password: { type: String, default: '' },
  // For a URL: download only the parts of the PDF the viewed pages need (HTTP range
  // requests), not the whole file. The server must support ranges. Read once.
  loadOnDemand: { type: Boolean, default: false },
  // Text shown in the header.
  title: { type: String, default: '' },
  // Color theme: 'light' | 'dark' | 'amber'.
  theme: { type: String, default: 'light', validator: (value) => THEMES.includes(value) },
  // The person using the viewer: { id, name }. Stored as `author` on every
  // annotation they draw. Leave empty and `author` is null.
  user: { type: Object, default: null },
  // true = nobody can draw, move, resize, edit or delete annotations in the
  // interface (they are still shown and can be selected). Code calls such as
  // deleteAnnotation(id) keep working. This is NOT security: check on your server too.
  readOnly: { type: Boolean, default: false },
  // Page to open first (1-based).
  initialPage: { type: Number, default: 1 },
  // Starting zoom: a number (1 = 100%) or 'fit-width' / 'fit-page'.
  initialZoom: { type: [Number, String], default: ZOOM_DEFAULT },
  // Page layout: 'single' | 'continuous' | 'facing' | 'continuous-facing'.
  // Works with v-model:layout-mode. It can also be changed with setLayoutMode().
  layoutMode: {
    type: String,
    default: DEFAULT_LAYOUT,
    validator: (value) => LAYOUTS.some((layout) => layout.id === value),
  },
  // The annotations. Use v-model:annotations to keep your own list in sync:
  // the viewer adds the shapes the user draws, and shows any you put in.
  // (Invalid items are ignored; see src/annotations/annotationModel.js.)
  annotations: { type: Array, default: () => [] },
  // Before-hooks: decide about a change BEFORE it happens (allow, change or
  // cancel it, or wait for your server). Read ONCE when the viewer is created:
  //   :hooks="{ beforeDelete: (annotation, { user }) => annotation.author?.id === user?.id }"
  // To add or remove hooks later, use viewer.value.instance.addHook(...).
  // See src/core/hooks.js.
  hooks: { type: Object, default: null },
  // The look of NEW annotations, per type. Read ONCE, when the viewer is created:
  //   :tool-styles="{ rectangle: { strokeColor: '#2563eb' }, text: { fontSize: 18 } }"
  // Later: viewer.value.instance.setToolStyle(type, style).
  toolStyles: { type: Object, default: null },
  // OPTIONAL: the tools in the toolbar, in this order: ['select', 'rectangle', 'text-select', 'comment'].
  // Others are hidden and refused by setTool(). 'select' is always there. null = all.
  // Code-only tools ('highlight', 'underline', 'strikeout', 'replace', 'insert') get a button when listed.
  tools: { type: Array, default: null },
  // Show the style bar (colors, widths, fonts) under the toolbar.
  showStyleBar: { type: Boolean, default: true },
  // The colors the style bar and the selection menu offer (any CSS colors). Empty = the default palette.
  colors: { type: Array, default: null },
  // Right after the user draws a shape or marks words, ask for a comment on it.
  //   true (the default)  Esc or a click elsewhere skips it
  //   'required'          Esc or a click elsewhere takes the drawing back
  //   false               do not ask (the menu's Comment button still does)
  commentAfterDraw: { type: [Boolean, String], default: true, validator: (value) => typeof value === 'boolean' || value === 'required' },
  // false (the default): one drawing, then back to the Select tool with the new annotation
  // selected (not for the freehand pen, or a tool kept with a double-click). true: tools stay.
  keepTool: { type: Boolean, default: false },
  // A small badge with the number of comments on every annotation that has some.
  commentBadges: { type: Boolean, default: true },
  // A strip next to the scrollbar with one line per mark in the whole PDF; a click goes there.
  // false: none. 'comments': only the marks with a comment.
  scrollMarks: { type: [Boolean, String], default: true, validator: (value) => typeof value === 'boolean' || value === 'comments' },
  // Ctrl + mouse wheel and a touchpad pinch zoom the pages, around the pointer.
  // false: they are left to the browser, which zooms the whole website.
  wheelZoom: { type: Boolean, default: true },
  // Find in the PDF: a Find button in the toolbar and Ctrl+F open a bar over the pages; the words
  // found are marked on the pages and on the strip. false: none (Ctrl+F stays the browser's).
  find: { type: Boolean, default: true },
  // Replay the review: a Replay button in the toolbar (next to Find) plays the review back one
  // step at a time, with a bar over the bottom of the pages. false: no button, no bar.
  replay: { type: Boolean, default: true },
  // A box at the bottom of the Comments panel: "Comment on page 3…", a comment about the page
  // being read, with no place on it (type 'page-comment').
  pageComments: { type: Boolean, default: true },
  // Two arrows next to the Open / Resolved / All tabs, and N / Shift+N: the next or previous
  // open comment. false: none (N is a plain key).
  commentArrows: { type: Boolean, default: true },
  // A Summary button in the Comments panel: every comment and text change, to copy, print or
  // save as CSV (named after `title`). false: no button.
  summary: { type: Boolean, default: true },
  // A People button in the Comments panel: only the comments one person started (with 2 or
  // more people). false: no button.
  personFilter: { type: Boolean, default: true },
  // Show the floating menu (Color, Delete) next to the selected annotation.
  // Replace its buttons with #selection-menu, or all of it with #selection-popover.
  showSelectionMenu: { type: Boolean, default: true },
  // Whether the left panel (thumbnails / outline) starts open.
  defaultShowSidebar: { type: Boolean, default: true },
  // Whether the right panel (annotations / comments) starts open.
  defaultShowAnnotationsSidebar: { type: Boolean, default: true },
  // The tabs of the right panel, in this order; the first one is open at the start.
  //   ['comments']                  only the comments and their replies (the default)
  //   ['annotations', 'comments']   the list of annotations too, in a tab of its own
  //   ['annotations']               only the list of annotations
  //   ['comments', 'activity']      and every step of the review by day, with its time
  panelTabs: {
    type: Array,
    default: () => ['comments'],
    validator: (value) => value.length > 0 && value.every((tab) => PANEL_TABS.includes(tab)),
  },
  // Extra inline styles for the outer box, e.g. { height: '600px' }.
  layoutStyle: { type: Object, default: () => ({}) },
})

// ----- Public events -----
// Every instance event (see src/core/events.js) is re-emitted with the same
// name and the same two arguments: (payload, meta). Plus the v-model updates.
const emit = defineEmits([...EVENTS, 'update:annotations', 'update:layoutMode'])

// ----- The instance: all the logic lives here -----
// Created inside this component, so it is destroyed automatically on unmount.
const instance = createPdfAnnotator({
  src: props.src,
  workerSrc: props.workerSrc,
  password: props.password,
  loadOnDemand: props.loadOnDemand,
  user: props.user,
  readOnly: props.readOnly,
  initialPage: props.initialPage,
  initialZoom: props.initialZoom,
  layoutMode: props.layoutMode,
  annotations: props.annotations,
  hooks: props.hooks,
  toolStyles: props.toolStyles,
  tools: props.tools,
})
const internal = instance[INTERNAL]
const state = instance.state

// Every building block inside finds the instance by itself, and inherits the
// viewer's theme instead of starting its own.
provideAnnotator(instance)
provide(THEME_ROOT_KEY, true)

// How much of the pages' top the floating style bar covers: the menus on the
// pages (selection menu, text menu, comment box) keep out of it.
const floatBarRef = ref(null)
const topInset = ref(0)
let floatBarObserver = null
const measureFloatBar = (element) => (topInset.value = element?.offsetHeight ? element.offsetTop + element.offsetHeight : 0)
watch(floatBarRef, (element) => {
  floatBarObserver?.disconnect()
  floatBarObserver = null
  measureFloatBar(element)
  if (!element || typeof ResizeObserver !== 'function') return
  floatBarObserver = new ResizeObserver(() => measureFloatBar(element))
  floatBarObserver.observe(element)
})
onBeforeUnmount(() => floatBarObserver?.disconnect())
provide(TOP_INSET_KEY, topInset)

// ----- Find in the PDF -----
// The viewer has a find bar (ours, or the #find-bar slot): the toolbar shows Find, Ctrl+F opens it.
let unregisterFindBar = null
watch(
  () => props.find,
  (on) => {
    if (on && !unregisterFindBar) unregisterFindBar = internal.registerFindBar()
    if (!on && unregisterFindBar) {
      unregisterFindBar()
      unregisterFindBar = null
      if (state.find.open) internal.act('sync', () => instance.closeFind())
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => unregisterFindBar?.())

// ----- Replay a review -----
// The viewer has a replay bar (ours, or the #replay-bar slot): the toolbar shows Replay.
let unregisterReplayBar = null
watch(
  () => props.replay,
  (on) => {
    if (on && !unregisterReplayBar) unregisterReplayBar = internal.registerReplayBar()
    if (!on && unregisterReplayBar) {
      unregisterReplayBar()
      unregisterReplayBar = null
      if (state.replay.on) internal.act('sync', () => instance.stopReplay())
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => unregisterReplayBar?.())

// How much of the pages' bottom the replay bar takes, with a gap. On a narrow viewer the side
// panels float over the pages (style.css, section 8): during a replay they end above the bar.
const REPLAY_BAR_GAP = 10
const replayBarRef = ref(null)
const replayRoom = ref(0)
let replayBarObserver = null
function measureReplayBar(element) {
  const main = element?.closest('.pdfpv__main')
  replayRoom.value = element?.offsetHeight && main ? Math.ceil(main.getBoundingClientRect().bottom - element.getBoundingClientRect().top) + REPLAY_BAR_GAP : 0
}
watch(replayBarRef, (element) => {
  replayBarObserver?.disconnect()
  replayBarObserver = null
  measureReplayBar(element)
  if (!element || typeof ResizeObserver !== 'function') return
  replayBarObserver = new ResizeObserver(() => measureReplayBar(element))
  replayBarObserver.observe(element)
})
onBeforeUnmount(() => replayBarObserver?.disconnect())

// ----- A height when nothing around it gives one -----
// The viewer fills the height of the element around it. Without one it would grow as long as the
// whole PDF: the browser page would scroll, the toolbar with it, and nothing inside. Then it fills
// the rest of the window instead (restOfWindow) and says so once in the console. It looks once,
// when it is first shown. A height of the developer's (around it, or in layout-style) always wins.
const viewerRef = ref(null)
const fallbackHeight = ref(null)
let heightObserver = null
onMounted(() => {
  const root = viewerRef.value
  if (!root || typeof ResizeObserver !== 'function') return
  heightObserver = new ResizeObserver(() => {
    if (!root.offsetWidth || !root.offsetHeight) return // hidden: wait until it is shown
    heightObserver.disconnect()
    heightObserver = null
    if (!growsWithContent(root)) return
    fallbackHeight.value = restOfWindow(root)
    noteOnce(
      '[vue-pdf-annotator] <PdfAnnotatorViewer>: the element around it has no height, so the viewer fills the rest of the window. ' +
        'To choose its height, give that element one, for example style="height: 600px".',
    )
  })
  heightObserver.observe(root)
})
onBeforeUnmount(() => heightObserver?.disconnect())

// ----- The review summary is named after the title -----
watch(() => props.title, (title) => (internal.documentTitle.value = title), { immediate: true })
onBeforeUnmount(() => (internal.documentTitle.value = ''))
// It floats at the top right of the pages. Where the style bar is in the way (a narrow
// screen, a wide style bar), it moves below it.
const findBarRef = ref(null)
const findBarLowered = ref(false)
let findBarObserver = null
function placeFindBar() {
  const bar = findBarRef.value?.getBoundingClientRect()
  const styleBar = floatBarRef.value?.firstElementChild
  const other = styleBar?.offsetHeight ? styleBar.getBoundingClientRect() : null
  findBarLowered.value = Boolean(bar && other && bar.left < other.right + 8 && other.left < bar.right + 8)
}
watch([findBarRef, floatBarRef], ([bar, float]) => {
  findBarObserver?.disconnect()
  findBarObserver = null
  if (!bar) return
  placeFindBar()
  if (typeof ResizeObserver !== 'function') return
  // Its size, the style bar's (it changes with the tool), and the room around them.
  findBarObserver = new ResizeObserver(() => {
    if (float?.firstElementChild) findBarObserver.observe(float.firstElementChild)
    placeFindBar()
  })
  findBarObserver.observe(bar)
  if (float) findBarObserver.observe(float)
  if (float?.firstElementChild) findBarObserver.observe(float.firstElementChild)
}, { flush: 'post' })
onBeforeUnmount(() => findBarObserver?.disconnect())

// Raw ref (template refs at the top level auto-unwrap).
const { annotations } = internal

// ----- Instance events -> Vue events -----
for (const name of EVENTS) instance.on(name, (payload, meta) => emit(name, payload, meta))
instance.on('annotations-change', (list) => emit('update:annotations', list))
// load(src, { annotations }) fires no `annotations-change` (nobody changed anything), but v-model must follow.
internal.onListSwap((list) => emit('update:annotations', list))
instance.on('layout-change', (mode) => emit('update:layoutMode', mode))

// ----- Props -> instance (source: 'sync') -----
const asSync = (fn) => (value) => internal.act('sync', () => fn(value))
// Reload only for a DIFFERENT document: :src="{ url, httpHeaders }" written in a
// template is a new object on every render, but the same PDF.
watch(
  () => props.src,
  (next, previous) => {
    if (!isSameSource(next, previous)) internal.act('sync', () => instance.load(next, { password: props.password }))
  },
)
// A new password while the viewer asks for one (e.g. fetched from your server): try it.
watch(
  () => props.password,
  (password) => {
    if (password && state.passwordPrompt) internal.act('sync', () => instance.submitPassword(password))
  },
)
watch(() => props.workerSrc, asSync(instance.setWorkerSrc))
// By content: :tools="['select', 'arrow']" written inline is a new array on every render.
watch(() => (props.tools ? props.tools.join(',') : null), () => internal.act('sync', () => instance.setTools(props.tools)))
watch(() => props.user, asSync(instance.setUser))
watch(() => props.readOnly, asSync(instance.setReadOnly))
watch(() => props.layoutMode, asSync(instance.setLayoutMode))

// Annotations, parent -> viewer: the parent gave a different list, so adopt it.
// If it is the very list we just emitted, there is nothing to do: this check is
// what prevents an endless update loop (viewer emits -> parent stores -> prop
// changes -> viewer emits again...).
// IMPORTANT: compare with toRaw(). A parent that keeps the list in a `ref([])`
// hands it back wrapped in a reactive Proxy, which is never === to our own array.
// Without toRaw() every emit would be adopted as "new", re-emitted, and so on,
// until Vue aborts with "Maximum recursive updates exceeded".
// A parent that stores a COPY of the list (`list = [...$event]`) hands back an
// equal but different array: also nothing to adopt. (Adopting it would clear
// the undo history after every change.)
watch(
  () => props.annotations,
  (next) => {
    if (toRaw(next) === annotations.value) return
    if (JSON.stringify(sanitizeList(next)) === JSON.stringify(annotations.value)) return
    internal.act('sync', () => instance.setAnnotations(next))
  },
)

// ----- Keyboard -----
// <PdfPages> and <PdfAnnotationList> handle Delete / Esc themselves. This
// catches the key when focus is elsewhere in the viewer (header, toolbar...);
// a key a block already handled is skipped (it called preventDefault).
const onKeydown = (event) => handleAnnotationKey(event, internal)

// ----- UI-only state -----
const showSidebar = ref(props.defaultShowSidebar)
const showAnnotations = ref(props.defaultShowAnnotationsSidebar)

// The right panel's tabs: known names only, each once (a wrong value falls back to the comments).
const panelTabs = computed(() => {
  const tabs = [...new Set((props.panelTabs ?? []).filter((tab) => PANEL_TABS.includes(tab)))]
  return tabs.length ? tabs : ['comments']
})

// The list's slots do nothing without the list: say so once, instead of failing silently.
const slots = useSlots()
let toldAboutListSlots = false
watchEffect(() => {
  if (toldAboutListSlots || panelTabs.value.includes('annotations') || slots['annotation-panel']) return
  const given = ['annotation-item', 'empty-annotations'].filter((name) => slots[name])
  if (!given.length) return
  toldAboutListSlots = true
  console.warn(
    `[vue-pdf-annotator] <PdfAnnotatorViewer>: the ${given.map((name) => `#${name}`).join(' and ')} slot is not shown, ` +
      `because the right panel has no Annotations tab. Add it: :panel-tabs="['annotations', 'comments']".`,
  )
})
const activeTab = ref(panelTabs.value[0])
watch(panelTabs, (tabs) => {
  if (!tabs.includes(activeTab.value)) activeTab.value = tabs[0]
})
const tabLabels = { annotations: 'Annotations', comments: 'Comments', activity: 'Activity' }
// During a replay the right panel is the story of the review (<PdfActivity> follows it), with
// no tabs. A closed panel opens for it, and closes again after. Not on a narrow viewer, where
// it would float over the pages: there the bar says who did what, and the pages stay in sight.
const replaying = computed(() => state.replay.on)
const rightPanelRef = ref(null)
const panelFloats = () => Boolean(rightPanelRef.value) && getComputedStyle(rightPanelRef.value).position === 'absolute'
let openedForReplay = false
watch(replaying, (on) => {
  if (slots['annotation-panel']) return
  if (on) {
    openedForReplay = !showAnnotations.value && !panelFloats()
    if (openedForReplay) showAnnotations.value = true
  } else {
    if (openedForReplay) showAnnotations.value = false
    openedForReplay = false
  }
})
/**
 * One job each: our menu next to the selected annotation styles it, so the bar over the
 * pages is for what is drawn next. Except while the annotation has no comment yet (just
 * drawn, say): then the bar styles it too, until it gets one. Not a locked one: the menu
 * says "Locked". Without our menu (turned off, or a slot of yours) the bar always does.
 */
const barFollowsSelection = computed(() => {
  if (!props.showSelectionMenu || slots['selection-menu'] || slots['selection-popover']) return true
  const selected = state.selectedAnnotation
  return Boolean(selected) && !isConversation(selected) && !instance.isAnnotationLocked(selected)
})
const openConversations = computed(() => annotations.value.filter((annotation) => isConversation(annotation) && !annotation.resolved).length)
// The Activity tab has no count: it lists steps, not things to do
const tabCounts = computed(() => ({ annotations: annotations.value.length, comments: openConversations.value }))
// The header button: named after the first tab with a count ("annotations" for the list with
// another tab), and showing that count. Only the Activity list: named after it, no count.
const countedTab = computed(() => panelTabs.value.find((tab) => tab in tabCounts.value) ?? null)
const panelName = computed(() => {
  if (panelTabs.value.length > 1 && panelTabs.value.includes('annotations')) return 'annotations'
  return tabLabels[countedTab.value ?? panelTabs.value[0]].toLowerCase()
})
const panelBadge = computed(() => (countedTab.value ? tabCounts.value[countedTab.value] : 0))
// The right panel shows tabs when it has more than one list, except in a replay (only its list).
const showTabs = computed(() => panelTabs.value.length > 1 && !replaying.value)
// What screen readers call the panel with tabs: "Comments and activity". Without tabs the box is
// no landmark of its own: the one list in it is one, and says its name ("Comments", "Replay").
const panelLabel = computed(() => {
  const names = panelTabs.value.map((tab, i) => (i ? tabLabels[tab].toLowerCase() : tabLabels[tab]))
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]
})

// The Reply button on a page: show the Comments tab (its block then opens the conversation).
internal.onOpenConversation(() => {
  if (!panelTabs.value.includes('comments')) return
  showAnnotations.value = true
  activeTab.value = 'comments'
})

// ----- Public methods (template ref) -----
// `instance` gives the full API. The shortcuts below are kept so existing code
// (viewer.value.addAnnotation(...)) keeps working.
defineExpose({
  /** The annotator instance: state, methods and events (see src/core/createPdfAnnotator.js). */
  instance,
  setLayoutMode: instance.setLayoutMode,
  getLayoutMode: () => state.layoutMode,
  setTool: instance.setTool,
  addAnnotation: instance.addAnnotation,
  updateAnnotation: instance.updateAnnotation,
  selectAnnotation: instance.selectAnnotation,
  getSelectedAnnotation: instance.getSelectedAnnotation,
  deleteAnnotation: instance.deleteAnnotation,
  clearAnnotations: instance.clearAnnotations,
  exportAnnotations: instance.exportAnnotations,
  undo: instance.undo,
  redo: instance.redo,
})
</script>

<template>
  <div ref="viewerRef" class="pdfpv" :data-theme="theme" :style="[fallbackHeight ? { height: fallbackHeight } : null, layoutStyle]" tabindex="-1" @keydown="onKeydown">
    <!--
      tabindex="-1" (above): the box can receive focus from code, not from the Tab key.
      That is how it hears the Delete key after you click an annotation.
      NOTE: never put a comment ABOVE this root <div>. Vue would then see two root
      nodes and could not pass class/style from the parent down to the viewer.
    -->
    <!-- The page count only with a toolbar of yours: ours says "1 of 5" right under it -->
    <PdfHeader
      :title="title"
      :sidebar-open="showSidebar"
      :annotations-open="showAnnotations"
      :annotation-count="panelBadge"
      :panel-name="panelName"
      :page-count="$slots.toolbar ? state.totalPages : 0"
      @toggle-sidebar="showSidebar = !showSidebar"
      @toggle-annotations="showAnnotations = !showAnnotations"
    >
      <!-- Pass the developer's header buttons through: <template #header-actions> -->
      <template #actions><slot name="header-actions" /></template>
    </PdfHeader>

    <!-- A slot you give replaces ours even when it shows nothing (src/utils/slots.js): never <slot>ours</slot> -->
    <slot v-if="$slots.toolbar" name="toolbar" :annotator="instance" :state="state" />
    <PdfToolbar v-else />

    <div class="pdfpv__main" :style="replayRoom ? { '--pdfpv-replay-room': `${replayRoom}px` } : undefined">
      <!-- v-show keeps panels alive (scroll position, tab, loaded thumbnails) while hidden -->
      <div v-if="$slots.sidebar" v-show="showSidebar" class="pdfpv-slot-panel pdfpv-slot-panel--left">
        <slot name="sidebar" :annotator="instance" :state="state" />
      </div>
      <PdfSidebar v-else v-show="showSidebar" />

      <!-- The pages, with the style bar floating over their top edge -->
      <div class="pdfpv__center">
        <!-- Hidden while read-only: there is nothing the user could change. Ours shows only when there is something to style -->
        <div v-if="showStyleBar && !internal.viewOnly.value" ref="floatBarRef" class="pdfpv__floatbar">
          <slot v-if="$slots['style-bar']" name="style-bar" :annotator="instance" :state="state" />
          <!-- One job each: while our menu next to the selected annotation styles it, this bar is
               only for what is drawn next (see barFollowsSelection) -->
          <PdfStyleBar
            v-else
            floating
            :follow-selection="barFollowsSelection"
            v-bind="colors?.length ? { colors } : {}"
          />
        </div>
        <!-- Find in the PDF: at the top right, next to the strip (below the style bar when it is in the way) -->
        <div
          v-if="find && state.find.open"
          ref="findBarRef"
          class="pdfpv__findbar"
          :class="{ 'is-lowered': findBarLowered }"
          :style="findBarLowered ? { top: `${topInset + 8}px` } : undefined"
        >
          <slot v-if="$slots['find-bar']" name="find-bar" :annotator="instance" :state="state" />
          <PdfFindBar v-else />
        </div>
        <PdfPages
          class="pdfpv__stage"
          :selection-menu="showSelectionMenu"
          :comment-after-draw="commentAfterDraw"
          :keep-tool="keepTool"
          :comment-badges="commentBadges"
          :scroll-marks="scrollMarks"
          :wheel-zoom="wheelZoom"
          v-bind="colors?.length ? { colors } : {}"
        >
          <!-- Pass a slot down only when the developer gave one, so the block's defaults stay otherwise -->
          <template v-if="$slots.loading" #loading><slot name="loading" /></template>
          <template v-if="$slots['password-prompt']" #password-prompt="prompt"><slot name="password-prompt" v-bind="prompt" /></template>
          <template v-if="$slots.error" #error="error"><slot name="error" v-bind="error" /></template>
          <template v-if="$slots.empty" #empty><slot name="empty" /></template>
          <template v-if="$slots['selection-menu']" #selection-menu="menu"><slot name="selection-menu" v-bind="menu" /></template>
          <template v-if="$slots['selection-popover']" #selection-popover="menu"><slot name="selection-popover" v-bind="menu" /></template>
          <template v-if="$slots['text-selection-menu']" #text-selection-menu="menu"><slot name="text-selection-menu" v-bind="menu" /></template>
          <template v-if="$slots['text-insert-menu']" #text-insert-menu="menu"><slot name="text-insert-menu" v-bind="menu" /></template>
          <template v-if="$slots['scroll-mark']" #scroll-mark="line"><slot name="scroll-mark" v-bind="line" /></template>
        </PdfPages>
        <!-- Replay a review: at the bottom of the pages, while it is on -->
        <div v-if="replay && state.replay.on" ref="replayBarRef" class="pdfpv__replaybar">
          <slot v-if="$slots['replay-bar']" name="replay-bar" :annotator="instance" :state="state" />
          <PdfReplayBar v-else />
        </div>
      </div>

      <div v-if="$slots['annotation-panel']" v-show="showAnnotations" class="pdfpv-slot-panel pdfpv-slot-panel--right">
        <slot name="annotation-panel" :annotator="instance" :state="state" />
      </div>
      <aside
        v-else
        v-show="showAnnotations"
        ref="rightPanelRef"
        class="pdfpv-rightpanel"
        :class="{ 'has-tabs': showTabs }"
        :role="showTabs ? undefined : 'none'"
        :aria-label="showTabs ? panelLabel : undefined"
      >
        <div v-if="showTabs" class="pdfpv-tabs" role="tablist">
          <button
            v-for="tab in panelTabs"
            :key="tab"
            type="button"
            role="tab"
            class="pdfpv-tab"
            :class="{ 'is-active': activeTab === tab }"
            :aria-selected="activeTab === tab"
            :data-panel-tab="tab"
            @click="activeTab = tab"
          >
            <!-- No 0: a number only when there is something to count -->
            {{ tabLabels[tab] }} <span v-if="tabCounts[tab]" class="pdfpv-count">{{ tabCounts[tab] }}</span>
          </button>
        </div>
        <!-- v-show (not v-if): switching tabs keeps scroll positions and a half-typed reply -->
        <PdfAnnotationList v-if="panelTabs.includes('annotations')" v-show="activeTab === 'annotations' && !replaying">
          <template v-if="$slots['annotation-item']" #item="item"><slot name="annotation-item" v-bind="item" /></template>
          <template v-if="$slots['empty-annotations']" #empty="{ readOnly }">
            <slot name="empty-annotations" :read-only="readOnly" />
          </template>
        </PdfAnnotationList>
        <PdfComments
          v-if="panelTabs.includes('comments')"
          v-show="activeTab === 'comments' && !replaying"
          :page-comments="pageComments"
          :comment-arrows="commentArrows"
          :summary="summary"
          :person-filter="personFilter"
        />
        <PdfActivity v-if="panelTabs.includes('activity') || replaying" v-show="activeTab === 'activity' || replaying" />
      </aside>
    </div>
  </div>
</template>
