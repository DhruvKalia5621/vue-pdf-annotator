# Changelog

What changed in each version of vue-pdf-annotator. The newest version is at the top.

## 0.1.0 (2026-12-31)

The first release.

**Four ways to use it.** All four share one core and save annotations in the same format, so you can change your mind later.

- **Full viewer:** `<PdfAnnotatorViewer>`, a complete viewer in one component
- **Viewer + slots:** the same viewer, with your own parts in it
- **Building blocks:** pages, toolbar, thumbnails and lists as separate parts
- **Headless:** `createPdfAnnotator()` gives the state, methods and events; `mountPages()` shows the pages in any element, and `renderPage()` one page

**What people can do**

- Mark text: highlight, underline, strike out
- Correct text: say what to replace, or what to insert between two words
- Draw and write: rectangles, ellipses, arrows, freehand lines, text boxes, comments
- Comment: reply on any annotation, edit their own replies, mark as resolved
- Finish a review: go to the next open comment, see one person's comments, follow the Activity tab, play the review back with Replay, and copy, print or save a summary as CSV
- Find in the PDF with Ctrl+F: every match is marked on the pages and next to the scrollbar
- See every annotation as a mark next to the scrollbar
- Undo and redo

**For developers**

- Annotations are plain JSON, and you save them where you like: the library does not send them anywhere
- `v-model:annotations`, events, and hooks that can check, change or stop a change before it happens
- Read-only mode, protected PDFs, and large PDFs downloaded in parts
- Three themes (light, dark and amber) and four page layouts
- TypeScript types

**Needs:** Vue 3.4 or newer. PDF.js (`pdfjs-dist` 6) is installed with it. Tested with Vite 6, 7 and 8.

**Known limits:** only Chrome is tested, not yet Firefox, Safari or touch screens. Annotations are stored separately, not inside the PDF file. Server-side rendering, such as Nuxt, is not supported yet. Thousands of annotations on one PDF are slow.

More: the [guides and live demos](https://vue-pdf-annotator.netlify.app) and the [full API](https://vue-pdf-annotator.netlify.app/api).
