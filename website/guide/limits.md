# Known limits

What to know before you choose this library.

## Browsers and devices

Only Chrome is tested. Firefox, Safari and touch screens are not tested yet.

The library is made for computers first. It may work elsewhere, but try it yourself before you depend on it.

## Headless

Headless gives you pages as **images**, up to 2048 pixels on the longest side. The text in them can't be selected.

For sharp zoom and text selection, use `<PdfPages>` and build your own design around it. See [Building blocks](/guide/building-blocks).

## Many annotations

Thousands of annotations are slow. We measured:

| Annotations | Time to show them | Time for each edit |
| --- | --- | --- |
| 500 | About 0.2 seconds | Not measured |
| 5,000 | About 1.7 seconds | About 1 second |

## Not possible yet

- **Saving annotations into the PDF file.** They are stored separately, as JSON.
- **Server-side rendering (SSR),** such as Nuxt.
- **Undoing several changes made by your code in one step.** Each change is its own step.
- **Annotations on the thumbnails.** They show the PDF only.
