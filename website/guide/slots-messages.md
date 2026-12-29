---
description: "Show your own loading, empty, error and password messages in the place of the pages, in your own words or language."
---

# Loading, errors and passwords

Show your own messages in the place of the pages.

| Slot | When it is shown | What you get |
| --- | --- | --- |
| `#loading` | The PDF is being opened | Nothing |
| `#empty` | There is no PDF | Nothing |
| `#error` | The PDF could not be opened | `message`, `passwordCancelled`, `retryPassword()` |
| `#password-prompt` | The PDF needs a password | `incorrect`, `submit(password)`, `cancel()` |

Only one of them is shown at a time.

## Loading and empty

```vue
<PdfAnnotatorViewer :src="file">
  <template #loading>
    <p>Opening your file…</p>
  </template>
  <template #empty>
    <p>Choose a PDF to begin.</p>
  </template>
</PdfAnnotatorViewer>
```

`#empty` is shown when `file` is `''`.

## Errors

```vue
<template #error="{ message, passwordCancelled, retryPassword }">
  <p>We could not open this file.</p>
  <p>{{ message }}</p>
  <button v-if="passwordCancelled" @click="retryPassword()">Enter the password</button>
</template>
```

| You get | Meaning |
| --- | --- |
| `message` | What went wrong, in English |
| `passwordCancelled` | The user closed the password box |
| `retryPassword()` | Asks for the password again |

Your slot also replaces our button "Enter password". Keep the last line of the example if your PDFs can have a password.

### Your own words for each error

The `error` event has a `code`:

```vue
<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const texts = {
  'not-found': 'This file does not exist.',
  'access-denied': 'You may not open this file.',
  'network-error': 'Please check your connection.',
}
const code = ref('')
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf" @error="(error) => (code = error.code)">
      <template #error="{ message }">
        <p>{{ texts[code] ?? message }}</p>
      </template>
    </PdfAnnotatorViewer>
  </div>
</template>
```

All codes are in [Open a PDF](/guide/headless-open#errors).

## Password

```vue
<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const password = ref('')
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/locked.pdf">
      <template #password-prompt="{ incorrect, submit, cancel }">
        <form @submit.prevent="submit(password)">
          <p>{{ incorrect ? 'That password is wrong. Try again.' : 'This file has a password.' }}</p>
          <input v-model="password" type="password" aria-label="Password" />
          <button>Open</button>
          <button type="button" @click="cancel()">Cancel</button>
        </form>
      </template>
    </PdfAnnotatorViewer>
  </div>
</template>
```

| You get | Meaning |
| --- | --- |
| `incorrect` | The last password was wrong |
| `submit(password)` | Tries a password. `true` when the PDF opened |
| `cancel()` | Gives up. After that, `#error` is shown |

## Good to know

- The header, toolbar and panels stay on the screen.
- `#error` is for a PDF that can't be opened. When a [hook](/guide/events-and-hooks) fails or one page can't be drawn, you only get the `error` event.
- Our own messages are in English. These slots are the way to show another language there.
