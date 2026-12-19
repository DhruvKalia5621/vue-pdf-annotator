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

Give the new PDF and its annotations together, with `load(src, { annotations })`:

```vue
<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const viewer = ref(null)

async function openOther() {
  const response = await fetch('/api/second/annotations')
  const annotations = await response.json() // a list, or [] if there are none

  const opened = await viewer.value.instance.load('/second.pdf', { annotations })
  console.log(opened) // true when the PDF opened
}
</script>

<template>
  <button @click="openOther">Open the second file</button>
  <div style="height: 700px">
    <PdfAnnotatorViewer ref="viewer" src="/first.pdf" />
  </div>
</template>
```

With an instance of your own it is the same: `annotator.load('/second.pdf', { annotations })`.

The list is replaced at the moment the new PDF **has opened**, before its first page is drawn:

| What happens | The annotations |
| --- | --- |
| The PDF opens | The new list replaces the old one |
| The PDF can't be opened, or the password is cancelled | The old list stays. The old PDF is closed |
| The PDF asks for a password | The old list stays until the right password is given |
| You gave `annotations: []` | The new PDF starts without annotations |
| You left `annotations` out | The old list stays, also on the new PDF |
| You gave `undefined`, `null` or something else that is not a list | `load()` is [refused](#when-load-is-refused). Nothing changes |

Opening another PDF also clears the undo history, even when the new PDF can't be opened. A change that is still waiting for a slow [hook](/guide/events-and-hooks) when the list is replaced is dropped, because it was made on the old PDF.

::: warning Without a list, the annotations stay
`load('/second.pdf')` does **not** remove the old annotations. They would show on the new PDF. They are not removed for you because an app that saves every change could then save an empty list over someone's work.
:::

### If your app saves by itself

**`annotations-change` does not fire when `load()` replaces the list,** because nobody changed anything. So an app that saves on this event does not save at that moment.

Use `document-loaded` instead. When it fires, the new list is in place. Do two things there:

1. Change the id of the file you save to.
2. Refresh your own list or counter, if you have one.

```vue
<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const viewer = ref(null)
const count = ref(0)
let fileId = 1 // the file we save to
let nextId = 1 // the file we are opening

async function openFile(id) {
  const response = await fetch(`/api/files/${id}/annotations`)
  const annotations = await response.json()
  nextId = id
  await viewer.value.instance.load(`/files/${id}.pdf`, { annotations })
}

function onLoaded() {
  fileId = nextId // only now: if the PDF fails, we keep saving to the old file
  count.value = viewer.value.instance.state.annotations.length
}

function onChange(list) {
  count.value = list.length
  fetch(`/api/files/${fileId}/annotations`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(list),
  })
}
</script>

<template>
  <button @click="openFile(2)">Open file 2</button>
  {{ count }} annotations
  <div style="height: 700px">
    <PdfAnnotatorViewer
      ref="viewer"
      src="/files/1.pdf"
      @document-loaded="onLoaded"
      @annotations-change="onChange"
    />
  </div>
</template>
```

**With `v-model:annotations`,** your list does get the new annotations, right after `document-loaded`. If you save with a `watch` on that list, it runs. With the id changed in `document-loaded`, as above, it saves the new list under the new file.

**If you save with a delay,** remember the file id together with the list. Don't read the id when the delay ends: another file may be open by then.

### When load() is refused

When `annotations` is there but is not a usable list, `load()` does nothing: the PDF, the annotations, the selection and the undo history stay. This protects you when a request fails and you have no list. It is also refused when the list has items but none of them can be read.

You see it in three places:

| Where | What you get |
| --- | --- |
| The result of `load()` | `false` |
| The `error` event | `code: 'invalid-options'`, and a `message` that says what is wrong |
| The browser console | The same message |

```js
annotator.on('error', ({ code, message }) => {
  if (code === 'invalid-options') console.log(message)
})

const opened = await annotator.load('/second.pdf', { annotations: undefined }) // false
```

The viewer shows nothing to the user, and `state.errorMessage` does not change, because the current PDF is still fine.

`invalid-options` also comes when the **PDF itself** is something unusable, such as a number. Then the current PDF is closed, and `state.errorMessage` does say why.

### With props

You can also change `src` and `v-model:annotations` in the same moment, with no `await` in between:

```js
src.value = '/second.pdf'
annotations.value = list
```

Here your app replaces its own list at once. If the PDF then can't be opened, the old list is gone unless you kept it. `load()` is safer.

## Close the PDF

```js
annotator.load('', { annotations: [] }) // close the PDF and remove the annotations
annotator.load('') // close the PDF, keep the annotations
```

The first one closes the PDF, then empties the list and the undo history. Your saved files are not touched:

- `annotations-change` does not fire, and `document-loaded` does not fire either, because no PDF opened. Refresh your own list or counter after `await annotator.load(...)`.
- The result is `false`, because no PDF is open. This is not an error.
- If you save with a `watch` on `v-model:annotations`, it runs with the empty list. Clear your file id **before** you close, and don't save without an id:

```js
fileId = null
await annotator.load('', { annotations: [] })
```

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
