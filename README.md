# vue-pdf-annotator

A Vue 3 library for viewing PDFs and (in later phases) drawing proofing annotations on them.

It will offer two ways to use it:

1. **Built-in component** – `<PdfAnnotatorViewer>`: a complete viewer with its own UI. *(This is what the current UI work builds.)*
2. **Headless API** – methods, events and composables so developers can build their *own* UI. *(Later phases. The built-in component is built on the same core, so both stay in sync.)*

> **Status: Phase 1 (viewer) + built-in UI shell.**
> Works: load a PDF, continuous scrolling, thumbnails, outline, page jump, zoom (including fit width / fit page), themes, loading and error states.
> **Not implemented yet** (shown disabled or empty, never faked): drawing tools, `v-model:annotations`, `setTool`, undo/redo, export, `enable-range`, npm packaging.

---

## 1. Run it

Requires Node 20 or newer.

```bash
npm install
npm run dev                # open the URL Vite prints (usually http://localhost:5173)
npm run build:playground   # optional: checks that everything compiles
```

The playground lets you switch the file (valid / missing / invalid), switch the theme (light / dark / amber), and shows every emitted event in a log. It also demonstrates the `header-actions` slot (a "Save" button of your own).

### Test checklist

1. The 5-page sample opens, fitted to the width of the viewer. Page 4 is landscape on purpose.
2. Scroll: the toolbar page number follows you, and the matching thumbnail is highlighted in the left panel.
3. Click a thumbnail, an outline entry (Outline tab), or the ▲ ▼ buttons: the view jumps to that page.
4. Type a page number in the toolbar box and press Enter. A number that is too big is corrected to the last page.
5. Zoom with − / + and with the dropdown (Fit width, Fit page, 50%…300%). Your reading position stays steady.
6. Resize the browser: with "Fit width" the pages follow the viewer's width. Make the viewer narrow: the side panels float over the pages.
7. Switch theme. Toggle both side panels with the buttons in the header.
8. Click "Missing file" and "Invalid PDF": a red message appears. Click "Valid PDF": it recovers.
9. Tool buttons other than the arrow are disabled on purpose ("coming soon").

---

## 2. Folder structure

```text
vue-pdf-annotator/
├── package.json              Dependencies and scripts
├── vite.config.js            Dev server setup (root = playground, alias to src)
├── public/
│   ├── sample.pdf            5-page test PDF with an outline
│   └── not-a-pdf.pdf         Fake PDF used to test the error message
├── playground/               A normal Vue app that USES the library
│   ├── index.html · main.js · App.vue
└── src/                      THE LIBRARY
    ├── index.js              Public entry point (what users import)
    ├── style.css             All styles + the three themes
    ├── constants.js          Zoom limits, presets, thumbnail width, themes
    ├── tools.js              List of toolbar tools (data, not UI)
    ├── components/           UI (Vue)
    │   ├── PdfAnnotatorViewer.vue        The public component: connects everything
    │   ├── PdfHeader.vue             Title, panel toggles, slot for your buttons
    │   ├── PdfToolbar.vue            Page box, zoom dropdown, tool buttons
    │   ├── PdfSidebar.vue            Left panel with Pages / Outline tabs
    │   │   ├── PdfThumbnailList.vue      All thumbnails
    │   │   │   └── PdfThumbnail.vue          One thumbnail
    │   │   └── PdfOutlineItem.vue        One outline row (calls itself for children)
    │   ├── PdfScrollView.vue         Scrolling area that stacks all pages
    │   │   └── PdfPage.vue               One page on a <canvas> (+ overlay slot)
    │   ├── PdfAnnotationsPanel.vue   Right panel (empty state for now)
    │   └── PdfIcon.vue               Built-in icon set (no icon dependency)
    ├── composables/          Reusable logic with reactive state (Vue)
    │   ├── usePdfDocument.js     Loading life-cycle: loading / loaded / error / cleanup
    │   ├── usePageBaseSize.js    Size of page 1 (for fit zoom and placeholders)
    │   ├── usePagination.js      Current page number
    │   ├── useZoom.js            Zoom number or fit mode -> final scale
    │   ├── useOutline.js         Loads the table of contents
    │   ├── useInView.js          "Is this element near the visible area?"
    │   └── usePageCanvas.js      Draw / cancel / free one page (shared by page + thumbnail)
    ├── pdf/                  PDF.js code (plain JavaScript, no Vue)
    │   ├── pdfWorker.js          Tells PDF.js where its worker file is
    │   ├── pdfLoader.js          Opens a PDF + friendly error messages
    │   ├── pdfRenderer.js        Draws a page onto a canvas
    │   └── pdfOutline.js         Reads the outline and resolves page numbers
    └── utils/
        ├── clamp.js              Keeps a number between a min and max
        └── scroll.js             Scrolls one container only (never the whole web page)
```

