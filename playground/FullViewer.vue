<!--
  playground/FullViewer.vue  (the playground's /#/ route)
  A test page that uses the library EXACTLY like a real consumer would:
  import the component + its CSS, pass props, listen to events.
  The controls let you test themes, the error states and the header slot.
-->
<script setup>
import { computed, ref, onMounted } from 'vue'
// Same imports a real user would write after `npm install vue-pdf-annotator`.
import { PdfAnnotatorViewer, createPdfAnnotator } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
import { PDFS, START_PDF } from './pdfs.js'

// The PDF currently shown. Changing it makes the viewer load the new file.
// The PDF to show. A URL string here, but :src also takes a File, bytes or
// { url, httpHeaders } (see the "Open a file" buttons below).
const pdfUrl = ref(START_PDF)

/** <input type="file">: hand the File itself to the viewer. */
function openAsFile(event) {
	const file = event.target.files?.[0]
	if (file) pdfUrl.value = file
	event.target.value = '' // so picking the same file again still fires `change`
}

/** <input type="file">: read the bytes first, then hand a Uint8Array to the viewer. */
async function openAsBytes(event) {
	const file = event.target.files?.[0]
	event.target.value = ''
	if (file) pdfUrl.value = new Uint8Array(await file.arrayBuffer())
}
// Current color theme: 'light' | 'dark' | 'amber'.
const theme = ref('light')

// Page layout. Bound with v-model, so the toolbar buttons and our buttons stay in sync.
const layout = ref('continuous')
// Template ref to the viewer, so we can call its public methods.
const viewer = ref(null)

// The annotations. v-model:annotations keeps this list in sync with the viewer.
const annotations = ref([])

// The person using the viewer. It becomes the `author` of everything they draw.
const user = { id: '7', name: 'Ana' }
// true = nobody can draw or delete in the interface.
const readOnly = ref(false)

// The tabs of the right panel (the panel-tabs prop): only the comments, as by
// default; the list of annotations before them, the Activity list after them.
const listTab = ref(false)
const activityTab = ref(false)
const panelTabs = computed(() => [...(listTab.value ? ['annotations'] : []), 'comments', ...(activityTab.value ? ['activity'] : [])])

// Ask for a comment right after a shape is drawn (true, false or 'required'); reply badges on the shapes.
const commentAfterDraw = ref(true) // the viewer's default
// false = after one drawing the tool goes back to Select (the viewer's default).
const keepTool = ref(false)
const commentBadges = ref(true)
// The box at the bottom of the Comments panel: a comment on the page being read.
const pageComments = ref(true)
// The menu next to a selected annotation. Off: the bar over the pages styles the selection.
const selectionMenu = ref(true)

// The strip next to the scrollbar with one line per mark: true, 'comments' or false.
const scrollMarks = ref(true)
// Find in the PDF: the Find button and Ctrl+F. Off: Ctrl+F is the browser's own.
const find = ref(true)
// The arrows to the next open comment (and N), and the Summary button, in the Comments panel.
const commentArrows = ref(true)
const summary = ref(true)
// The People button in the Comments panel: only the comments one person started.
const personFilter = ref(true)
// The Replay button in the toolbar: the review played back step by step.
const replay = ref(true)

// true = the viewer uses OUR slot content (list rows, messages) instead of its own.
const customSlots = ref(false)

/** Add an annotation that the USER cannot delete (readOnly: true) but code can. */
function addLockedExample() {
	viewer.value.addAnnotation({
		type: 'rectangle',
		pageNumber: 1,
		geometry: { x: 0.1, y: 0.5, width: 0.3, height: 0.1 },
		appearance: { strokeColor: '#2563eb', fillColor: '#2563eb' },
		readOnly: true,
		custom: { note: 'approved by the client' },
	})
}

// Sample comments from several people, for trying the People button (and the arrows, N and the
// summary): Ana is you, Ben, Sam and Mia are others, and one comment has no author (Anonymous).
// Some have answers, some are resolved. A second click replaces them instead of adding more.
function addSampleComments() {
	const ana = user
	const ben = { id: '8', name: 'Ben' }
	const sam = { id: '9', name: 'Sam' }
	const mia = { id: '10', name: 'Mia' }
	const pages = Math.max(1, viewer.value.instance.state.totalPages || 1)
	const page = (n) => Math.min(n, pages)
	const ago = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString()
	const answer = (author, text, hours) => ({ author, text, createdAt: ago(hours), updatedAt: ago(hours) })
	const done = (by, hours) => ({ by, at: ago(hours) })
	const pin = (n, y, author, text, hours, more = {}) => ({ type: 'comment', pageNumber: page(n), geometry: { x: 0.9, y }, content: { text }, author, createdAt: ago(hours), ...more })
	const sample = [
		pin(1, 0.12, ben, 'Can the title say what this tool is for?', 50, { replies: [answer(ana, "Good idea, I'll add a line under it.", 48)] }),
		// Drawn by Sam, but Ben wrote the first comment: it counts as Ben's
		{ type: 'rectangle', pageNumber: page(1), geometry: { x: 0.08, y: 0.55, width: 0.35, height: 0.12 }, author: sam, createdAt: ago(47),
			replies: [answer(ben, 'This picture is too small.', 47), answer(sam, 'I can make it bigger.', 30)] },
		{ type: 'page-comment', pageNumber: page(2), content: { text: 'The text on this page is hard to read.' }, author: mia, createdAt: ago(26) },
		pin(2, 0.4, ben, 'Is this date still right?', 45, { replies: [answer(sam, 'Yes, I checked it.', 40)], resolved: done(ana, 39) }),
		pin(2, 0.75, null, 'Who should sign this?', 20),
		{ type: 'ellipse', pageNumber: page(3), geometry: { x: 0.55, y: 0.3, width: 0.3, height: 0.1 }, author: sam, createdAt: ago(28),
			replies: [answer(sam, 'Could this part be a list?', 28)] },
		pin(3, 0.7, ana, 'Please check this with the client.', 6),
		pin(4, 0.2, ben, 'Typo in the second line.', 70, { resolved: done(ben, 60) }),
		pin(5, 0.3, sam, 'Show the install line first.', 22, { replies: [answer(ben, 'Agreed.', 21)] }),
		{ type: 'page-comment', pageNumber: page(5), content: { text: 'This page looks good to me.' }, author: ana, createdAt: ago(5), resolved: done(ana, 4) },
		pin(6, 0.5, ben, 'Add a link to the docs here.', 3),
	].map((item, i) => ({ ...item, id: `sample-${i + 1}`, replies: (item.replies ?? []).map((reply, j) => ({ ...reply, id: `sample-${i + 1}-${j + 1}` })) }))
	annotations.value = [...annotations.value.filter((a) => !a.id.startsWith('sample-')), ...sample]
	addLog('Add sample comments', `${sample.length} comments: Ana (you) 2, Ben 5, Sam 2, Mia 1, Anonymous 1`)
}

// Our PDFs, the small test PDF, and two failure scenarios.
const sources = [
	{ label: 'Quick tour', url: PDFS.quickTour },
	{ label: 'Brochure', url: PDFS.brochure },
	{ label: 'Test PDF', url: PDFS.test },
	{ label: 'Missing file (404)', url: '/does-not-exist.pdf' },
	{ label: 'Invalid PDF', url: '/not-a-pdf.pdf' },
	// For trying "Load on demand". Large PDFs are not in the repository, so this button
	// shows only when you have one: run `npm run make:large-pdf`, then restart the
	// playground. (__LARGE_PDF__ is its file name or null, see vite.config.js.)
	...(__LARGE_PDF__ ? [{ label: 'Large PDF', url: `/${__LARGE_PDF__}` }] : []),
]

// load-on-demand is read once, when the viewer is created: the :key below
// re-creates the viewer when the box is ticked. Watch the Network tab (filter
// "pdf"): with it, a few small 206 requests; without it, the whole file.
const loadOnDemand = ref(false)
const themes = ['light', 'dark', 'amber']

const layouts = ['single', 'continuous', 'facing', 'continuous-facing']

// A visible log of every event the viewer emits.
const log = ref([])
function addLog(name, payload, source) {
	const text = payload === undefined ? '' : ' ' + JSON.stringify(payload)
	const by = source ? ` [${source}]` : ''
	log.value.unshift(`${name}${by}${text}`) // newest first
	log.value = log.value.slice(0, 10) // keep the last 10 entries
}

/** Shorten payloads so the log stays readable. */
function summarize(payload) {
	if (Array.isArray(payload)) return `${payload.length} items`
	if (payload && typeof payload === 'object' && 'geometry' in payload) {
		const g = payload.geometry
		// A page comment has no place on its page (geometry null)
		if (!g) return { id: payload.id.slice(0, 12), type: payload.type, page: payload.pageNumber }
		return { id: payload.id.slice(0, 12), type: payload.type, page: payload.pageNumber, x: +g.x.toFixed(3), y: +g.y.toFixed(3), w: +g.width.toFixed(3), h: +g.height.toFixed(3) }
	}
	if (typeof payload === 'string' && payload.startsWith('ann_')) return payload.slice(0, 12)
	if (payload && typeof payload === 'object' && 'error' in payload) return `${payload.code}: ${payload.message}`
	return payload
}

// HEADLESS API: listen on the viewer's instance. '*' receives every event,
// with meta.source telling who caused it (user / api / sync / system).
onMounted(() => {
	viewer.value.instance.on('*', (name, payload, meta) => addLog(name, summarize(payload), meta.source))
})

// BEFORE-HOOKS: decide about a change before it happens.
// The two switches below turn these rules on and off.
const onlyOwnDeletes = ref(false)
const fakeServerSave = ref(false)
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
onMounted(() => {
	const annotator = viewer.value.instance
	// Rule 1: in the interface, people may only delete their OWN markups.
	annotator.addHook('before-delete', (annotation, { source, user }) => {
		if (!onlyOwnDeletes.value || source !== 'user') return
		if (annotation.author?.id !== user?.id) {
			addLog('before-delete refused', `not the author of ${annotation.type}`)
			return false
		}
	})
	// Rule 2: "save to the server" first. The shape appears once the save is done.
	annotator.addHook('before-create', async (annotation) => {
		if (!fakeServerSave.value) return
		await wait(600)
		annotation.custom.serverId = 'srv_' + Math.random().toString(36).slice(2, 8)
	})
})

// The on/off switches on the left. on() reads the value, flip() changes it.
const toggles = [
	{ label: 'Custom slots', hint: 'Our own list rows and messages (scoped slots); the rows need the Annotations tab', on: () => customSlots.value, flip: () => (customSlots.value = !customSlots.value) },
	{ label: 'Comment after drawing', hint: 'The comment-after-draw prop', on: () => commentAfterDraw.value !== false, flip: () => (commentAfterDraw.value = commentAfterDraw.value === false) },
	{ label: 'Comment required', hint: 'comment-after-draw="required": cancelling the comment takes the drawing back', on: () => commentAfterDraw.value === 'required', flip: () => (commentAfterDraw.value = commentAfterDraw.value === 'required' ? true : 'required') },
	{ label: 'Keep tools', hint: 'The keep-tool prop: a tool stays on after drawing', on: () => keepTool.value, flip: () => (keepTool.value = !keepTool.value) },
	{ label: 'Reply badges', hint: 'The comment-badges prop', on: () => commentBadges.value, flip: () => (commentBadges.value = !commentBadges.value) },
	{ label: 'Page comments', hint: 'The page-comments prop: "Comment on page 3…" under the comments', on: () => pageComments.value, flip: () => (pageComments.value = !pageComments.value) },
	{ label: 'Selection menu', hint: 'The show-selection-menu prop. Off: the bar over the pages styles the selected annotation', on: () => selectionMenu.value, flip: () => (selectionMenu.value = !selectionMenu.value) },
	{ label: 'Scroll marks', hint: 'The scroll-marks prop: one line per mark next to the scrollbar. Off: none', on: () => scrollMarks.value, flip: () => (scrollMarks.value = !scrollMarks.value) },
	{ label: 'Find', hint: 'The find prop: the Find button and Ctrl+F. Off: Ctrl+F is the browser\'s own', on: () => find.value, flip: () => (find.value = !find.value) },
	{ label: 'Comment arrows', hint: 'The comment-arrows prop: the arrows next to Open / Resolved / All, and N / Shift+N', on: () => commentArrows.value, flip: () => (commentArrows.value = !commentArrows.value) },
	{ label: 'Summary', hint: 'The summary prop: the Summary button in the Comments panel', on: () => summary.value, flip: () => (summary.value = !summary.value) },
	{ label: 'People filter', hint: "The person-filter prop: the People button in the Comments panel (one person's comments)", on: () => personFilter.value, flip: () => (personFilter.value = !personFilter.value) },
	{ label: 'Annotations tab', hint: "panel-tabs: ['annotations', 'comments']", on: () => listTab.value, flip: () => (listTab.value = !listTab.value) },
	{ label: 'Activity tab', hint: "panel-tabs: ['comments', 'activity']: every step of the review by day", on: () => activityTab.value, flip: () => (activityTab.value = !activityTab.value) },
	{ label: 'Replay', hint: 'The replay prop: the Replay button in the toolbar (the review, step by step)', on: () => replay.value, flip: () => (replay.value = !replay.value) },
	{ label: 'Viewer read-only', hint: 'The read-only prop', on: () => readOnly.value, flip: () => (readOnly.value = !readOnly.value) },
]
const hookToggles = [
	{ label: 'Only delete my own', hint: 'before-delete refuses deleting what someone else made', on: () => onlyOwnDeletes.value, flip: () => (onlyOwnDeletes.value = !onlyOwnDeletes.value) },
	{ label: 'Fake server save (600 ms)', hint: 'before-create waits for a pretend server', on: () => fakeServerSave.value, flip: () => (fakeServerSave.value = !fakeServerSave.value) },
]

/** Calls made straight on the instance (they show up as [api] in the log). */
const api = (fn) => () => fn(viewer.value.instance)

// For the browser tests and the console: the viewer's instance, as on the viewer
// itself, and the <PdfAnnotatorViewer> component (its ref, with undo() and the rest).
// (The viewer is re-created when "Load on demand" changes, hence computed.)
defineExpose({ instance: computed(() => viewer.value?.instance), viewer: computed(() => viewer.value) })

// A SECOND instance with no viewer at all: only state, methods and events.
// It proves the core works without any component. (Created in setup, so it
// is destroyed automatically with this component.)
const standalone = createPdfAnnotator({ src: START_PDF })
const standaloneLog = ref('')
standalone.on('document-loaded', ({ totalPages }) => (standaloneLog.value = `loaded, ${totalPages} pages`))
standalone.on('page-change', (page, { source }) => (standaloneLog.value = `page-change ${page} [${source}]`))

// THUMBNAILS from the standalone instance. createThumbnailUrl() URLs are
// revoked by the library when the document changes or the instance is
// destroyed, so there is no cleanup code here.
const thumbs = ref([])
standalone.on('document-loaded', async ({ totalPages }) => {
	const pages = Array.from({ length: totalPages }, (_, i) => i + 1)
	try {
		thumbs.value = await Promise.all(pages.map((pageNumber) => standalone.createThumbnailUrl({ pageNumber, maxWidth: 90, maxHeight: 90 })))
	} catch (error) {
		// The page was left, or another PDF opened, while the images were drawn: nothing to show.
		if (error.code === 'destroyed' || error.code === 'document-changed') return
		throw error
	}
})
</script>

<template>
	<main class="demo">
		<div class="demo__layout">
			<!-- SETTINGS: everything you can change on the viewer -->
			<aside class="demo__side" aria-label="Viewer settings">
				<section class="demo__group">
					<h3>File</h3>
					<div class="demo__row demo__chips">
						<button v-for="s in sources" :key="s.url" :class="{ active: pdfUrl === s.url }" @click="pdfUrl = s.url">
							{{ s.label }}
						</button>
					</div>
					<div class="demo__files">
						<label class="demo__file">Open a file (File)
							<input type="file" accept="application/pdf" hidden data-test="open-file" @change="openAsFile" />
						</label>
						<label class="demo__file">Open a file (bytes)
							<input type="file" accept="application/pdf" hidden data-test="open-bytes" @change="openAsBytes" />
						</label>
					</div>
					<label class="demo__check"><input v-model="loadOnDemand" type="checkbox" data-test="load-on-demand" /> Load on demand</label>
				</section>

				<section class="demo__group">
					<h3>Test data</h3>
					<button class="demo__action" data-test="add-sample-comments"
						title="11 comments from Ana (you), Ben, Sam, Mia and Anonymous: some answered, some resolved. Again: replaces them."
						@click="addSampleComments">Add sample comments</button>
				</section>

				<section class="demo__group">
					<h3>Theme</h3>
					<div class="demo__row demo__seg">
						<button v-for="t in themes" :key="t" :class="{ active: theme === t }" @click="theme = t">{{ t }}</button>
					</div>
				</section>

				<section class="demo__group">
					<h3>Layout <small>setLayoutMode()</small></h3>
					<div class="demo__row demo__seg demo__seg--wrap">
						<button v-for="l in layouts" :key="l" :class="{ active: layout === l }" @click="viewer.setLayoutMode(l)">{{ l }}</button>
					</div>
				</section>

				<section class="demo__group">
					<h3>Options</h3>
					<button v-for="t in toggles" :key="t.label" class="demo__action demo__switch" :class="{ active: t.on() }"
						:aria-pressed="t.on()" :title="t.hint" @click="t.flip()">
						<span>{{ t.label }}</span> <span class="demo__pill">{{ t.on() ? 'ON' : 'OFF' }}</span>
					</button>
				</section>

				<section class="demo__group">
					<h3>Before-hooks</h3>
					<button v-for="t in hookToggles" :key="t.label" class="demo__action demo__switch" :class="{ active: t.on() }"
						:aria-pressed="t.on()" :title="t.hint" @click="t.flip()">
						<span>{{ t.label }}</span> <span class="demo__pill">{{ t.on() ? 'ON' : 'OFF' }}</span>
					</button>
				</section>
			</aside>

			<div class="demo__viewer">
				<PdfAnnotatorViewer :key="String(loadOnDemand)" v-model:annotations="annotations" ref="viewer" v-model:layout-mode="layout" :user="user"
					:read-only="readOnly" :src="pdfUrl" :theme="theme" :load-on-demand="loadOnDemand" :panel-tabs="panelTabs"
					:comment-after-draw="commentAfterDraw" :keep-tool="keepTool" :comment-badges="commentBadges" :page-comments="pageComments" :show-selection-menu="selectionMenu" :scroll-marks="scrollMarks" :find="find" :comment-arrows="commentArrows" :summary="summary" :person-filter="personFilter" :replay="replay" title="Sample Proof">
					<!-- The developer's own buttons in the header -->
					<template #header-actions>
						<button class="demo__action" @click="addLog('my-save-button clicked')">Save</button>
					</template>

					<!-- SCOPED SLOTS (switch "Custom slots" on the left): replace parts, keep the rest -->
					<template v-if="customSlots" #annotation-item="{ annotation, label, snippet, selected, locked, select, remove }">
						<div class="demo__item" :class="{ 'demo__item--on': selected }" @click="select">
							<b>{{ annotation.author?.name || 'Someone' }}</b> added a {{ label.toLowerCase() }} on page {{ annotation.pageNumber }}
							<div v-if="snippet" class="demo__muted">{{ snippet }}</div>
							<button class="demo__action" :disabled="locked" @click.stop="remove">Remove</button>
						</div>
					</template>
					<template v-if="customSlots" #empty-annotations>
						<p>No comments yet: be the first to review! ✍️</p>
					</template>
					<template v-if="customSlots" #loading>Opening your proof…</template>
					<template v-if="customSlots" #error="{ message }">😕 Couldn't open the file. {{ message }}</template>
				</PdfAnnotatorViewer>
			</div>
		</div>

		<!-- DEVELOPER TOOLS: what the code sees -->
		<div class="demo__panels">
			<section class="demo__card">
				<header class="demo__card-head">
					<h2>Annotations <small>live data from v-model · {{ annotations.length }}</small></h2>
					<div class="demo__row">
						<button class="demo__action"
							@click="addLog('exportAnnotations()', viewer.exportAnnotations().length + ' items')">Export</button>
						<button class="demo__action" @click="viewer.clearAnnotations()">Clear all</button>
						<button class="demo__action" @click="addLockedExample">Add locked annotation</button>
					</div>
				</header>
				<pre class="demo__json">{{ JSON.stringify(annotations, null, 2) }}</pre>
			</section>

			<section class="demo__card">
				<header class="demo__card-head">
					<h2>Event log <small>the last 10, newest first</small></h2>
				</header>
				<ul class="demo__log">
					<li v-for="(line, i) in log" :key="i">{{ line }}</li>
				</ul>
				<p v-if="!log.length" class="demo__muted">Nothing yet.</p>
			</section>

			<section class="demo__card demo__card--wide">
				<header class="demo__card-head">
					<h2>Headless API <small>calls on viewer.instance</small></h2>
				</header>
				<div class="demo__row">
					<button class="demo__action demo__code" @click="api((p) => p.goToPage(3))()">goToPage(3)</button>
					<button class="demo__action demo__code" @click="api((p) => p.nextPage())()">nextPage()</button>
					<button class="demo__action demo__code" @click="api((p) => p.setZoom(1.5))()">setZoom(1.5)</button>
					<button class="demo__action demo__code" @click="api((p) => p.setZoom('fit-page'))()">setZoom('fit-page')</button>
					<button class="demo__action demo__code" @click="api((p) => p.setTool('ellipse'))()">setTool('ellipse')</button>
					<button class="demo__action demo__code"
						@click="api(async (p) => addLog('find(\'page\')', (await p.find('page')).length + ' found'))()">find('page')</button>
					<button class="demo__action demo__code"
						@click="api(async (p) => addLog('nextOpenComment()', (await p.nextOpenComment())?.id ?? 'none open'))()">nextOpenComment()</button>
					<button class="demo__action demo__code"
						@click="api((p) => addLog('getReviewSummary()', p.getReviewSummary().counts))()">getReviewSummary()</button>
					<button class="demo__action demo__code"
						@click="api((p) => addLog('getState()', { page: p.getState().currentPage, zoom: p.getState().scale, annotations: p.getState().annotations.length }))()">getState()</button>
				</div>
				<h3 class="demo__sub">A second instance, without a viewer</h3>
				<p class="demo__note">
					{{ standalone.state.isLoading ? 'loading…' : standalone.state.totalPages + ' pages' }},
					current page {{ standalone.state.currentPage }}
					<button class="demo__action demo__code" @click="standalone.prevPage()">prevPage()</button>
					<button class="demo__action demo__code" @click="standalone.nextPage()">nextPage()</button>
					<span class="demo__muted">{{ standaloneLog }}</span>
				</p>
				<div class="demo__thumbs" aria-label="Thumbnails from createThumbnailUrl()">
					<figure v-for="t in thumbs" :key="t.url" class="demo__thumb" :class="{ 'demo__thumb--on': t.pageNumber === standalone.state.currentPage }"
						@click="standalone.goToPage(t.pageNumber)">
						<img :src="t.url" :width="t.width" :height="t.height" :alt="`Page ${t.pageNumber}`" />
						<figcaption>{{ t.pageNumber }} · {{ t.width }}×{{ t.height }}</figcaption>
					</figure>
				</div>
			</section>
		</div>
	</main>
</template>

<style>
.demo {
	padding: 16px 20px 32px;
}

/* Settings on the left, the viewer on the right. */
.demo__layout {
	display: grid;
	grid-template-columns: 260px minmax(0, 1fr);
	/* One row of the full height: without minmax(0, …) it would grow with the pages. */
	grid-template-rows: minmax(0, 1fr);
	gap: 16px;
	/* The viewer fills its parent, so the parent gets a height: the screen under the bar. */
	height: max(560px, calc(100vh - 52px - 32px));
}

.demo__side {
	display: flex;
	flex-direction: column;
	gap: 4px;
	overflow: auto;
	padding: 14px;
	background: #fff;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
	font-size: 13px;
}

.demo__group + .demo__group {
	padding-top: 12px;
	margin-top: 8px;
	border-top: 1px solid #f0f1f4;
}

.demo__group h3 {
	margin: 0 0 8px;
	color: #6b7280;
	font-size: 11px;
	font-weight: 600;
	letter-spacing: 0.06em;
	text-transform: uppercase;
}

.demo__group h3 small,
.demo__card-head small {
	margin-left: 4px;
	color: #9ca3af;
	font-family: ui-monospace, monospace;
	font-size: 11px;
	font-weight: 400;
	letter-spacing: 0;
	text-transform: none;
}

.demo__row {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px;
}

/* File buttons: small chips. */
.demo__chips button {
	padding: 5px 10px;
	color: #374151;
	background: #fff;
	border: 1px solid #d1d5db;
	border-radius: 999px;
	font: inherit;
	cursor: pointer;
}

.demo__chips button:hover {
	border-color: #9ca3af;
}

/* Theme and layout: one segmented control each. */
.demo__seg {
	gap: 2px;
	padding: 3px;
	background: #f3f4f6;
	border-radius: 9px;
}

.demo__seg button {
	flex: 1;
	padding: 5px 8px;
	color: #4b5563;
	background: transparent;
	border: 0;
	border-radius: 7px;
	font: inherit;
	text-transform: capitalize;
	cursor: pointer;
}

.demo__seg--wrap button {
	flex: 1 1 40%;
	text-transform: none;
}

.demo__seg button:hover {
	color: #111827;
}

.demo__chips button.active,
.demo__seg button.active {
	color: #fff;
	background: #2563eb;
	border-color: #2563eb;
}

.demo__files {
	display: flex;
	gap: 6px;
	margin: 8px 0 6px;
}

.demo__file {
	flex: 1;
	padding: 6px 4px;
	color: #374151;
	text-align: center;
	border: 1px dashed #9ca3af;
	border-radius: 8px;
	cursor: pointer;
}

.demo__file:hover {
	color: #1d4ed8;
	border-color: #2563eb;
	background: #eff6ff;
}

.demo__check {
	display: flex;
	align-items: center;
	gap: 6px;
	cursor: pointer;
}

/* On/off switches: the label, then an ON/OFF pill. */
.demo__switch {
	display: flex;
	align-items: center;
	justify-content: space-between;
	width: 100%;
	margin-bottom: 4px;
	text-align: left;
}

.demo__pill {
	flex: none;
	min-width: 30px;
	padding: 1px 6px;
	color: #6b7280;
	text-align: center;
	background: #f3f4f6;
	border-radius: 999px;
	font-size: 11px;
	font-weight: 600;
}

.demo__switch.active {
	border-color: #93c5fd;
	background: #eff6ff;
}

.demo__switch.active .demo__pill {
	color: #fff;
	background: #2563eb;
}

.demo__viewer {
	min-width: 0;
	height: 100%;
}

.demo__action {
	padding: 6px 12px;
	color: #111827;
	background: #fff;
	border: 1px solid #d1d5db;
	border-radius: 8px;
	font: inherit;
	font-size: 13px;
	cursor: pointer;
}

.demo__action:hover:not(:disabled) {
	border-color: #9ca3af;
	background: #f9fafb;
}

.demo__code {
	font-family: ui-monospace, monospace;
	font-size: 12px;
}

/* Developer tools under the viewer. */
.demo__panels {
	display: grid;
	grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
	gap: 16px;
	margin-top: 16px;
}

.demo__card {
	min-width: 0;
	padding: 14px 16px;
	background: #fff;
	border: 1px solid #e5e7eb;
	border-radius: 12px;
}

.demo__card--wide {
	grid-column: 1 / -1;
}

.demo__card-head {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	margin-bottom: 10px;
}

.demo__card h2 {
	margin: 0;
	font-size: 15px;
}

.demo__sub {
	margin: 16px 0 6px;
	color: #6b7280;
	font-size: 13px;
	font-weight: 600;
}

.demo__json {
	max-height: 260px;
	margin: 0;
	overflow: auto;
	padding: 10px;
	color: #1f2937;
	background: #f9fafb;
	border: 1px solid #eef0f3;
	border-radius: 8px;
	font-size: 12px;
}

.demo__log {
	max-height: 260px;
	margin: 0;
	overflow: auto;
	padding-left: 18px;
	font-family: ui-monospace, monospace;
	font-size: 12px;
	line-height: 1.7;
}

.demo__item {
	flex: 1;
	padding: 8px 10px;
	cursor: pointer;
	font-size: 13px;
	line-height: 1.5;
}

.demo__item--on {
	background: #e6ecff;
}

.demo__note {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
	margin: 0 0 10px;
	font-size: 13px;
}

.demo__muted {
	color: #6b7280;
	font-family: ui-monospace, monospace;
	font-size: 12px;
}

.demo__thumbs {
	display: flex;
	flex-wrap: wrap;
	align-items: flex-end;
	gap: 12px;
}

.demo__thumb {
	margin: 0;
	text-align: center;
	cursor: pointer;
}

.demo__thumb img {
	display: block;
	background: #fff;
	border: 1px solid #e5e7eb;
	border-radius: 4px;
}

.demo__thumb--on img {
	outline: 2px solid #2563eb;
	outline-offset: 1px;
}

.demo__thumb figcaption {
	color: #6b7280;
	font-size: 12px;
}

@media (max-width: 900px) {
	.demo__layout {
		grid-template-columns: 1fr;
		grid-template-rows: auto;
		height: auto;
	}
	.demo__viewer {
		height: 80vh;
	}
	.demo__panels {
		grid-template-columns: 1fr;
	}
}
</style>
