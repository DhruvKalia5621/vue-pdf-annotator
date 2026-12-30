<!--
  src/components/PdfThumbnail.vue
  One clickable page preview (used by <PdfThumbnails>).
  The image comes from the instance's thumbnail service (createThumbnailUrl):
  the same images developers get from the API, cached, and cancelled when the
  thumbnail goes away. Nothing is rendered until it is near the visible area.

  With loadOnDemand, drawing a thumbnail would DOWNLOAD its page. So it waits
  until the page has been opened in the pages view (a placeholder until then),
  and only pages the person looked at are downloaded.
-->
<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useInView } from '../composables/useInView.js'
import { INTERNAL } from '../core/createPdfAnnotator.js'

const props = defineProps({
  // The annotator instance (passed by <PdfThumbnails>).
  annotator: { type: Object, required: true },
  pageNumber: { type: Number, required: true },
  // Image width in CSS pixels.
  width: { type: Number, required: true },
  // Page size at 100%, used for the placeholder until the image is there.
  baseSize: { type: Object, required: true },
  // Highlight this thumbnail (it is the page being read).
  active: { type: Boolean, default: false },
})

defineEmits(['select'])

const rootRef = ref(null)
const isNear = useInView(rootRef, { rootMargin: '400px 0px' })

const internal = props.annotator[INTERNAL]
/** loadOnDemand and this page was never opened: show a placeholder, download nothing. */
const waiting = computed(() => Boolean(internal?.loadOnDemand) && !internal.drawnPages.value.has(props.pageNumber))

/** { url, width, height, revoke } once rendered, else null. */
const image = ref(null)
let controller = null

/** Placeholder size: the page's proportions at the requested width. */
const frameSize = computed(() => {
  if (image.value) return { width: image.value.width, height: image.value.height }
  const ratio = props.baseSize.width > 0 ? props.baseSize.height / props.baseSize.width : 1.414
  return { width: props.width, height: Math.round(props.width * ratio) }
})

async function load() {
  if (image.value || controller) return
  const mine = (controller = new AbortController())
  try {
    const handle = await props.annotator.createThumbnailUrl({
      pageNumber: props.pageNumber,
      maxWidth: props.width,
      signal: mine.signal,
    })
    if (mine.signal.aborted) handle.revoke() // unmounted while it rendered
    else image.value = handle
  } catch {
    // Cancelled, document changed, or the page could not be drawn: stay blank.
  } finally {
    if (controller === mine) controller = null
  }
}

// Load the first time it comes near the visible area (and its page may be
// downloaded); keep it afterwards.
watch([isNear, waiting], ([near, wait]) => near && !wait && load(), { immediate: true })

onBeforeUnmount(() => {
  controller?.abort()
  controller = null
  image.value?.revoke()
})
</script>

<template>
  <button
    ref="rootRef"
    type="button"
    class="pdfpv-thumb"
    :class="{ 'is-active': active, 'is-waiting': waiting && !image }"
    :data-thumb="pageNumber"
    :data-thumb-waiting="waiting && !image ? '' : undefined"
    :title="waiting && !image ? 'Preview appears once this page is opened' : undefined"
    :aria-label="`Go to page ${pageNumber}`"
    :aria-current="active ? 'page' : undefined"
    @click="$emit('select', pageNumber)"
  >
    <span class="pdfpv-thumb__frame" :style="{ width: frameSize.width + 'px', height: frameSize.height + 'px' }">
      <!-- Its size in the tag too, as the page should know it before the picture arrives -->
      <img v-if="image" class="pdfpv-thumb__img" :src="image.url" :width="image.width" :height="image.height" alt="" draggable="false" />
    </span>
    <span class="pdfpv-thumb__label">{{ pageNumber }}</span>
  </button>
</template>
