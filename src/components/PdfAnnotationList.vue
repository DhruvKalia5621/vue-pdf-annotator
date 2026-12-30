<!--
  src/components/PdfAnnotationList.vue
  BUILDING BLOCK: every annotation of an annotator instance, sorted by page.
  Clicking an item selects it and goes to its page; the trash button deletes
  it (locked annotations show a lock and cannot be deleted from here).
  Delete / Esc work here too once an item has focus.

    <PdfAnnotationList :annotator="annotator" style="height: 600px" />

  All changes go through the instance (source 'user'), so lock rules and
  before-hooks apply exactly as on the pages.

  Props:   annotator, theme
  Event:   select(annotation), after it was selected

  Slots (all optional):
    #item="{ annotation, selected, locked, label, icon, snippet, comment, replyCount, select, remove }"
        comment: its opening comment (the first reply; null on a pin, whose note
        is its own), replyCount: the answers after it.
        The content of ONE row (the <li> around it, with its "selected" style,
        stays ours). `annotation` is read-only; call select() / remove() to act.
    #empty="{ readOnly }"
        Shown when there are no annotations.
-->
<script setup>
import { computed, readonly } from 'vue'
import PdfIcon from './PdfIcon.vue'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { useBlockTheme, useAnnotator } from '../core/context.js'
import { ANNOTATION_LABELS, ANNOTATION_ICONS, answerCount, openingComment } from '../annotations/annotationModel.js'
import { handleAnnotationKey } from '../utils/annotationKeys.js'
import { annotationSnippet } from '../utils/snippet.js'
import { slotShows } from '../utils/slots.js'

const props = defineProps({
  annotator: { type: Object, default: null },
  theme: { type: String, default: 'light' },
})

const emit = defineEmits(['select'])

const annotator = useAnnotator(props.annotator, '<PdfAnnotationList>')
const internal = annotator[INTERNAL]
const state = annotator.state
const themeAttrs = useBlockTheme(props)

// Raw refs (template refs at the top level auto-unwrap).
const { annotations, selectedId } = internal
const readOnly = computed(() => state.readOnly)

// Sorted by page (the sort is stable, so drawing order is kept inside a page).
// We sort a COPY: the instance's list must never be changed.
const sortedAnnotations = computed(() => [...annotations.value].sort((a, b) => a.pageNumber - b.pageNumber))

const snippet = annotationSnippet

/** Locked for the user: the instance is read-only, or this annotation is. */
const isLocked = (annotation) => annotator.isAnnotationLocked(annotation)

/** An item was clicked: select it and bring it into view (centered). */
function select(annotation) {
  internal.act('user', () => annotator.scrollToAnnotation(annotation.id))
  emit('select', annotator.getAnnotation(annotation.id))
}

const remove = (id) => internal.userDelete(id)

const repliesLabel = (count) => (count === 1 ? '1 reply' : `${count} replies`)
/** "1 comment", "1 comment, 2 replies" (a shape commented on), or "2 replies" (a pin: its note is shown above). */
function conversationLabel(annotation) {
  const answers = answerCount(annotation)
  if (!openingComment(annotation)) return repliesLabel(answers)
  return answers ? `1 comment, ${repliesLabel(answers)}` : '1 comment'
}

/** What the #item slot receives for one annotation. */
function itemProps(annotation) {
  return {
    annotation: readonly(annotation),
    selected: annotation.id === selectedId.value,
    locked: isLocked(annotation),
    label: ANNOTATION_LABELS[annotation.type],
    icon: ANNOTATION_ICONS[annotation.type],
    snippet: snippet(annotation),
    comment: openingComment(annotation) && readonly(openingComment(annotation)),
    replyCount: answerCount(annotation),
    select: () => select(annotation),
    remove: () => remove(annotation.id),
  }
}
const onKeydown = (event) => handleAnnotationKey(event, internal)
</script>

<template>
  <aside class="pdfpv-annotations" v-bind="themeAttrs" aria-label="Annotations" @keydown="onKeydown">
    <div class="pdfpv-annotations__header">
      <h3 class="pdfpv-annotations__title">
        Annotations
        <!-- No 0: a number only when there is something to count -->
        <span v-if="annotations.length" class="pdfpv-count">{{ annotations.length }}</span>
      </h3>
    </div>

    <div class="pdfpv-annotations__body">
      <!-- A slot you give replaces ours even when it shows nothing (src/utils/slots.js): never <slot>ours</slot> -->
      <div v-if="!annotations.length" class="pdfpv-empty">
        <slot v-if="$slots.empty" name="empty" :read-only="readOnly" />
        <template v-else>
          <PdfIcon name="message" :size="28" />
          <p class="pdfpv-empty__title">No annotations yet</p>
          <p class="pdfpv-empty__hint">
            {{ readOnly ? 'This document is read-only.' : 'Pick a tool in the toolbar and draw on a page.' }}
          </p>
        </template>
      </div>

      <ul v-else class="pdfpv-annot-list">
        <template v-for="annotation in sortedAnnotations" :key="annotation.id">
          <!-- Your row that shows nothing: no row (not our <li>, empty) -->
          <li
            v-if="!$slots.item || slotShows($slots.item, itemProps(annotation))"
            class="pdfpv-annot-item"
            :class="{ 'is-selected': annotation.id === selectedId }"
          >
            <slot v-if="$slots.item" name="item" v-bind="itemProps(annotation)" />
            <template v-else>
              <button
                type="button"
                class="pdfpv-annot-item__main"
                :aria-current="annotation.id === selectedId ? 'true' : undefined"
                @click="select(annotation)"
              >
                <span class="pdfpv-annot-item__icon" :style="{ color: annotation.appearance.strokeColor }">
                  <PdfIcon :name="ANNOTATION_ICONS[annotation.type]" :size="16" />
                </span>
                <span class="pdfpv-annot-item__text">
                  <strong>{{ ANNOTATION_LABELS[annotation.type] }}</strong>
                  <span>Page {{ annotation.pageNumber }}<template v-if="annotation.author?.name">, by {{ annotation.author.name }}</template></span>
                  <span v-if="snippet(annotation)" class="pdfpv-annot-item__snippet" :title="snippet(annotation)">{{ snippet(annotation) }}</span>
                  <span v-if="annotation.replies.length" class="pdfpv-annot-item__replies" data-reply-count>
                    <PdfIcon name="message" :size="12" />
                    {{ conversationLabel(annotation) }}<template v-if="annotation.resolved">, resolved</template>
                  </span>
                </span>
              </button>

              <PdfIcon v-if="annotation.readOnly" name="lock" :size="14" class="pdfpv-annot-item__lock" title="Locked" />

              <button
                type="button"
                class="pdfpv-iconbtn"
                :title="isLocked(annotation) ? 'Locked: cannot be deleted' : 'Delete annotation'"
                aria-label="Delete annotation"
                :disabled="isLocked(annotation)"
                @click="remove(annotation.id)"
              >
                <PdfIcon name="trash" :size="16" />
              </button>
            </template>
          </li>
        </template>
      </ul>
    </div>
  </aside>
</template>