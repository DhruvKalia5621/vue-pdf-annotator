---
description: "Four ways to use the library, from a ready-made viewer to fully headless, and how to choose by how much of the screen you build."
---

# Which one should I use?

There are four ways to use the library. They differ in how much of the screen you build yourself.

| Way | Layout | Interface parts | Your work | Live demo |
| --- | --- | --- | --- | --- |
| **Full viewer** | Ours | Ours | Very little | [Try it](/guide/full-viewer) |
| **Viewer + slots** | Ours | Ours, with some of yours | Little | [Try it](/guide/slots) |
| **Building blocks** | Yours | Ours, plus any you add | Medium | [Try it](/guide/building-blocks) |
| **Headless** | Yours | Yours | Most | [Try it](/guide/headless) |

## Choose by what you need

- **"I need a PDF viewer with annotations today."** Use the [full viewer](/guide/full-viewer).
- **"I like it, but I want my own toolbar or list."** Use [slots](/guide/slots).
- **"My page has its own layout."** Use [building blocks](/guide/building-blocks).
- **"Only the pages should come from the library."** Use [headless](/guide/headless).
- **"My app uses React, Angular or plain JavaScript."** Use [headless](/guide/headless) with `mountPages()`.
- **"I want one page at a time, with my own buttons."** Use [headless](/guide/headless) with [`renderPage()`](/guide/headless-show-one-page).

## What each one includes

| Feature | Full viewer | Slots | Building blocks | Headless |
| --- | --- | --- | --- | --- |
| PDF pages | Yes | Yes | Yes, with `<PdfPages>` | Yes, with `mountPages()` |
| Drawing with the mouse | Yes | Yes | Yes, with `<PdfPages>` | Yes, with `mountPages()` |
| Toolbar, thumbnails, annotation list | Yes | Yes, or yours | Pick the ones you want | You build them |
| Saving, undo, events, hooks | Yes | Yes | Yes | Yes |

## You can change later

All four use the same core and save annotations in the same format. You can start with the full viewer and move to building blocks later without losing saved annotations.
