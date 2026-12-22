<!--
  playground/App.vue
  A test app that uses the library EXACTLY like a real consumer would:
  import the component + its CSS, pass props, listen to events.
  The controls let you test themes, the error states and the header slot.
-->
<script setup>
import { ref, onMounted } from 'vue'
// Same imports a real user would write after `npm install vue-pdf-annotator`.
import { PdfAnnotatorViewer, createPdfAnnotator } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

// The PDF currently shown. Changing it makes the viewer load the new file.
// The PDF to show. A URL string here, but :src also takes a File, bytes or
// { url, httpHeaders } (see the "Open a file" buttons below).
const pdfUrl = ref('/sample.pdf')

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

// The tabs of the right panel: both, or only the comments (the panel-tabs prop).
const panelTabs = ref(['annotations', 'comments'])
const commentsOnly = () => panelTabs.value.length === 1
function togglePanelTabs() {
	panelTabs.value = commentsOnly() ? ['annotations', 'comments'] : ['comments']
}

// Ask for a comment right after a shape is drawn; reply badges on the shapes.
const commentAfterDraw = ref(false)
const commentBadges = ref(true)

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

// Test cases: one valid file and two failure scenarios.
const sources = [
	{ label: 'Valid PDF', url: '/sample.pdf' },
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

/** Calls made straight on the instance (they show up as [api] in the log). */
const api = (fn) => () => fn(viewer.value.instance)

// A SECOND instance with no viewer at all: only state, methods and events.
// It proves the core works without any component. (Created in setup, so it
// is destroyed automatically with this component.)
const standalone = createPdfAnnotator({ src: '/sample.pdf' })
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
		<div class="demo__controls">
			<div class="demo__row">
				<a href="/blocks.html">Building blocks demo →</a>
				<a href="/slots.html">Slots demo →</a>
			</div>
			<div class="demo__row">
				<strong>File:</strong>
				<button v-for="s in sources" :key="s.url" :class="{ active: pdfUrl === s.url }" @click="pdfUrl = s.url">
					{{ s.label }}
				</button>
				<label class="demo__file">📂 Open a file (File)
					<input type="file" accept="application/pdf" hidden data-test="open-file" @change="openAsFile" />
				</label>
				<label class="demo__file">📂 Open a file (bytes)
					<input type="file" accept="application/pdf" hidden data-test="open-bytes" @change="openAsBytes" />
				</label>
				<label><input v-model="loadOnDemand" type="checkbox" data-test="load-on-demand" /> Load on demand</label>
			</div>
			<div class="demo__row">
				<strong>Theme:</strong>
				<button v-for="t in themes" :key="t" :class="{ active: theme === t }" @click="theme = t">
					{{ t }}
				</button>
			</div>
			<div class="demo__row">
				<strong>Layout (calls setLayoutMode):</strong>
				<button v-for="l in layouts" :key="l" :class="{ active: layout === l }"
					@click="viewer.setLayoutMode(l)">
					{{ l }}
				</button>
			</div>
		</div>

		<div class="demo__viewer">
			<PdfAnnotatorViewer :key="String(loadOnDemand)" v-model:annotations="annotations" ref="viewer" v-model:layout-mode="layout" :user="user"
				:read-only="readOnly" :src="pdfUrl" :theme="theme" :load-on-demand="loadOnDemand" :panel-tabs="panelTabs"
				:comment-after-draw="commentAfterDraw" :comment-badges="commentBadges" title="Sample Proof">
				<!-- The developer's own buttons in the header -->
				<template #header-actions>
					<button class="demo__action" @click="addLog('my-save-button clicked')">Save</button>
				</template>

				<!-- SCOPED SLOTS (switch "Custom slots" below): replace parts, keep the rest -->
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
		<h2>Annotations (live data from v-model)</h2>
		<div class="demo__row">
			<button class="demo__action"
				@click="addLog('exportAnnotations()', viewer.exportAnnotations().length + ' items')">Export</button>
			<button class="demo__action" @click="viewer.clearAnnotations()">Clear all</button>
			<button class="demo__action" @click="addLockedExample">Add locked annotation</button>
			<button class="demo__action" @click="customSlots = !customSlots">Custom slots: {{ customSlots ? 'ON' : 'OFF' }}</button>
			<button class="demo__action" @click="commentAfterDraw = !commentAfterDraw">Comment after drawing: {{ commentAfterDraw ? 'ON' : 'OFF' }}</button>
			<button class="demo__action" @click="commentBadges = !commentBadges">Reply badges: {{ commentBadges ? 'ON' : 'OFF' }}</button>
			<button class="demo__action" @click="togglePanelTabs">Right panel: {{ commentsOnly() ? 'comments only' : 'both tabs' }}</button>
			<button class="demo__action" @click="readOnly = !readOnly">Viewer read-only: {{ readOnly ? 'ON' : 'OFF'
				}}</button>
		</div>
		<div class="demo__row">
			<strong>Before-hooks:</strong>
			<button class="demo__action" :class="{ active: onlyOwnDeletes }" @click="onlyOwnDeletes = !onlyOwnDeletes">
				Only delete my own: {{ onlyOwnDeletes ? 'ON' : 'OFF' }}</button>
			<button class="demo__action" :class="{ active: fakeServerSave }" @click="fakeServerSave = !fakeServerSave">
				Fake server save (600 ms): {{ fakeServerSave ? 'ON' : 'OFF' }}</button>
		</div>
		<pre class="demo__json">{{ JSON.stringify(annotations, null, 2) }}</pre>
		<h2>Headless API (calls on viewer.instance)</h2>
		<div class="demo__row">
			<button class="demo__action" @click="api((p) => p.goToPage(3))()">goToPage(3)</button>
			<button class="demo__action" @click="api((p) => p.nextPage())()">nextPage()</button>
			<button class="demo__action" @click="api((p) => p.setZoom(1.5))()">setZoom(1.5)</button>
			<button class="demo__action" @click="api((p) => p.setZoom('fit-page'))()">setZoom('fit-page')</button>
			<button class="demo__action" @click="api((p) => p.setTool('ellipse'))()">setTool('ellipse')</button>
			<button class="demo__action"
				@click="api((p) => addLog('getState()', { page: p.getState().currentPage, zoom: p.getState().scale, annotations: p.getState().annotations.length }))()">getState()</button>
		</div>
		<p class="demo__note">
			Standalone instance (no viewer): {{ standalone.state.isLoading ? 'loading…' : standalone.state.totalPages + ' pages' }},
			current page {{ standalone.state.currentPage }}
			<button class="demo__action" @click="standalone.prevPage()">prevPage()</button>
			<button class="demo__action" @click="standalone.nextPage()">nextPage()</button>
			<span class="demo__muted">{{ standaloneLog }}</span>
		</p>
		<div class="demo__thumbs" aria-label="Thumbnails from createThumbnailUrl()">
			<figure v-for="t in thumbs" :key="t.url" class="demo__thumb" @click="standalone.goToPage(t.pageNumber)">
				<img :src="t.url" :width="t.width" :height="t.height" :alt="`Page ${t.pageNumber}`" />
				<figcaption>{{ t.pageNumber }} · {{ t.width }}×{{ t.height }}</figcaption>
			</figure>
		</div>
		<h2>Event log</h2>
		<ul class="demo__log">
			<li v-for="(line, i) in log" :key="i">{{ line }}</li>
		</ul>
	</main>
</template>

<style>
.demo__json {
	max-height: 220px;
	overflow: auto;
	padding: 10px;
	background: #fff;
	border: 1px solid #dde;
	border-radius: 6px;
	font-size: 12px;
}

body {
	margin: 0;
	font-family: system-ui, sans-serif;
	background: #f6f7f9;
}

.demo {
	max-width: 1200px;
	margin: 0 auto;
	padding: 16px;
}

.demo__controls {
	display: flex;
	flex-wrap: wrap;
	gap: 8px 24px;
	margin-bottom: 12px;
}

.demo__row {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
}

.demo__controls button {
	padding: 6px 12px;
	border: 1px solid #ccd;
	border-radius: 6px;
	background: #fff;
	cursor: pointer;
}

.demo__row button.active {
	background: #2563eb;
	color: #fff;
	border-color: #2563eb;
}

/* The viewer fills its parent, so we give the parent a height. */
.demo__viewer {
	height: 78vh;
}

.demo__file {
	padding: 1px 6px;
	font-size: 13px;
	border: 1px dashed #94a3b8;
	border-radius: 4px;
	cursor: pointer;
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
.demo__action {
	padding: 6px 12px;
	border: 1px solid #ccd;
	border-radius: 6px;
	background: #fff;
	font: inherit;
	cursor: pointer;
}

.demo__note {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
}

.demo__muted {
	color: #667;
	font-family: ui-monospace, monospace;
	font-size: 13px;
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
	border: 1px solid #dde;
	background: #fff;
}

.demo__thumb figcaption {
	color: #667;
	font-size: 12px;
}

.demo__log {
	font-family: ui-monospace, monospace;
	font-size: 13px;
	padding-left: 18px;
}
</style>