### The idea behind the structure

Four layers. A layer only talks to the layer below it.

```mermaid
flowchart TB
    A["Components (src/components)<br/>What the user sees and clicks"]
    B["Composables (src/composables)<br/>Reactive state + logic"]
    C["PDF layer (src/pdf)<br/>Plain JS around PDF.js"]
    D["pdfjs-dist<br/>Third-party PDF engine"]
    A --> B --> C --> D
```

Why this is good:

- **Components that only show things** (`PdfToolbar`, `PdfHeader`, `PdfAnnotationsPanel`) get data through props and report clicks through events. They contain no PDF logic.
- **Composables hold the logic**, so the same logic can later power the headless API.
- **`src/pdf` has no Vue in it**, so it is easy to test and to swap.
- **One drawing routine** (`usePageCanvas`) serves both big pages and thumbnails, so there is no duplicated render / cancel / cleanup code.

---

## 3. The whole flow

### 3.1 Flow chart: opening a PDF

```mermaid
flowchart TD
    S([App starts]) --> M["playground/main.js<br/>createApp(App).mount"]
    M --> APP["App.vue renders<br/>PdfAnnotatorViewer with src, theme, title"]
    APP --> V["PdfAnnotatorViewer setup runs"]
    V --> U["usePdfDocument(src)<br/>watch src, immediate"]
    V --> B["usePageBaseSize(pdfDocument)"]
    V --> P["usePagination(totalPages)"]
    V --> Z["useZoom(initialZoom, viewportSize, baseSize)"]
    U --> L["load(url): isLoading = true"]
    L --> W["pdfLoader.loadPdf(url)<br/>configurePdfWorker, getDocument"]
    W --> OK{"PDF opened?"}
    OK -- "No" --> ERR["describeLoadError<br/>errorMessage shown<br/>emit error"]
    OK -- "Yes" --> DOC["pdfDocument + totalPages set<br/>emit document-loaded"]
    DOC --> BS["usePageBaseSize reads page 1 size"]
    DOC --> PG["usePagination: currentPage = initialPage"]
    DOC --> OL["useOutline loads the table of contents"]
    BS --> SV["PdfScrollView mounts"]
    SV --> RO["ResizeObserver measures the visible area<br/>emit resize"]
    RO --> SC["useZoom computes scale<br/>fit-width = width / page width"]
    SC --> PAGES["One PdfPage per page, each with its final size"]
    PAGES --> IO{"useInView: page near<br/>the visible area?"}
    IO -- "Yes" --> R["usePageCanvas: getPage, renderPageToCanvas"]
    IO -- "No" --> F["Stay blank / free memory"]
    R --> SHOW(["User sees pages"])
    DOC --> TH["Sidebar thumbnails use the same<br/>usePageCanvas + useInView"]
```

### 3.2 Flow chart: what happens when the user interacts

```mermaid
flowchart TD
    U{"User action"} -- "Scrolls" --> A1["PdfScrollView: onScroll, once per frame<br/>find page at the reading line"]
    A1 --> A2["emit page-visible"] --> A3["goToPage: currentPage changes"]
    A3 --> A4["Toolbar number + highlighted thumbnail update<br/>emit page-change"]

    U -- "Clicks thumbnail, outline entry,<br/>arrows or types a page number" --> B1["PdfAnnotatorViewer.jumpToPage"]
    B1 --> B2["goToPage clamps the number"] --> B3["scrollView.scrollToPage<br/>sets scrollTop"]

    U -- "Changes zoom" --> C1["useZoom.setZoom / zoomIn / zoomOut"]
    C1 --> C2["scale changes"] --> C3["Scroll view remembers page + position<br/>pages get their new size, position restored"]
    C3 --> C4["usePageCanvas cancels old renders<br/>and draws visible pages again"]

    U -- "Clicks a tool" --> D1["selectTool: only available tools<br/>can become active"] --> D2["emit tool-change"]
```

