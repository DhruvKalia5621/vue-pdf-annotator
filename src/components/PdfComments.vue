<!--
  src/components/PdfComments.vue
  BUILDING BLOCK: the conversations of an annotator instance. A conversation
  is a comment pin (its note starts it) or any annotation with replies.

    <PdfComments :annotator="annotator" style="height: 600px" />

  Each card starts with its opening comment: a pin's note, or on any other
  annotation the first reply (what was typed with Comment in its menu). The
  answers follow (name, time), and, on the selected card, a field to answer. Resolve marks it done; the filter shows
  Open, Resolved or All. Clicking a card selects the annotation and scrolls
  the pages to it; selecting an annotation on a page brings its card into view.
  The Reply button of the selection menu (on the pages) opens a card here.

  With page-comments, a box at the bottom posts a comment about the page
  being read ("Comment on page 3…"): an annotation of type 'page-comment',
  with no place on the page. Its card says "Page 3"; its author changes or
  deletes it there (deleting it removes the page comment).

  All changes go through the instance (source 'user'): read-only, locks and
  before-hooks apply. Only the author of a reply can change or delete it.

  Going through the open comments: two arrows at the end of the Open / Resolved /
  All row, and N / Shift+N while it is shown (not while typing), go to the next
  or previous open comment in the list's order: selected, its card in view, the
  pages scrolled to it. From the selected annotation's place, or from the top of
  the page being read. Screen readers hear "Open comment 2 of 4, page 3."

  The Summary button (in the header) opens <PdfReviewSummary>: every comment and
  text change, to copy, print or save as CSV.

  The People button (in the header, with 2 or more people): only the comments one
  person started. The tabs count theirs, the arrows and N go through theirs, a
  line says "Only Ben’s comments", and the strips next to the scrollbar fade the
  other marks. The selected card still shows. The summary stays the whole review.

  Props:   annotator, theme, defaultFilter ('open' | 'resolved' | 'all'), pageComments (default false),
           commentArrows (default true: the arrows and N), summary (default true: the Summary button),
           personFilter (default true: the People button)
  Event:   select(annotation), after it was selected
  Slots:   #empty="{ filter, readOnly, person }"   shown when no conversation matches
-->
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PdfIcon from './PdfIcon.vue'
import PdfReplyBox from './PdfReplyBox.vue'
import PdfAvatar from './PdfAvatar.vue'
import PdfReviewSummary from './PdfReviewSummary.vue'
import PdfMenu from './PdfMenu.vue'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { useBlockTheme, useAnnotator } from '../core/context.js'
import { ANNOTATION_LABELS, ANNOTATION_ICONS, isConversation, openingComment } from '../annotations/annotationModel.js'
import { annotationSnippet } from '../utils/snippet.js'
import { MAIN_COLOR_KEY } from '../annotations/styleControls.js'
import { TEXT_CHANGE_TYPES, byPlace, commentPeople, nameOf, personKey, starterOf } from '../core/review.js'
import { handleCommentKey } from '../utils/annotationKeys.js'

const FILTERS = ['open', 'resolved', 'all']

const props = defineProps({
  annotator: { type: Object, default: null },
  theme: { type: String, default: 'light' },
  // Which conversations show first: 'open' (not resolved), 'resolved' or 'all'.
  defaultFilter: { type: String, default: 'open', validator: (value) => ['open', 'resolved', 'all'].includes(value) },
  // The box at the bottom for a comment on the page being read. Off here (the building block
  // stays as it was); the full viewer turns it on.
  pageComments: { type: Boolean, default: false },
  // The arrows next to the tabs, and N / Shift+N: the next or previous open comment.
  commentArrows: { type: Boolean, default: true },
  // The Summary button in the header: the review summary (<PdfReviewSummary>).
  summary: { type: Boolean, default: true },
  // The People button in the header: only the comments one person started.
  personFilter: { type: Boolean, default: true },
})

const emit = defineEmits(['select'])

const annotator = useAnnotator(props.annotator, '<PdfComments>')
const internal = annotator[INTERNAL]
const state = annotator.state
const themeAttrs = useBlockTheme(props)

const { annotations, selectedId, commentAuthor } = internal
const readOnly = computed(() => state.readOnly)

const filter = ref(props.defaultFilter)
const filterLabels = { open: 'Open', resolved: 'Resolved', all: 'All' }

