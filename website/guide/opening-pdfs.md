# Opening PDFs

You open PDFs the same way in all four ways of using the library. In the viewer you set `src`. With an instance you give `src` at the start, and call `load()` to open another PDF.

## What you can open

| You have | Pass it as |
| --- | --- |
| A URL | `'/my-file.pdf'` or `'https://example.com/file.pdf'` |
| A file the user picked | The `File` itself |
| Bytes | A `Uint8Array` or `ArrayBuffer` |
| A URL that needs a login | `{ url, httpHeaders, withCredentials }` |
| Nothing yet | `''` |

## From a URL

```vue
<PdfAnnotatorViewer src="/my-file.pdf" />
```

In a Vite app, `/my-file.pdf` is a file in the `public` folder.

If the PDF is on another website, that website must allow yours to read it (this is called CORS). If it doesn't, you get a `network-error`.

## From the user's computer

```vue
<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const file = ref('')
</script>

<template>
  <input type="file" accept="application/pdf" @change="file = $event.target.files[0]" />
  <div style="height: 700px">
    <PdfAnnotatorViewer :src="file" />
  </div>
</template>
```

The file is opened in the browser. The library does not upload it.

## From your server, with a login

```js
const src = {
  url: '/api/files/42',
  httpHeaders: { Authorization: `Bearer ${token}` },
}
```

```vue
<PdfAnnotatorViewer :src="src" />
```

Add `withCredentials: true` to send cookies to another domain.

## Open another PDF

::: warning The annotations stay
Opening another PDF does **not** remove the annotations of the old one. They would show on the new PDF. Always change the PDF and its annotations **together**.
:::

Load the new annotations first. Then change everything at once, with no `await` in between.

**In the viewer:**

```vue
<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const src = ref('/first.pdf')
const annotations = ref([])

async function openOther() {
  const response = await fetch('/api/second/annotations')
  const list = await response.json()

  // Together:
  src.value = '/second.pdf'
  annotations.value = list
}
</script>

<template>
  <button @click="openOther">Open the second file</button>
  <div style="height: 700px">
    <PdfAnnotatorViewer v-model:annotations="annotations" :src="src" />
  </div>
</template>
```

**With an instance:**

```js
const opening = annotator.load('/second.pdf')
annotator.setAnnotations(list) // right away, not after the await
const opened = await opening // true when the PDF opened
```

If the new PDF has no annotations, set an empty list: `[]`.

**Why they are not removed for you:** if your app saves every change, removing them could save an empty list over someone's work. For the same reason, if you save automatically, change the id of the file you save to in the same moment.

Opening another PDF also clears the undo history. To close the PDF, use `annotator.load('')`.

## Protected PDFs

You don't have to do anything: the viewer and `<PdfPages>` ask for the password.

If you know it already:

```vue
<PdfAnnotatorViewer src="/locked.pdf" password="secret" />
```

For a password box of your own, use the `#password-prompt` [slot](/guide/slots#slots-on-the-pages). In a headless app, answer with `submitPassword()`:

```js
annotator.on('error', async ({ code }) => {
  if (code !== 'password-required' && code !== 'password-incorrect') return
  const password = await askTheUser() // your own dialog
  if (password) annotator.submitPassword(password)
  else annotator.cancelPassword()
})
```

## Large PDFs

Normally the first page shows quickly, and the rest of the file downloads in the background. With `load-on-demand`, only the parts that are needed are downloaded:

```vue
<PdfAnnotatorViewer src="/catalogue.pdf" load-on-demand />
```

Your server must support downloading in parts, and send these headers with the PDF:

| Header | Value |
| --- | --- |
| `Accept-Ranges` | `bytes` |
| `Content-Length` | The size of the file |
| `Content-Encoding` | Leave it out: do not compress the PDF |

Without them it still works, but the whole file is downloaded. A page the user jumps to can take a moment on a slow network.

## When something goes wrong

The viewer shows a message. To react in your code, use the `error` event and its `code`:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" @error="({ code, message }) => console.log(code, message)" />
```

| Code | What happened |
| --- | --- |
| `not-found` | There is no file at this address |
| `access-denied` | The server refused (401 or 403) |
| `network-error` | No answer: offline, or blocked by CORS |
| `invalid-pdf` | The file is damaged or not a PDF |
| `password-required` | The PDF is protected and waits for a password |
| `password-incorrect` | The password was wrong |

All codes are in the [API](/api#errors).