### 3.3 The same flow in plain words

**Step 1 – The app starts** (`playground/main.js`)
Vue creates the app from `App.vue` and mounts it.

**Step 2 – `App.vue` shows the viewer**
It writes `<PdfAnnotatorViewer :src="..." theme="..." title="..." />`. A real user of your npm package writes exactly this.

**Step 3 – `PdfAnnotatorViewer.vue` runs its `<script setup>`**
It is the "conductor". It creates, in order:
1. `usePdfDocument(src)` – starts loading the PDF.
2. `usePageBaseSize` – will find the size of page 1.
3. `usePagination` – "which page am I on?".
4. `useZoom` – turns "Fit width" or "125%" into a real number.

**Step 4 – The PDF loads**
`usePdfDocument` watches `src`. `load()` throws away any old document, then calls `loadPdf()` (`pdf/pdfLoader.js`), which sets up the worker (`pdfWorker.js`) and calls PDF.js. On success it stores the document and the page count and emits `document-loaded`. On failure `describeLoadError()` produces a readable message and `error` is emitted.

**Step 5 – Prepare the layout**
`usePageBaseSize` reads page 1's size. While that happens the viewer shows "Loading PDF…". Then `PdfScrollView` appears.

**Step 6 – Measure and fit**
`PdfScrollView` uses a `ResizeObserver` to measure the visible area and reports it up. `useZoom` combines it with page 1's size: *fit width = visible width ÷ page width*. Only after this are the pages created, so the first draw already uses the right zoom.

**Step 7 – Pages take their space, but draw only when needed**
Every `PdfPage` gets its final box size at once (from `usePageCanvas`), so the scrollbar is correct. `useInView` (a browser `IntersectionObserver`) says whether the page is within ~800px of the visible area. Only those pages are drawn; pages scrolled far away are cleared to free memory. A 300-page PDF therefore only ever draws a few pages.

**Step 8 – Drawing one page** (`usePageCanvas` → `pdfRenderer.js`)
`getPage(n)` asks PDF.js for the page, `renderPageToCanvas()` sizes the canvas (sharper on Retina screens) and renders. If zoom changes mid-draw, the old render is cancelled so it cannot overwrite the new one.

**Step 9 – Thumbnails and outline**
Thumbnails reuse `usePageCanvas` with a fixed width. The Outline tab uses `useOutline` → `pdfOutline.js`, which converts PDF destinations into plain page numbers.

**Step 10 – The user moves around**
- *Scrolling:* once per animation frame the scroll view finds the page at a "reading line" 30% down from the top and reports it. `currentPage` updates, so the toolbar and the highlighted thumbnail follow.
- *Jumping* (thumbnail, outline, arrows, page box): `jumpToPage()` clamps the number and calls `scrollToPage()`.
- *Zooming:* the scroll view remembers "page N, X% down", the pages resize, then it scrolls back to the same spot.
- *Tools:* `selectTool()` accepts only tools marked `available` in `src/tools.js`.

**Step 11 – Cleanup**
When the viewer is removed or `src` changes: renders are cancelled, page memory is released (`page.cleanup()`), observers are disconnected, and the loading task is destroyed to free the worker.

---

## 4. Key ideas explained simply

| Idea | Plain explanation |
| --- | --- |
| **Composable** | A function that holds reactive state and logic, so components stay small and logic is reusable. |
| **`shallowRef`** | Like `ref`, but Vue does not wrap the stored object. Needed because Vue's wrapper (a Proxy) can break PDF.js objects. |
| **Props down, events up** | A parent gives data to a child with props; the child talks back with events. |
| **Lazy rendering** | Only pages near the screen are drawn (`IntersectionObserver`). This keeps big PDFs fast and memory low. |
| **provide / inject** | The scroll view "provides" its scrollable element, and every page / thumbnail below "injects" it, without passing it through every component in between. |
| **Fit width / Fit page** | Zoom is calculated from the viewer size, so it follows window resizes. |
| **Render cancellation** | If zoom changes while a page is drawing, the old drawing is cancelled. |
| **Load counter** | Every load has a number; a slow, outdated load that finishes late is ignored. |
| **Slot overlay** | `PdfPage` has an empty layer exactly on top of the canvas. In Phase 2 the SVG annotation layer goes there. |
| **`tools.js` as data** | The toolbar loops over a list. Enabling a tool later = flipping `available` to `true`. |

