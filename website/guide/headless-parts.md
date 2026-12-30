---
description: "Replace the menus and messages that appear on the pages with your own HTML, or with a Vue, React or Angular component."
---

# Your own menus and messages

`parts` changes what appears **on** the pages: the menus and the messages. Everything around the pages is your own HTML already.

## A small example

```js
mountPages(annotator, {
  container: document.querySelector('#pages'),
  parts: {
    loading: 'One moment…',
    selectionMenu(box, { remove }) {
      const button = document.createElement('button')
      button.textContent = 'Delete'
      button.onclick = remove
      box.append(button)
    },
  },
})
```

## What a part can be

| You give | What happens |
| --- | --- |
| **A text** | It is shown as it is. HTML in it does not work, so it is safe |
| **A function** `(box, data)` | You put your own elements in `box` |
| **A Vue component** | It is shown there and gets the data as props |
| `''` (an empty text) | Nothing: no message, no menu |
| `null` | Our own part |

## All parts

| Part | When it is shown | The data |
| --- | --- | --- |
| `loading` | The PDF is being opened | |
| `empty` | There is no PDF | |
| `error` | The PDF could not be opened | `message`, `passwordCancelled`, `retryPassword()` |
| `passwordPrompt` | The PDF needs a password | `incorrect`, `submit(password)`, `cancel()` |
| `selectionMenu` | An annotation is selected: your buttons in our dark box | `annotation`, `locked`, `update()`, `remove()` and [more](/guide/slots-annotation-menus#what-you-get) |
| `selectionPopover` | The same, but the whole box is yours | The same |
| `textSelectionMenu` | Words are selected | `text`, `highlight()`, `underline()` and [more](/guide/slots-text-menus#after-selecting-words) |
| `textInsertMenu` | A click between two words | `before`, `after`, `insert()` and [more](/guide/slots-text-menus#after-a-click-between-words) |
| `scrollMark` | Each line next to the scrollbar (with `scrollMarks`). A click on it still goes there | `marks`, `color`, `resolved`, `selected` |

These are the [slots](/guide/slots) of the full viewer, with the same data.

`update()`, `remove()` and the others act like the user: locks are respected, hooks run, and events say `source: 'user'`.

## A password box

```js
pages.update({
  parts: {
    passwordPrompt(box, { incorrect, submit, cancel }) {
      box.innerHTML = `
        <form>
          <p>${incorrect ? 'That password is wrong.' : 'This file has a password.'}</p>
          <input type="password" aria-label="Password" />
          <button>Open</button>
          <button type="button">Cancel</button>
        </form>`
      const [openButton, cancelButton] = box.querySelectorAll('button')
      box.querySelector('form').onsubmit = (event) => {
        event.preventDefault()
        submit(box.querySelector('input').value)
      }
      cancelButton.onclick = cancel
    },
  },
})
```

::: warning Never put other people's words in `innerHTML`
A note or a name may contain HTML. Use `textContent` or `append()` for them, as in the other examples.
:::

## When the data changes

The user selects another annotation, or its colour changes. Then your function is called again with the new data and a new, empty `box`. Most parts need nothing else.

To keep your elements, for example because the user is typing in them, return an object:

```js
pages.update({
  parts: {
    selectionPopover(box, data) {
      const name = document.createElement('p')
      const input = document.createElement('input')
      box.append(name, input)

      const show = ({ annotation }) => (name.textContent = annotation.type)
      show(data)

      return {
        update: show, // new data: called instead of starting again
        cleanup: () => console.log('gone'), // before the box is removed
      }
    },
  },
})
```

| Return | When it is called |
| --- | --- |
| `update(data)` | The data changed. Use the functions from the **new** data |
| `cleanup()` | This `box` is about to be removed. Stop timers here |

## A Vue component

Use this when you write your parts in Vue:

```vue
<script setup>
defineProps(['annotation', 'locked', 'remove'])
</script>

<template>
  <span>{{ annotation.author?.name }}</span>
  <button :disabled="locked" @click="remove()">Delete</button>
</template>
```

```js
import MyMenu from './MyMenu.vue'

mountPages(annotator, {
  container: document.querySelector('#pages'),
  parts: { selectionMenu: MyMenu },
})
```

- It gets only the props it declares.
- `useAnnotator()` works in it.
- What you added to your own app with `app.use()` or `app.component()` is not available in it, because the pages are a separate small Vue app.

## A React component

```jsx
import { createRoot } from 'react-dom/client'

function Menu({ annotation, remove }) {
  return <button onClick={remove}>Delete this {annotation.type}</button>
}

function selectionMenu(box, data) {
  const root = createRoot(box)
  root.render(<Menu {...data} />)
  return {
    update: (newData) => root.render(<Menu {...newData} />),
    cleanup: () => setTimeout(() => root.unmount()), // React wants to finish first
  }
}
```

Use it as `parts: { selectionMenu }`.

## An Angular component

```ts
import { Component, input } from '@angular/core'
import type { SelectionMenuSlotProps } from 'vue-pdf-annotator/core'

@Component({
  selector: 'annotation-menu',
  template: `<button (click)="data().remove()">Delete this {{ data().annotation.type }}</button>`,
})
export class AnnotationMenu {
  readonly data = input.required<SelectionMenuSlotProps>()
}
```

Add this to the class of your viewer component, from [In Angular](/guide/headless-show-pages#in-angular):

```ts
import { ApplicationRef, EnvironmentInjector, createComponent, inject } from '@angular/core'
import type { SelectionMenuSlotProps } from 'vue-pdf-annotator/core'
import { AnnotationMenu } from './annotation-menu'

export class PdfViewer implements AfterViewInit, OnDestroy {
  // … as in "In Angular", and:
  private readonly appRef = inject(ApplicationRef)
  private readonly injector = inject(EnvironmentInjector)

  private readonly selectionMenu = (box: HTMLElement, data: SelectionMenuSlotProps) => {
    const menu = createComponent(AnnotationMenu, {
      environmentInjector: this.injector,
      hostElement: box.appendChild(document.createElement('div')),
    })
    menu.setInput('data', data)
    this.appRef.attachView(menu.hostView)
    return {
      update: (newData: SelectionMenuSlotProps) => menu.setInput('data', newData),
      cleanup: () => menu.destroy(),
    }
  }
}
```

Use it as `parts: { selectionMenu: this.selectionMenu }` in `mountPages()`.

## Change them later

```js
pages.update({ parts: { loading: 'Please wait…' } }) // the other parts stay
pages.update({ parts: { selectionMenu: null } }) // our menu again
```

## Good to know

- `box` itself has no size and no colour. Give a background or a border to an element **inside** it.
- If your function throws an error, you see it in the console, and the pages keep working.
- With both `selectionMenu` and `selectionPopover`, only `selectionPopover` is used.
- An empty text (`''`) shows nothing there: no message, or no menu. `null` brings ours back.
- If you replace only `textSelectionMenu`, a click between two words offers nothing. Add `textInsertMenu` too.
- The small box for typing a comment can't be replaced yet.