/** The annotation the Reply button opened: shown even before it has a reply. */
const draftFor = ref(null)

// ---------------------------------------------------------------------------
// Whose comments: the People button
// ---------------------------------------------------------------------------
/** Everyone who started a comment, with how many: you first, then by name. */
const people = computed(() => commentPeople(annotations.value, state.user?.id ?? null))
/** The name of the chosen person, kept when their comments go: the button and the line still say who. */
const remembered = ref(null)
watch(
  [people, commentAuthor],
  () => {
    const found = people.value.find((person) => person.id === commentAuthor.value)
    if (found) remembered.value = { id: found.id, name: found.name }
  },
  { immediate: true },
)
/** The person chosen (shared with the instance: the arrows, N and the strips follow), or null for everyone. */
const chosen = computed(() => {
  const id = props.personFilter ? commentAuthor.value : null
  if (id === null) return null
  const found = people.value.find((person) => person.id === id)
  const name = found?.name ?? (remembered.value?.id === id ? remembered.value.name : id === '' ? 'Anonymous' : 'Someone')
  return { id, name, count: found?.count ?? 0, you: id !== '' && id === String(state.user?.id ?? '') }
})
/** The button shows with 2 or more people, and while someone is chosen (also when their comments went). */
const showPeople = computed(() => props.personFilter && (people.value.length > 1 || chosen.value !== null))
const peopleOptions = computed(() => {
  const listed = [...people.value]
  if (chosen.value && !listed.some((person) => person.id === chosen.value.id)) listed.push(chosen.value)
  return [
    { value: 'everyone', label: 'Everyone', count: conversations.value.length, person: null },
    ...listed.map((person) => ({ value: `person:${person.id}`, label: person.you ? `You (${person.name})` : person.name, count: person.count, person })),
  ]
})
/** The face of a person (none for the comments with no author id). */
const faceOf = (person) => (person.id === '' ? null : { id: person.id, name: person.name })
/** What the panel says about the chosen person. */
const whose = computed(() => {
  const person = chosen.value
  if (!person) return null
  if (person.you) {
    return { only: 'Only your comments', none: 'You have no comments', noResolved: 'You have no resolved comments', allResolved: 'All your comments are resolved', by: 'by you' }
  }
  if (person.id === '') {
    return { only: 'Only anonymous comments', none: 'No anonymous comments', noResolved: 'No resolved anonymous comments', allResolved: 'All anonymous comments are resolved', by: 'by Anonymous' }
  }
  const { name } = person
  return { only: `Only ${name}’s comments`, none: `${name} has no comments`, noResolved: `${name} has no resolved comments`, allResolved: `All of ${name}’s comments are resolved`, by: `by ${name}` }
})

const peopleMenu = ref(null)
const filtersRef = ref(null)
function choosePerson(value) {
  commentAuthor.value = value === 'everyone' ? null : value.slice('person:'.length)
}
/** "Show everyone": the focus goes to the People button (or, if it went too, to the tab shown). */
async function showEveryone() {
  commentAuthor.value = null
  await nextTick()
  const button = peopleMenu.value?.$el?.querySelector?.('.pdfpv-menu__button')
  ;(button ?? filtersRef.value?.querySelector('[aria-pressed="true"]'))?.focus()
}

// The choice goes with the panel, and with the prop
watch(
  () => props.personFilter,
  (on) => {
    if (!on) commentAuthor.value = null
  },
)
onBeforeUnmount(() => {
  if (props.personFilter) commentAuthor.value = null
})

// By page, then from the top (byPlace). A page comment (no place) comes first on its page, oldest first.
const conversations = computed(() => annotations.value.filter(isConversation))
/** Started by the chosen person (everyone's when nobody is chosen). */
const isTheirs = (annotation) => chosen.value === null || personKey(starterOf(annotation)) === chosen.value.id
const shown = computed(() => (chosen.value === null ? conversations.value : conversations.value.filter(isTheirs)))
const counts = computed(() => {
  const resolved = shown.value.filter((annotation) => annotation.resolved).length
  return { open: shown.value.length - resolved, resolved, all: shown.value.length }
})

const matches = (annotation) =>
  isTheirs(annotation) && (filter.value === 'all' || (filter.value === 'resolved' ? Boolean(annotation.resolved) : !annotation.resolved))

