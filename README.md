# vue-pdf-annotator

Show PDFs in your Vue 3 app, and let people mark them up: highlight, correct, draw and comment.

**Guides and live demos:** [vue-pdf-annotator.netlify.app](https://vue-pdf-annotator.netlify.app)

![The viewer: a brochure with a highlight, a spelling correction and comment pins, with comment badges in the margin. Page thumbnails on the left; on the right the comments, each with a bar in the colour of its mark.](https://raw.githubusercontent.com/DhruvKalia5621/vue-pdf-annotator/main/docs/images/viewer.png)

- **You choose how much to build.** Use the ready-made viewer, or go fully headless and make your own design.
- **You decide where the annotations go.** They are plain JSON, and the library does not send them anywhere.
- **You stay in control.** Your code can check, change or stop each change before it happens.

> **Not published yet.** The package is not on npm yet. Until then, [try it](#try-it) on the website or from this repository.

## Install

```bash
npm install vue-pdf-annotator
```

You need Vue 3.4 or newer.

## Quick start

```vue
<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotations = ref([]) // plain JSON: save it anywhere
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer
      v-model:annotations="annotations"
      src="/my-file.pdf"
      :user="{ id: '7', name: 'Ana' }"
    />
  </div>
</template>
```

Put `my-file.pdf` in your app's `public` folder. The viewer fills the element around it, so give that element a height. Without one, the viewer fills the rest of the window.

## Four ways to use it

| | You get | Good for |
| --- | --- | --- |
| **Full viewer** | A complete viewer in one component | A working viewer quickly |
| **Viewer + slots** | The same viewer, with your own parts in it | Your own toolbar, panel or message |
| **Building blocks** | Pages, toolbar, thumbnails and lists as separate parts | Your own layout |
| **Headless** | State, methods and events, and the pages in any element with `mountPages()`, or one page with `renderPage()` | Your own design, also without Vue templates |

All four share one core and save annotations in the same format, so you can change your mind later.

## What is included

- **Mark text:** highlight, underline, strike out
- **Correct text:** say what to replace, or what to insert between two words
- **Draw and write:** rectangles, ellipses, arrows, freehand lines, text boxes, comments
- **Comments with replies:** answer on any annotation, edit your own replies, mark as resolved. Show only the comments if you like.
- **The end of a review:** arrows (or N) go to the next open comment, a People button shows one person's comments, an Activity tab lists what happened day by day, a Replay button plays the review back step by step, and a summary of every comment and text change can be copied, printed or saved as CSV.
- **Marks on the scrollbar:** a line next to the scrollbar for each annotation, so you see where they are in a long PDF. A click goes there.
- **Find in the PDF:** a Find button and Ctrl+F. Every match is marked on the pages and next to the scrollbar. A click on a found word offers Highlight, Underline and the other text marks.
- **Undo and redo**, read-only mode, events, and hooks that run before a change
- **Protected PDFs**, and large PDFs downloaded in parts
- **Three themes and four page layouts**
- **TypeScript types**

## Known limits

- Only Chrome is tested. Firefox, Safari and touch screens are not tested yet.
- Annotations are stored separately, not inside the PDF file.
- `mountPages()` is tested in plain JavaScript, React 19 and Angular 21, not yet in other frameworks. The `vue` package must be installed.
- Server-side rendering, such as Nuxt, is not supported yet.
- Thousands of annotations on one PDF are slow.

Read-only mode only changes the interface. Your server must check who may change what.

## Documentation

- [Guides and live demos](https://vue-pdf-annotator.netlify.app)
- [Full API](https://vue-pdf-annotator.netlify.app/api)

## Try it

Open the [live demos](https://vue-pdf-annotator.netlify.app/demo/full-viewer) on the website. You can also open a PDF of your own there: it stays in your browser.

Or download [this repository](https://github.com/DhruvKalia5621/vue-pdf-annotator), open a terminal in its folder, and run:

```bash
npm install
npm run docs:dev
```

Open the address it shows. The website, with all its demos, then runs on your computer.

## Work on the library

You need Node 22.12 or newer. The browser tests also need Google Chrome.

| Command | What it does |
| --- | --- |
| `npm run dev` | Opens the playground |
| `npm run test:unit` | Quick tests, a few seconds |
| `npm test` | All tests, about 20 minutes |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Builds the library into `dist/` |

More about the tests: [tests/README.md](https://github.com/DhruvKalia5621/vue-pdf-annotator/blob/main/tests/README.md).

## License

[MIT](https://github.com/DhruvKalia5621/vue-pdf-annotator/blob/main/LICENSE)

Built on [PDF.js](https://mozilla.github.io/pdf.js/) and [Vue](https://vuejs.org/).
