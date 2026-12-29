---
description: "Open a PDF from a link, a file or bytes, show what happens while it loads, and handle passwords and errors in your own code."
---

# Open a PDF

Open a PDF from a link, a file or bytes, and decide what the user sees while it loads.

## A small example

```js
import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { mountPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotator = createPdfAnnotator({ src: '/my-file.pdf' })
mountPages(annotator, { container: document.querySelector('#pages') })

annotator.on('document-loaded', ({ totalPages }) => console.log(`${totalPages} pages`))
```

The pages show "Loading", the error message and the password box by themselves. Use [parts](/guide/headless-parts) for your own. The rest of this page is for an interface **outside** the pages.

## What you can open

```js
annotator.load('/my-file.pdf') // a link
annotator.load(file) // a File from <input type="file">
annotator.load(bytes) // a Uint8Array or ArrayBuffer
annotator.load({ url: '/api/files/42', httpHeaders: { Authorization: 'Bearer …' } }) // with a login
annotator.load('') // close the PDF
```

`load()` gives you a Promise: `true` when the PDF has opened, `false` when it has not.

## Open the next PDF

Give the new PDF its own annotations. Use `[]` when it has none:

```js
const opened = await annotator.load('/second.pdf', { annotations: savedList })
```

::: warning Without a list, the old annotations stay
`load('/second.pdf')` keeps the annotations of the first PDF. All cases are in [Open another PDF](/guide/opening-pdfs#open-another-pdf).
:::

## What the state tells you

| State | Meaning |
| --- | --- |
| `isLoading` | The PDF is being opened |
| `isReady` | It is open and measured. This comes just after `document-loaded` |
| `totalPages` | The number of pages. `0` when no PDF is open |
| `src` | The link or file name, to show on the screen |
| `errorMessage` | Why it did not open, or `''` |
| `passwordPrompt` | `'required'` or `'incorrect'` while a password is needed, otherwise `null` |
| `passwordCancelled` | `true` after `cancelPassword()` |

## Password

The pages ask for it. Do you want to ask somewhere else? A protected PDF waits until you give the password. In Vue, for example:

```vue
<script setup>
import { ref } from 'vue'
import { createPdfAnnotator } from 'vue-pdf-annotator/core'

const annotator = createPdfAnnotator({ src: '/locked.pdf' })
const state = annotator.state
const password = ref('')
</script>

<template>
  <form v-if="state.passwordPrompt" @submit.prevent="annotator.submitPassword(password)">
    <p v-if="state.passwordPrompt === 'incorrect'">That password is wrong.</p>
    <input v-model="password" type="password" />
    <button>Open</button>
    <button type="button" @click="annotator.cancelPassword()">Cancel</button>
  </form>
  <button v-if="state.passwordCancelled" @click="annotator.retryPassword()">Enter password</button>
</template>
```

| Method | What it does | You get |
| --- | --- | --- |
| `submitPassword(password)` | Tries a password | `true` when the PDF opened |
| `cancelPassword()` | Gives up. The PDF stays closed | `false` when no password was asked |
| `retryPassword()` | Asks again after a cancel | `true` when the PDF opened |

## Errors

Use the `code` to decide what to do. The `message` may change in a later version, the code does not.

```js
annotator.on('error', ({ code, message }) => {
  if (code === 'not-found') showMessage('This file does not exist.')
  else if (code === 'password-required') return // not an error: see above
  else showMessage(message)
})
```

| Code | When |
| --- | --- |
| `not-found` | The file does not exist |
| `access-denied` | The user may not read it |
| `network-error` | No connection, or the other website does not allow it (CORS) |
| `invalid-pdf` | Not a PDF, or damaged |
| `file-unreadable` | The browser could not read the chosen file |
| `password-required`, `password-incorrect` | It waits for a password |
| `worker-mismatch` | See [The PDF.js worker](/guide/pdf-worker) |
| `invalid-options` | You gave something that can't be opened, or a wrong list |
| `load-failed` | Another reason |

## Good to know

- The PDF starts to open just **after** your code has run, so you can add your listeners right below `createPdfAnnotator()`.
- Your bytes are copied. You can still save or upload them afterwards.
- Opening a PDF clears the undo steps.
