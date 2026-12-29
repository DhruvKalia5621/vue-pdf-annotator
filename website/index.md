---
layout: page
sidebar: false
title: PDF viewer and annotations for Vue 3
description: "Show PDFs in your Vue 3 app and let people mark them up and comment on them, with a ready-made viewer, slots, building blocks or headless."
---

<HomePage>
<template #hero-code>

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
      src="/brochure.pdf"
      :user="{ id: '7', name: 'Ana' }"
    />
  </div>
</template>
```

</template>
<template #ways-code>

::: code-group

```vue [Full viewer]
<script setup>
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer
      src="/my-file.pdf"
      title="My document"
      theme="dark"
      layout-mode="facing"
      @annotation-created="(annotation) => console.log(annotation)"
    />
  </div>
</template>
```

```vue [Viewer + slots]
<script setup>
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf">
      <!-- Your toolbar, in place of ours -->
      <template #toolbar="{ annotator, state }">
        <button @click="annotator.setTool('rectangle')">Box</button>
        <button @click="annotator.setTool('comment')">Comment</button>
        Page {{ state.currentPage }} of {{ state.totalPages }}
      </template>
    </PdfAnnotatorViewer>
  </div>
</template>
```

```vue [Building blocks]
<script setup>
import {
  createPdfAnnotator,
  provideAnnotator,
  PdfAnnotationList,
  PdfPages,
  PdfToolbar,
} from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

// One instance drives all the parts
provideAnnotator(createPdfAnnotator({ src: '/my-file.pdf' }))
</script>

<template>
  <PdfToolbar />
  <div style="display: grid; grid-template-columns: 240px 1fr; height: 700px">
    <PdfAnnotationList />
    <PdfPages />
  </div>
</template>
```

```js [Headless]
import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { mountPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotator = createPdfAnnotator({ src: '/my-file.pdf' })

// The pages, in any element with a height. No Vue template needed.
mountPages(annotator, { container: document.querySelector('#pages') })

// Everything around them is yours
document.querySelector('#box').onclick = () => annotator.setTool('rectangle')
document.querySelector('#wide').onclick = () => annotator.setZoom('fit-width')

annotator.on('annotation-created', (annotation) => {
  console.log(annotation) // plain data: save it anywhere
})
```

:::

</template>
<template #data-code>

```json
{
  "schemaVersion": 2,
  "id": "ann_4f1c",
  "type": "comment",
  "pageNumber": 2,
  "geometry": { "x": 0.86, "y": 0.3, "width": 0, "height": 0 },
  "appearance": { "fillColor": "#f59e0b", "opacity": 1 },
  "content": { "text": "Is this price right?" },
  "author": { "id": "7", "name": "Ana" },
  "createdAt": "2026-12-19T09:30:00.000Z",
  "updatedAt": "2026-12-19T09:30:00.000Z",
  "readOnly": false,
  "custom": {},
  "replies": [
    {
      "id": "ann_9b2e",
      "author": { "id": "8", "name": "Ben" },
      "text": "Yes, it is the new price.",
      "createdAt": "2026-12-19T09:42:00.000Z",
      "updatedAt": "2026-12-19T09:42:00.000Z"
    }
  ],
  "resolved": null
}
```

</template>
</HomePage>
