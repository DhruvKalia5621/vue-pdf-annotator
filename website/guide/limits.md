---
description: "What the library can't do yet, and what to know before you choose it: browsers and devices, many annotations, find and the review summary."
---

# Known limits

What to know before you choose this library.

## Browsers and devices

Only Chrome is tested. Firefox, Safari and touch screens are not tested yet.

The library is made for computers first. It may work elsewhere, but try it yourself before you depend on it.

## Headless

- **[`mountPages()`](/guide/headless-show-pages) is tested in plain JavaScript, React 19 and Angular 21,** not yet in Angular 22, Svelte or other frameworks. The `vue` package must be installed.
- **[`renderPage()`](/guide/headless-show-one-page) is tested in plain JavaScript only.** With only `renderPage()` on the screen, `scrollToAnnotation()` and `getAnnotationRect()` have no pages to work with.
- **[Page pictures](/guide/headless-page-pictures) are for previews.** They have at most 2048 pixels on the longest side, and their text can't be selected.
- The small box for typing a comment can't be replaced.

## Many annotations

Thousands of annotations are slow. We measured:

| Annotations | Time to show them | Time for each edit |
| --- | --- | --- |
| 500 | About 0.2 seconds | Not measured |
| 5,000 | About 1.7 seconds | About 1 second |

## Find in the PDF

- **Accents count.** "cafe" does not find "café".
- **No patterns.** Every character is itself: no wildcards or regular expressions.
- **Only the text of the PDF.** A scan needs text recognition first. Comments and replies are not searched.
- **Right-to-left and vertical text** are not tested yet.
- **Many matches:** we measured 3,000 matches on one page in under 2 seconds.

## The review summary

- **Copy gives a table only on `https://` pages and `localhost`.** On other pages it copies plain lines.
- **It lists the annotations as they are now.** A deleted comment is not in it, and there is no history of changes.
- **CSV is the only file.** There is no Excel (.xlsx) or PDF file; to make a PDF, use **Print** and choose "Save as PDF".

## The Activity list and replays

- **They come from the times the annotations keep:** when a mark was made, when each reply was written, and when it was resolved. Moving a mark, changing its colour, editing words, reopening and deleting keep no time, so they are not steps.
- **A replay shows each mark as it is now.** A mark moved, recoloured or edited later looks like that from its first step. Deleted marks are not in it.
- **Annotations saved without `createdAt`** get the time they were loaded, so they show as made then.
- **More than 100 steps:** the slider shows no ticks, only its line.

## Not possible yet

- **Saving annotations into the PDF file.** They are stored separately, as JSON.
- **Server-side rendering (SSR),** such as Nuxt.
- **Undoing several changes made by your code in one step.** Each change is its own step.
- **Annotations on the thumbnails.** They show the PDF only.
- **Live comments between people.** Replies are saved in the annotations. To show other people's new replies, load the newest list from your server. There are no @mentions, emails or reactions.