---

## 5. Public API (current)

```vue
<script setup>
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
</script>

<template>
  <PdfAnnotatorViewer
    src="/sample.pdf"
    title="My document"
    theme="amber"
    :initial-page="1"
    initial-zoom="fit-width"
    :layout-style="{ height: '100%' }"
    @document-loaded="({ totalPages }) => console.log(totalPages)"
    @page-change="(page) => console.log(page)"
    @error="({ message }) => console.log(message)"
  >
    <template #header-actions>
      <button @click="save">Save</button>
    </template>
  </PdfAnnotatorViewer>
</template>
```

> The `'vue-pdf-annotator'` name works in the playground through an alias in `vite.config.js`. It will work in other projects after Phase 5 (packaging).

### Props

| Prop | Type | Default | Meaning |
| --- | --- | --- | --- |
| `src` | `String` | `''` | URL of the PDF. Changing it loads the new file. |
| `title` | `String` | `''` | Text in the header. |
| `theme` | `'light' \| 'dark' \| 'amber'` | `'light'` | Color theme. |
| `initialPage` | `Number` | `1` | Page shown first (corrected into range). |
| `initialZoom` | `Number \| 'fit-width' \| 'fit-page'` | `'fit-width'` | Starting zoom (1 = 100%, limited to 0.25–4). |
| `defaultShowSidebar` | `Boolean` | `true` | Left panel (thumbnails / outline) starts open. |
| `defaultShowAnnotationsSidebar` | `Boolean` | `true` | Right panel starts open. |
| `layoutStyle` | `Object` | `{}` | Extra inline styles for the outer box. |

### Events

| Event | Payload | When |
| --- | --- | --- |
| `document-loaded` | `{ totalPages }` | The PDF opened successfully. |
| `page-change` | `pageNumber` | The page being read changed (scroll or jump). |
| `tool-change` | `toolId` | The active tool changed. |
| `error` | `{ message, error }` | Load failed or a page could not be drawn. |

### Slots

| Slot | Meaning |
| --- | --- |
| `header-actions` | Your own buttons, shown on the right of the header. |

### Styling

Pick a `theme`, or override CSS variables on `.pdfpv`: `--pdfpv-bg`, `--pdfpv-surface`, `--pdfpv-surface-2`, `--pdfpv-border`, `--pdfpv-text`, `--pdfpv-muted`, `--pdfpv-accent`, `--pdfpv-accent-contrast`, `--pdfpv-accent-soft`, `--pdfpv-error`. The viewer fills the height of its parent, so give the parent a height. Panels become floating overlays when the *viewer* is narrower than 760px.

---

## 6. Roadmap

| Phase | Goal | Status |
| --- | --- | --- |
| 1 | Working PDF viewer | **Done** |
| UI | Header, thumbnails, outline, toolbar, annotations panel, themes | **Done (this version)** |
| 2 | SVG overlay + rectangle and ellipse drawing | Next |
| 3 | Select, move, resize, delete, `v-model:annotations`, events | Planned |
| 4 | Public methods (`setTool`, `undo`, `redo`, `exportAnnotations`, ...) and the headless API | Planned |
| 5 | Vite library mode, `exports` map, npm publishing | Planned |
| 6 | Freehand, comments, highlights, PDF export, tests | Planned |
| Later | `enable-range` (loading a PDF in byte-range chunks), `user`, `locale`, `initial-annotations`, `save` event | To discuss |

### Known limits

- Pages with a different size than page 1 get a placeholder of page 1's size until they are first drawn, so the scrollbar can shift slightly in mixed-size documents.
- A page is cleared and redrawn on every zoom step (a brief flash is possible).
- Password-protected PDFs show a message but cannot be opened.
- Text search and text selection are not implemented.
- Worker setup uses Vite's `?url` import. It will be revisited for the npm build in Phase 5.
