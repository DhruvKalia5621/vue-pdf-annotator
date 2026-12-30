---
description: "Most apps don't need this page: with Vite the PDF.js worker works by itself. When and how to use your own worker file."
---

# The PDF.js worker

**Most apps don't need this page.** With Vite, the worker works by itself.

## What it is

This library reads PDFs with PDF.js. PDF.js does the heavy work in the background, in a separate file called the **worker**, so that your page does not freeze.

Your build tool finds this file in the installed `pdfjs-dist` package and adds it to your app, with the right version. There is [one exception](#your-app-has-its-own-pdfjs-dist).

## When to use your own file

| Your situation | Do you need it? |
| --- | --- |
| A normal app made with Vite | No |
| An Angular app | Yes: see [In Angular](/guide/headless-show-pages#in-angular) |
| Strict security rules (CSP) that allow files from your own site, such as `default-src 'self'` | No |
| Your build tool does not add the worker file to your app | Yes |
| The file must come from a folder or a server you choose | Yes |

## Use your own file

**1. Copy the file** into your app's `public` folder:

```bash
cp node_modules/pdfjs-dist/build/pdf.worker.min.mjs public/
```

**2. Tell the library where it is,** once, before the first PDF opens. For example in `main.js`:

```js
import { configurePdfWorker } from 'vue-pdf-annotator'

configurePdfWorker({ workerSrc: '/pdf.worker.min.mjs' })
```

There are two other ways to set it:

| Where | How |
| --- | --- |
| In the viewer | `<PdfAnnotatorViewer src="/my-file.pdf" worker-src="/pdf.worker.min.mjs" />` |
| With an instance | `createPdfAnnotator({ src: '/my-file.pdf', workerSrc: '/pdf.worker.min.mjs' })` |

`annotator.setWorkerSrc(url)` changes it later, and opens the current PDF again. Changing the `worker-src` prop does the same.

::: warning One setting for the whole page
All viewers on a page share the worker setting. If two of them ask for different files, the last one wins. After you set your own file, an empty value does **not** bring the default file back; reloading the page does.
:::

## The version must match

The worker must have exactly the same version as the PDF.js inside the library. This shows which one you need:

```js
import { pdfjsVersion } from 'vue-pdf-annotator'

console.log(pdfjsVersion)
```

**Copy the file again each time you update the library.**

## Your app has its own `pdfjs-dist` {#your-app-has-its-own-pdfjs-dist}

This is rare. If your app also installs `pdfjs-dist` itself, with **another version**, PDFs may not open while you develop: Vite picks your app's worker file instead of ours, and you see the error code `worker-mismatch`.

Add this to your app's `vite.config.js`, and start Vite again:

```js
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  optimizeDeps: { exclude: ['vue-pdf-annotator'] },
})
```

If you copy the worker file yourself, check that you copy the one with the version from `pdfjsVersion`.

## A file on another domain

This works, if that server lets your site read the file. It must send this header:

```
Access-Control-Allow-Origin: *
```

With strict security rules (CSP), a worker from another domain is blocked unless you allow it. Using a file on your own site is simpler.

## When something goes wrong

| What you see | Why | What to do |
| --- | --- | --- |
| The error code `worker-mismatch` | The file has another version | If you set your own file, copy the right one: the message says which version you need. If not, see [your app has its own `pdfjs-dist`](#your-app-has-its-own-pdfjs-dist) |
| The error code `load-failed`, and "Setting up fake worker" in the browser console | The file was not found, or it was blocked | Check the address, and open it in your browser: you should see code, not a page of your app |

After `load-failed` because of the worker, **reload the page** when you have fixed the address. Until then, PDF.js keeps failing, also with the right file.
