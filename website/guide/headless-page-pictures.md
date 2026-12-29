---
description: "Make a picture of any page with createThumbnailUrl(), for small previews, a report or an email, and show previews of all pages."
---

# Page pictures

`createThumbnailUrl()` gives you a **picture** of one page: for small previews, a report or an email.

::: warning Not for the page people read
The text in a picture can't be selected, and a large picture gets blurry. To show pages for reading and drawing, use [`mountPages()`](/guide/headless-show-pages).
:::

## A small example

```js
annotator.on('document-loaded', async () => {
  const preview = await annotator.createThumbnailUrl({ pageNumber: 1, maxWidth: 120 })
  img.src = preview.url
})
```

You don't need to mount any pages for this.

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `pageNumber` | | The page, starting at 1. Always needed |
| `maxWidth`, `maxHeight` | `maxWidth: 132` | The page is made to fit inside this size and keeps its shape |
| `pixelRatio` | The screen's, up to 2 | Sharpness: picture pixels for each screen pixel |
| `type` | `'image/png'` | Or `'image/jpeg'` or `'image/webp'`, for smaller files |
| `quality` | `0.85` | From 0 to 1, for jpeg and webp |
| `signal` | | An `AbortSignal`, to stop waiting for a picture you no longer need |

## What you get

| Field | Meaning |
| --- | --- |
| `url` | Put it in `<img src>` |
| `width`, `height` | The size to show it at |
| `pixelWidth`, `pixelHeight` | The real size of the picture |
| `blob`, `type` | The picture itself |
| `revoke()` | Frees the picture now. Otherwise it is freed when another PDF opens |

`renderThumbnail()` takes the same options and gives you only the `blob`, for example to upload it.

## Previews of all pages

Two pictures are drawn at the same time, and the rest wait their turn:

```js
async function showPreviews() {
  for (let pageNumber = 1; pageNumber <= annotator.state.totalPages; pageNumber++) {
    const preview = await annotator.createThumbnailUrl({ pageNumber, maxWidth: 120 })
    const image = new Image(preview.width, preview.height)
    image.src = preview.url
    image.onclick = () => annotator.goToPage(pageNumber)
    document.querySelector('#previews').append(image)
  }
}
```

For a long PDF, ask for a preview only when it comes into view, and stop when it leaves:

```js
const controller = new AbortController()
annotator
  .createThumbnailUrl({ pageNumber: 12, maxWidth: 120, signal: controller.signal })
  .then((preview) => (img.src = preview.url))
  .catch((error) => {
    if (error.name !== 'AbortError') console.error(error)
  })

controller.abort() // the preview left the screen
```

## When it goes wrong

`createThumbnailUrl()` fails with one of these codes in `error.code`:

| Code | Why |
| --- | --- |
| `no-document` | No PDF is open yet. Wait for `document-loaded` |
| `invalid-page` | This page does not exist |
| `document-changed` | Another PDF was opened meanwhile. You can ignore it |
| `render-failed` | The page could not be drawn |

## Good to know

- **The longest side is at most 2048 pixels.**
- Asking for the same page and size again is instant. The last 100 pictures are remembered.
- Annotations are not on the picture.
- With [`loadOnDemand`](/guide/large-pdfs), each picture downloads its page.
- In a Vue app, [`<PdfThumbnails>`](/guide/building-blocks) is a ready-made column of previews.
