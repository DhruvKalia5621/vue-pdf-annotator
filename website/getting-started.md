---
description: "Install vue-pdf-annotator, show your first PDF, save the annotations and change the basics, in four short steps."
---

# Getting started

This page takes you from an empty component to a PDF you can draw on, and shows how to save what people draw.

## 1. Install

::: warning Not published yet
The package is not on npm yet, so this command does not work today. It will after the first release.
:::

```bash
npm install vue-pdf-annotator
```

You need a Vue app with **Vue 3.4 or newer**. The library is tested with **Vite**. Server-side rendering (such as Nuxt) is not supported yet, and touch screens are not tested yet. See [Known limits](/guide/limits).

## 2. Show a PDF

```vue
<script setup>
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf" title="My document" />
  </div>
</template>
```

Put `my-file.pdf` in your app's `public` folder. You now have a viewer with a toolbar, page thumbnails and an annotation list.

::: tip Give it a height
The viewer fills the height of the element around it, here 700 px. Without a height there, it fills the rest of the window. See [Size and panels](/guide/themes-and-layouts#size-and-panels).
:::

To open a file that the user picks, pass the `File` itself:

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

## 3. Save the annotations

`v-model:annotations` keeps a list of everything on the PDF. It is plain JSON, so you can store it anywhere. This example uses the browser's storage:

```vue
<script setup>
import { ref, watch } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotations = ref(JSON.parse(localStorage.getItem('my-file') ?? '[]'))
watch(annotations, (list) => localStorage.setItem('my-file', JSON.stringify(list)))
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

`user` is the person who is drawing. Their id and name are saved with each annotation they make.

## 4. Change the basics

| You want | Use |
| --- | --- |
| Another colour theme | `theme="dark"` (or `light`, `amber`) |
| Only some tools | `:tools="['select', 'rectangle', 'comment']"` |
| No drawing or editing by the user | `read-only` |
| Your own colours to choose from | `:colors="['#e11d48', '#2563eb']"` |

::: warning Read-only is not security
`read-only` only stops the user in the interface. Your server must check its own rules.
:::

## Where to go next

This page used the full viewer, the quickest of [four ways to use the library](/guide/which-one). Each way has its own page with a live demo: [full viewer](/guide/full-viewer), [slots](/guide/slots), [building blocks](/guide/building-blocks) and [headless](/guide/headless).

| I want to | Read |
| --- | --- |
| Open files, protected PDFs or large PDFs | [Opening PDFs](/guide/opening-pdfs) |
| Choose the tools, colours and styles | [Tools and styles](/guide/tools) |
| Change the theme, page layout or zoom | [Themes and page layouts](/guide/themes-and-layouts) |
| Save and load annotations | [Saving annotations](/guide/annotations) |
| React to changes, or stop them | [Events and hooks](/guide/events-and-hooks) |
| Look up an option or a method | [Full API](/api) |
