---
name: add-viewer
description: "Add a working vue-pdf-annotator PDF viewer to this Vue 3 app, in one of its four ways (full viewer, viewer with slots, building blocks or headless), with the styles, a height and the saving of the annotations. Runs only when the user types it."
argument-hint: "[full-viewer | slots | building-blocks | headless]"
disable-model-invocation: true
---

# Add a PDF viewer with vue-pdf-annotator

First read `${CLAUDE_PLUGIN_ROOT}/skills/vue-pdf-annotator/SKILL.md`, and follow it: it has the examples, what people often get wrong and the known limits.

**The way to use:** $ARGUMENTS

If no way is named on the line above, ask the user which of the four ways they want, in one line each:

1. **Full viewer:** a complete viewer in one component. The quickest; choose it when unsure.
2. **Viewer + slots:** the same viewer, with some parts of their own, such as the toolbar.
3. **Building blocks:** our parts in their own layout.
4. **Headless:** their own design; only the pages come from the library.

## Steps

1. **Look at the app first.** Read `package.json`: Vue 3.4 or newer? Vite? Which package manager (a `pnpm-lock.yaml`, `yarn.lock` or `package-lock.json`)? If it uses Nuxt or other server-side rendering, stop and tell the user that this is not supported yet.
2. **Install** with the app's package manager, unless `vue-pdf-annotator` is already in `package.json`: `npm install vue-pdf-annotator`, `pnpm add vue-pdf-annotator` or `yarn add vue-pdf-annotator`.
3. **The PDF.** Ask which PDF to show: a file in the app's `public` folder, or a URL. If they have none yet, add a file picker (`<input type="file" accept="application/pdf">`) and pass the chosen `File` as `src`.
4. **Write one component** for the chosen way, for example `src/components/DocumentReview.vue`, following the main skill's example for that way. It must:
   - import `vue-pdf-annotator/style.css`;
   - give the viewer or the pages a height;
   - pass a `user` when the app knows who is signed in;
   - save the annotations. Use the app's own API when it has one. If not, keep them in the browser's storage for now, with a comment that says to save them on the server later.
5. **Show it** where the user wants, for example in `App.vue`. Add to the page; do not remove what is already there.
6. **Check it.** Run the app's type check or build, if it has one, and fix what fails. Then tell the user how to start the app, and what to try: draw a box, reload the page, and the box is still there.
7. **Tell the user** the limits that matter to them: only Chrome is tested so far; annotations are saved apart from the PDF, not inside it; `read-only` only stops the interface, so their server must check who may change what.
