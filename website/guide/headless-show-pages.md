---
description: "Put all pages of a PDF into an element of your page with mountPages(), with no Vue template, in plain JavaScript or in React."
---

# Show pages

`mountPages()` puts all pages of the PDF into an element of your page. You write no Vue template.

## A small example

```html
<div id="pages" style="height: 600px"></div>
```

```js
import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { mountPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotator = createPdfAnnotator({ src: '/my-file.pdf' })
const pages = mountPages(annotator, { container: document.querySelector('#pages') })
```

They are the same pages as in our full viewer: sharp at every zoom, with scrolling, drawing, text selection, passwords and [large PDFs](/guide/large-pdfs).

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `container` | | The element for the pages. Always needed |
| `theme` | `'light'` | Or `'dark'` or `'amber'` |
| `colors` | our colours | The colours in the menu of a selected annotation |
| `selectionMenu` | `true` | `false`: no menu next to a selected annotation |
| `commentAfterDraw` | `false` | `true`: ask for a comment right after each shape. `'required'`: skipping the comment takes the shape back. See [Comments and replies](/guide/comments#a-comment-on-a-shape) |
| `keepTool` | `true` | `false`: after each drawing, back to Select with the drawing selected, as in the full viewer |
| `commentBadges` | `true` | `false`: no badge with the number of comments on the annotations |
| `scrollMarks` | `false` | `true`: [a line next to the scrollbar](/guide/full-viewer#marks-on-the-scrollbar) for each annotation; a click goes there. `'comments'`: only annotations with a comment |
| `wheelZoom` | `true` | Ctrl + mouse wheel and a touchpad pinch [zoom the pages](/guide/themes-and-layouts#with-the-mouse-or-the-touchpad). `false`: the browser zooms the whole website |
| `parts` | ours | [Your own menus and messages](/guide/headless-parts) |

The PDF, the user, the tools and the zoom belong to the [annotator](/guide/headless-create), not to the pages.

## Change or remove the pages

| Method | What it does |
| --- | --- |
| `pages.update({ theme: 'dark' })` | Changes these options. The others stay as they are |
| `pages.unmount()` | Removes the pages. The annotator, its PDF and its annotations stay |
| `annotator.destroy()` | Closes everything, and removes the pages too |

After `unmount()` you can show the same annotator again, also in another element:

```js
pages.unmount()
mountPages(annotator, { container: document.querySelector('#pages') })
```

## Give the element a height

The pages fill your element and scroll inside it.

| Your element | What happens |
| --- | --- |
| Has a height, such as `600px` or `100vh` | Good |
| Gets its height from a grid or flex box | Good. A flex item also needs `min-height: 0` |
| Has no height | It becomes as long as the whole PDF. Every page is drawn at once, and `goToPage()` can't scroll. You get a warning in the console |
| Is hidden at first | Good: the pages are measured when it appears |

## In React

Make the annotator when the element exists, and destroy it when your component goes away:

```jsx
import { useEffect, useRef } from 'react'
import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { mountPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

export function PdfViewer({ src }) {
  const ref = useRef(null)

  useEffect(() => {
    const annotator = createPdfAnnotator({ src })
    mountPages(annotator, { container: ref.current })
    return () => annotator.destroy()
  }, [src])

  return <div ref={ref} style={{ height: 600 }} />
}
```

Install `vue` too: `npm install vue-pdf-annotator vue`. You can also use a [React component as a menu](/guide/headless-parts#a-react-component).

::: tip A message about "feature flags"
While you develop, Vue may write this in the console. It does no harm. To stop it, add this to your Vite config:

```js
export default {
  define: {
    __VUE_OPTIONS_API__: true,
    __VUE_PROD_DEVTOOLS__: false,
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false,
  },
}
```
:::

Other frameworks work in the same way: call `mountPages()` when the element exists, and `destroy()` at the end. We tested React 19, not the others. In a Vue app, use [`<PdfPages>`](/guide/building-blocks) instead.

## When it goes wrong

`mountPages()` throws an error that says what to do:

| You gave | The error says |
| --- | --- |
| `null` | The element was not found. Does it exist yet? |
| `'#pages'` | Use `document.querySelector('#pages')` |
| An annotator that was destroyed | Create a new one |

Is the PDF itself the problem? Then the message is shown in the place of the pages. See [Open a PDF](/guide/headless-open#errors).

## Good to know

- **Twice in the same element:** the new pages replace the old ones.
- **Two PDFs on one page:** make two annotators and two elements.
- **The same annotator in two elements** works, but `goToPage()` scrolls only the one you made last.
- **Found words:** the pages mark what [`find()`](/guide/headless-find) finds. Ctrl+F stays the browser's own: there is no find bar here.
- What is already in your element stays there, above the pages.
- Our styles are needed here. If you forget `style.css`, you get a warning in the console.
