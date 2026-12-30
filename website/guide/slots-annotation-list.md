---
description: "Change one row of the annotation list, its empty message or the whole right panel of the viewer with your own slots."
---

# Annotation list

The list of all annotations can be a tab of the right panel. Change one row, the empty message, or the whole panel.

| Slot | What it replaces | What you get |
| --- | --- | --- |
| `#annotation-item` | The content of one row | See below |
| `#empty-annotations` | The message of an empty list | `readOnly` |
| `#annotation-panel` | The whole panel, with all its tabs | `annotator`, `state` |

The list is not shown by default: the right panel has only the comments. Add its tab with `panel-tabs`, as in the examples below.

## Change one row

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :panel-tabs="['annotations', 'comments']">
  <template #annotation-item="{ annotation, label, snippet, locked, select, remove }">
    <div style="padding: 8px" @click="select()">
      <strong>{{ label }}</strong>, page {{ annotation.pageNumber }}
      <p v-if="snippet">{{ snippet }}</p>
      <small>{{ annotation.author?.name ?? 'Unknown' }}</small>
      <button :disabled="locked" @click.stop="remove()">Delete</button>
    </div>
  </template>
</PdfAnnotatorViewer>
```

| You get | Meaning |
| --- | --- |
| `annotation` | The annotation. Read it, don't change it |
| `label` | Its name: "Rectangle", "Comment" |
| `icon` | The name of our icon for it |
| `snippet` | The words in it: the note, the marked words or the correction. `''` for shapes |
| `comment` | Its opening comment (the first reply, typed with **Comment**), or `null`. A comment pin's note is `annotation.content.text` |
| `replyCount` | How many answers it has: the replies after its opening comment (on a pin, all of them) |
| `selected` | It is the selected one |
| `locked` | The user may not change it |
| `select()` | Selects it and shows it on the page |
| `remove()` | Deletes it, if that is allowed |

`.stop` in `@click.stop` is needed, because otherwise the click on Delete would also select the row.

## The empty message

Inside the same `<PdfAnnotatorViewer :panel-tabs="['annotations', 'comments']">`:

```vue
<template #empty-annotations="{ readOnly }">
  <p>{{ readOnly ? 'There are no comments.' : 'Choose a tool and draw on the page.' }}</p>
</template>
```

## Your own panel

This panel shows only the comments, and has a box to search them:

```vue
<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const search = ref('')
const find = (annotations) =>
  annotations.filter(
    (a) => a.type === 'comment' && a.content.text.toLowerCase().includes(search.value.toLowerCase()),
  )
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf">
      <template #annotation-panel="{ annotator, state }">
        <div style="width: 240px; padding: 12px">
          <input v-model="search" placeholder="Search the comments" />
          <ul>
            <li v-for="a in find(state.annotations)" :key="a.id">
              {{ a.content.text }}
              <button @click="annotator.scrollToAnnotation(a.id)">Show</button>
              <button :disabled="annotator.isAnnotationLocked(a.id)" @click="annotator.deleteAnnotation(a.id)">
                Delete
              </button>
            </li>
          </ul>
        </div>
      </template>
    </PdfAnnotatorViewer>
  </div>
</template>
```

| You want | Use |
| --- | --- |
| Show one on the page | `annotator.scrollToAnnotation(id)` |
| Change one | `annotator.updateAnnotation(id, { … })` |
| Delete one, or all | `annotator.deleteAnnotation(id)`, `annotator.clearAnnotations()` |
| Know which is selected | `state.selectedId` |

## Our list inside your panel

```vue
<script setup>
import { PdfAnnotationList, PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf">
      <template #annotation-panel>
        <p style="padding: 12px">Please check all comments.</p>
        <PdfAnnotationList style="flex: 1" />
      </template>
    </PdfAnnotatorViewer>
  </div>
</template>
```

When you use `<PdfAnnotationList>` yourself, its slots have shorter names: `#item` and `#empty`.

## Good to know

- `#annotation-item` and `#empty-annotations` belong to **our** list. Without the Annotations tab, or with `#annotation-panel`, they are not used. In the first case the console says so.
- **`remove()` acts like the user:** it respects locks, and events say `source: 'user'`. `annotator.deleteAnnotation()` acts like your code: a lock does not stop it, so check `isAnnotationLocked()`.
- Our list is sorted by page. `state.annotations` is in the order of drawing.
- A row that shows nothing is left out. So `v-if` in `#annotation-item` can hide some annotations from the list, for example `v-if="annotation.type !== 'comment'"`.
- Give your own panel a width.
- Closed at the start: `:default-show-annotations-sidebar="false"`.
