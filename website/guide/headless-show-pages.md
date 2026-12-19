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

## Inside a framework

Call `mountPages()` when the element exists, and `annotator.destroy()` when your component goes away. For example in React:

```jsx
useEffect(() => {
  const annotator = createPdfAnnotator({ src: '/my-file.pdf' })
  mountPages(annotator, { container: ref.current })
  return () => annotator.destroy()
}, [])

return <div ref={ref} style={{ height: 600 }} />
```

This is an example to start from: we have not tested it in React yet. In a Vue app, use [`<PdfPages>`](/guide/building-blocks) instead.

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
- What is already in your element stays there, above the pages.
- Our styles are needed here. If you forget `style.css`, you get a warning in the console.