const emptyTitle = computed(() => {
  const words = whose.value
  if (filter.value === 'resolved') return words ? words.noResolved : 'No resolved comments'
  if (filter.value === 'open' && counts.value.all) return words ? words.allResolved : 'All comments are resolved'
  return words ? words.none : 'No comments yet'
})
/** For your own #empty message: { id, name } of the chosen person, or null. */
const emptyPerson = computed(() => (chosen.value ? { id: chosen.value.id, name: chosen.value.name } : null))

/** The cards: conversations that match the filter, plus the selected one and the one being answered. */
const cards = computed(() =>
  annotations.value
    .filter((annotation) =>
      isConversation(annotation)
        ? matches(annotation) || annotation.id === selectedId.value || annotation.id === draftFor.value
        : annotation.id === draftFor.value,
    )
    .sort(byPlace),
)

// ---------------------------------------------------------------------------
// Times: "just now", "5 min ago", "3 h ago", then the date. Updated every minute.
// ---------------------------------------------------------------------------
const now = ref(Date.now())
let clock = 0
onMounted(() => (clock = setInterval(() => (now.value = Date.now()), 60_000)))
onBeforeUnmount(() => clearInterval(clock))

function timeAgo(iso) {
  const minutes = Math.floor((now.value - Date.parse(iso)) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`
  const date = new Date(iso)
  const sameYear = date.getFullYear() === new Date(now.value).getFullYear()
  return date.toLocaleDateString(undefined, sameYear ? { day: 'numeric', month: 'short' } : { dateStyle: 'medium' })
}
const fullDate = (iso) => new Date(iso).toLocaleString()
const edited = (reply) => Date.parse(reply.updatedAt) - Date.parse(reply.createdAt) > 1000

/** The answers under the opening comment (a pin's note is not a reply, so: all of its replies). */
const answersOf = (annotation) => (openingComment(annotation) ? annotation.replies.slice(1) : annotation.replies)

// ---------------------------------------------------------------------------
// Acting
// ---------------------------------------------------------------------------
const canReply = (annotation) => internal.canReply(annotation)
const canEdit = (annotation, reply) => canReply(annotation) && internal.canEditReply(reply)

/** A card was clicked: select the annotation and bring it into view. */
function select(annotation) {
  internal.act('user', () => annotator.scrollToAnnotation(annotation.id))
  emit('select', annotator.getAnnotation(annotation.id))
}

/** The reply being changed: { annotationId, replyId } or null. */
const editing = ref(null)
const isEditing = (annotation, reply) => editing.value?.annotationId === annotation.id && editing.value?.replyId === reply.id

function send(annotation, text) {
  const result = internal.userAddReply(annotation.id, text)
  if (draftFor.value === annotation.id) draftFor.value = null
  return result
}
function saveEdit(annotation, reply, text) {
  editing.value = null
  internal.userUpdateReply(annotation.id, reply.id, text)
}
const removeReply = (annotation, reply) => internal.userDeleteReply(annotation.id, reply.id)

// ----- Page comments -----
const isPageComment = (annotation) => annotation.type === 'page-comment'
// The colour of the mark a conversation is about (none for a page comment): its card wears it.
const markOf = (annotation) => annotation.appearance?.[MAIN_COLOR_KEY[annotation.type]] || undefined
const canEditPage = (annotation) => internal.canEditPageComment(annotation)
/** Its text is being changed (the editing marker uses replyId null). */
const isEditingPage = (annotation) => editing.value?.annotationId === annotation.id && editing.value?.replyId === null
const showPageBox = computed(() => props.pageComments && !internal.viewOnly.value && state.totalPages > 0) // not during a replay either
const pagePlaceholder = computed(() => `Comment on page ${state.currentPage}…`)

/** Post a page comment about the page being read, then show its card. */
async function postPageComment(text) {
  const made = await internal.createPageComment(state.currentPage, text)
  if (!made) return
  internal.userSelect(made.id)
  await nextTick()
  reveal(made.id)
}
function savePageEdit(annotation, text) {
  editing.value = null
  internal.userUpdatePageComment(annotation.id, text)
}
const toggleResolved = (annotation) =>
  annotation.resolved ? internal.userReopen(annotation.id) : internal.userResolve(annotation.id)

// ---------------------------------------------------------------------------
// Bringing a card into view
// ---------------------------------------------------------------------------
const listRef = ref(null)
const replyBoxes = new Map()
const setReplyBox = (id, box) => (box ? replyBoxes.set(id, box) : replyBoxes.delete(id))

function cardElement(id) {
  return listRef.value?.querySelector(`[data-conversation-id="${CSS.escape(id)}"]`) ?? null
}

/** Scroll the panel (not the page) so the card is visible. Nothing while the panel is hidden. */
function reveal(id) {
  const card = cardElement(id)
  if (!card || !card.offsetParent) return
  const body = card.closest('.pdfpv-annotations__body')
  if (!body) return
  const cardBox = card.getBoundingClientRect()
  const bodyBox = body.getBoundingClientRect()
  if (cardBox.top < bodyBox.top) body.scrollTop -= bodyBox.top - cardBox.top + 8
  else if (cardBox.bottom > bodyBox.bottom) body.scrollTop += cardBox.bottom - bodyBox.bottom + 8
}

// Selected on a page: show its card.
watch(selectedId, async (id) => {
  if (draftFor.value && draftFor.value !== id) draftFor.value = null
  if (!id) return
  await nextTick()
  reveal(id)
})

// The Reply button: show the card and put the cursor in its field.
const forget = internal.addConversationPanel(async (id) => {
  draftFor.value = id
  await nextTick() // the viewer may have just shown this panel
  await nextTick()
  reveal(id)
  replyBoxes.get(id)?.focus()
})
onBeforeUnmount(forget)

// ---------------------------------------------------------------------------
// Going through the open comments: the arrows, N and Shift+N
// ---------------------------------------------------------------------------
/** Read by screen readers: "Open comment 2 of 4, page 3." */
const said = ref('')
const step = (direction) => internal.userStepComment(direction)

// While the arrows are shown, N goes to the next open comment (on the pages too).
let forgetSteps = null
watch(
  () => props.commentArrows,
  (on) => {
    forgetSteps?.()
    forgetSteps = on ? internal.registerCommentSteps() : null
  },
  { immediate: true },
)
onBeforeUnmount(() => forgetSteps?.())

const forgetStepListener = internal.onCommentStep(async ({ id, number, total, pageNumber }) => {
  if (!props.commentArrows) return
  if (filter.value === 'resolved') filter.value = 'open' // it is open: show it among the open ones
  said.value = ''
  await nextTick()
  said.value = `Open comment ${number} of ${total}${whose.value ? ` ${whose.value.by}` : ''}, page ${pageNumber}.`
  await nextTick() // the viewer may have just shown this panel
  reveal(id) // also when it was selected already (the only open one)
})
onBeforeUnmount(forgetStepListener)

/** N / Shift+N in the panel (only these keys: Delete on a card's button must not delete). */
function onKeydown(event) {
  if (props.commentArrows) handleCommentKey(event, internal)
}

// ---------------------------------------------------------------------------
// The review summary
// ---------------------------------------------------------------------------
const summaryOpen = ref(false)
const summaryButton = ref(null)
const hasSomethingToList = computed(() => annotations.value.some((annotation) => isConversation(annotation) || TEXT_CHANGE_TYPES.includes(annotation.type)))
/** Closed (Esc, ×, a row): the focus goes back to the button. */
function onSummaryOpen(open) {
  summaryOpen.value = open
  if (!open) nextTick(() => summaryButton.value?.focus())
}
const documentTitle = computed(() => internal.documentTitle.value)
</script>

<template>
  <aside class="pdfpv-annotations pdfpv-comments" v-bind="themeAttrs" aria-label="Comments" @keydown="onKeydown">
    <div class="pdfpv-annotations__header" :class="{ 'has-buttons': summary || showPeople }">
      <!-- No number here: the Open / Resolved / All tabs below count -->
      <h3 class="pdfpv-annotations__title">Comments</h3>
      <PdfMenu
        v-if="showPeople"
        ref="peopleMenu"
        class="pdfpv-comments__people"
        :class="{ 'is-chosen': chosen }"
        :options="peopleOptions"
        :value="chosen ? `person:${chosen.id}` : 'everyone'"
        label="Whose comments"
        align="end"
        @select="choosePerson"
      >
        <template #button="{ option }">
          <template v-if="option?.person">
            <PdfAvatar :author="faceOf(option.person)" :size="18" />
            <span class="pdfpv-comments__person-name">{{ option.person.you ? 'You' : option.person.name }}</span>
          </template>
          <PdfIcon v-else name="people" :size="16" />
        </template>
        <template #option="{ option }">
          <PdfAvatar v-if="option.person" :author="faceOf(option.person)" :size="22" />
          <span v-else class="pdfpv-comments__person-icon"><PdfIcon name="people" :size="16" /></span>
          <span class="pdfpv-comments__person-name">{{ option.label }}</span> <span class="pdfpv-comments__person-count">{{ option.count }}</span>
        </template>
      </PdfMenu>
      <button
        v-if="summary"
        ref="summaryButton"
        type="button"
        class="pdfpv-comments__summary"
        data-action="summary"
        :title="hasSomethingToList ? 'Every comment and text change, to copy, print or save' : 'No comments and no text changes yet'"
        :disabled="!hasSomethingToList"
        @click="summaryOpen = true"
      >
        <PdfIcon name="list" :size="15" />Summary
      </button>
    </div>

    <div ref="filtersRef" class="pdfpv-comments__filters" role="group" aria-label="Show">
      <button
        v-for="option in FILTERS"
        :key="option"
        type="button"
        class="pdfpv-comments__filter"
        :aria-pressed="filter === option"
        :data-filter="option"
        @click="filter = option"
      >
        <!-- No 0: a number only when there is something to count -->
        {{ filterLabels[option] }} <span v-if="counts[option]">{{ counts[option] }}</span>
      </button>
      <!-- The count is on the Open tab already: the arrows say nothing more -->
      <div v-if="commentArrows" class="pdfpv-comments__steps">
        <button
          type="button"
          class="pdfpv-iconbtn"
          data-comment-step="previous"
          title="Previous open comment (Shift+N)"
          aria-label="Previous open comment"
          :disabled="!counts.open"
          @click="step(-1)"
        >
          <PdfIcon name="chevron-up" :size="16" />
        </button>
        <button
          type="button"
          class="pdfpv-iconbtn"
          data-comment-step="next"
          title="Next open comment (N)"
          aria-label="Next open comment"
          :disabled="!counts.open"
          @click="step(1)"
        >
          <PdfIcon name="chevron-down" :size="16" />
        </button>
      </div>
    </div>
    <div v-if="whose" class="pdfpv-comments__only">
      <span>{{ whose.only }}</span>
      <button type="button" class="pdfpv-comments__everyone" data-action="everyone" @click="showEveryone">Show everyone</button>
    </div>
    <p class="pdfpv-sr-only" aria-live="polite">{{ said }}</p>

    <div class="pdfpv-annotations__body">
      <div v-if="!cards.length" class="pdfpv-empty">
        <!-- A slot you give replaces ours even when it shows nothing (src/utils/slots.js) -->
        <slot v-if="$slots.empty" name="empty" :filter="filter" :read-only="readOnly" :person="emptyPerson" />
        <template v-else>
          <span class="pdfpv-empty__badge"><PdfIcon name="message" :size="22" /></span>
          <p class="pdfpv-empty__title">{{ emptyTitle }}</p>
          <button v-if="whose" type="button" class="pdfpv-empty__everyone" data-action="everyone" @click="showEveryone">Show everyone</button>
          <p v-else-if="filter !== 'resolved'" class="pdfpv-empty__hint">
            {{ readOnly ? 'This document is read-only.' : pageComments ? 'Write one below about this page, place a comment pin, or select an annotation and press Comment.' : 'Place a comment pin, or select an annotation and press Comment.' }}
          </p>
        </template>
      </div>

      <ul v-else ref="listRef" class="pdfpv-threads">
        <li
          v-for="annotation in cards"
          :key="annotation.id"
          class="pdfpv-thread"
          :class="{ 'is-selected': annotation.id === selectedId, 'is-resolved': annotation.resolved, 'has-mark': Boolean(markOf(annotation)) }"
          :style="{ '--pdfpv-mark': markOf(annotation) }"
          :data-conversation-id="annotation.id"
        >
          <div class="pdfpv-thread__top">
            <button
              type="button"
              class="pdfpv-thread__main"
              :aria-current="annotation.id === selectedId ? 'true' : undefined"
              data-thread-action="select"
              @click="select(annotation)"
            >
              <PdfAvatar class="pdfpv-thread__avatar" :author="starterOf(annotation)" :size="28" />
              <span class="pdfpv-thread__line">
                <!-- Named after who started the conversation: on a shape, who commented, not who drew it -->
                <template v-if="openingComment(annotation)">
                  <strong>{{ nameOf(openingComment(annotation).author) }}</strong>
                  <span class="pdfpv-thread__meta" :title="fullDate(openingComment(annotation).createdAt)">
                    {{ timeAgo(openingComment(annotation).createdAt) }}<template v-if="edited(openingComment(annotation))"> (edited)</template>
                  </span>
                </template>
                <template v-else>
                  <strong>{{ nameOf(annotation.author) }}</strong>
                  <span class="pdfpv-thread__meta" :title="fullDate(annotation.createdAt)">{{ timeAgo(annotation.createdAt) }}</span>
                </template>
              </span>
              <span class="pdfpv-thread__where">
                <span class="pdfpv-thread__icon">
                  <PdfIcon :name="ANNOTATION_ICONS[annotation.type]" :size="13" />
                </span>
                <template v-if="isPageComment(annotation)">Page {{ annotation.pageNumber }}</template>
                <template v-else>
                  {{ ANNOTATION_LABELS[annotation.type] }}
                  <span class="pdfpv-thread__page">Page {{ annotation.pageNumber }}</span>
                </template>
              </span>
              <template v-if="openingComment(annotation)">
                <!-- The marked words or the correction it is about, then the comment itself -->
                <span v-if="annotationSnippet(annotation)" class="pdfpv-thread__quote">{{ annotationSnippet(annotation) }}</span>
                <span
                  v-if="!isEditing(annotation, openingComment(annotation))"
                  class="pdfpv-thread__text"
                  :data-reply-id="openingComment(annotation).id"
                  data-opening-comment
                >{{ openingComment(annotation).text }}</span>
              </template>
              <template v-else-if="isPageComment(annotation)">
                <span v-if="!isEditingPage(annotation)" class="pdfpv-thread__text" data-opening-comment>{{ annotation.content.text }}</span>
              </template>
              <span v-else-if="annotationSnippet(annotation)" class="pdfpv-thread__text">{{ annotationSnippet(annotation) }}</span>
              <span v-else-if="annotation.type === 'comment'" class="pdfpv-thread__text is-empty">No note</span>
            </button>

            <!-- The opening comment is a reply: its author may change or delete it (then the next reply starts the conversation) -->
            <span
              v-if="openingComment(annotation) && canEdit(annotation, openingComment(annotation)) && !isEditing(annotation, openingComment(annotation))"
              class="pdfpv-thread__actions"
            >
              <button
                type="button"
                class="pdfpv-iconbtn"
                title="Edit comment"
                aria-label="Edit comment"
                data-reply-action="edit"
                @click="editing = { annotationId: annotation.id, replyId: openingComment(annotation).id }"
              >
                <PdfIcon name="pen" :size="13" />
              </button>
              <button
                type="button"
                class="pdfpv-iconbtn"
                title="Delete comment"
                aria-label="Delete comment"
                data-reply-action="delete"
                @click="removeReply(annotation, openingComment(annotation))"
              >
                <PdfIcon name="trash" :size="13" />
              </button>
            </span>

            <!-- A page comment's text is the comment: its author changes it, or deletes it (and so the page comment) -->
            <span v-if="canEditPage(annotation) && !isEditingPage(annotation)" class="pdfpv-thread__actions">
              <button
                type="button"
                class="pdfpv-iconbtn"
                title="Edit comment"
                aria-label="Edit comment"
                data-reply-action="edit"
                @click="editing = { annotationId: annotation.id, replyId: null }"
              >
                <PdfIcon name="pen" :size="13" />
              </button>
              <button
                type="button"
                class="pdfpv-iconbtn"
                title="Delete comment"
                aria-label="Delete comment"
                data-reply-action="delete"
                @click="internal.userDeletePageComment(annotation.id)"
              >
                <PdfIcon name="trash" :size="13" />
              </button>
            </span>

            <button
              v-if="canReply(annotation)"
              type="button"
              class="pdfpv-iconbtn pdfpv-thread__resolve"
              :class="{ 'is-on': annotation.resolved }"
              :title="annotation.resolved ? 'Reopen' : 'Resolve'"
              :aria-label="annotation.resolved ? 'Reopen' : 'Resolve'"
              :aria-pressed="Boolean(annotation.resolved)"
              data-thread-action="resolve"
              @click="toggleResolved(annotation)"
            >
              <PdfIcon name="check" :size="14" />
              <span>{{ annotation.resolved ? 'Reopen' : 'Resolve' }}</span>
            </button>
          </div>

          <PdfReplyBox
            v-if="openingComment(annotation) && isEditing(annotation, openingComment(annotation))"
            class="pdfpv-thread__editor"
            :text="openingComment(annotation).text"
            label="Edit comment"
            action="Save"
            cancellable
            autofocus
            @save="saveEdit(annotation, openingComment(annotation), $event)"
            @cancel="editing = null"
          />

          <PdfReplyBox
            v-if="isPageComment(annotation) && isEditingPage(annotation)"
            class="pdfpv-thread__editor"
            :text="annotation.content.text"
            label="Edit comment"
            action="Save"
            cancellable
            autofocus
            @save="savePageEdit(annotation, $event)"
            @cancel="editing = null"
          />

          <p v-if="annotation.resolved" class="pdfpv-thread__resolved" :title="fullDate(annotation.resolved.at)">
            <PdfIcon name="check" :size="12" />
            Resolved<template v-if="annotation.resolved.by"> by {{ nameOf(annotation.resolved.by) }}</template>
          </p>

          <ul v-if="answersOf(annotation).length" class="pdfpv-replies">
            <li v-for="reply in answersOf(annotation)" :key="reply.id" class="pdfpv-reply" :data-reply-id="reply.id">
              <PdfAvatar class="pdfpv-reply__avatar" :author="reply.author" :size="20" />
              <div class="pdfpv-reply__line">
                <strong>{{ nameOf(reply.author) }}</strong>
                <span class="pdfpv-thread__meta" :title="fullDate(reply.createdAt)">
                  {{ timeAgo(reply.createdAt) }}<template v-if="edited(reply)"> (edited)</template>
                </span>
                <span v-if="canEdit(annotation, reply) && !isEditing(annotation, reply)" class="pdfpv-reply__actions">
                  <button
                    type="button"
                    class="pdfpv-iconbtn"
                    title="Edit reply"
                    aria-label="Edit reply"
                    data-reply-action="edit"
                    @click="editing = { annotationId: annotation.id, replyId: reply.id }"
                  >
                    <PdfIcon name="pen" :size="13" />
                  </button>
                  <button
                    type="button"
                    class="pdfpv-iconbtn"
                    title="Delete reply"
                    aria-label="Delete reply"
                    data-reply-action="delete"
                    @click="removeReply(annotation, reply)"
                  >
                    <PdfIcon name="trash" :size="13" />
                  </button>
                </span>
              </div>
              <PdfReplyBox
                v-if="isEditing(annotation, reply)"
                :text="reply.text"
                label="Edit reply"
                action="Save"
                cancellable
                autofocus
                @save="saveEdit(annotation, reply, $event)"
                @cancel="editing = null"
              />
              <p v-else class="pdfpv-reply__text">{{ reply.text }}</p>
            </li>
          </ul>

          <PdfReplyBox
            v-if="canReply(annotation) && (annotation.id === selectedId || annotation.id === draftFor)"
            :ref="(box) => setReplyBox(annotation.id, box)"
            :placeholder="annotation.replies.length || annotation.type === 'comment' || isPageComment(annotation) ? 'Reply…' : 'Add a comment…'"
            @save="send(annotation, $event)"
          />
        </li>
      </ul>
    </div>

    <!-- A comment on the page being read -->
    <div v-if="showPageBox" class="pdfpv-comments__new" data-page-comment-box>
      <PdfReplyBox :placeholder="pagePlaceholder" :label="pagePlaceholder.slice(0, -1)" action="Post" @save="postPageComment" />
    </div>

    <PdfReviewSummary v-if="summary" :annotator="annotator" :theme="theme" :open="summaryOpen" :title="documentTitle" @update:open="onSummaryOpen" />
  </aside>
</template>
