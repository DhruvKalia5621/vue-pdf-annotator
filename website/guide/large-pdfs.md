---
description: "With load on demand a large PDF is downloaded in parts, only what the pages people look at need. How to turn it on, and what your server must do."
---

# Large PDFs

With **load on demand**, a large PDF is downloaded in parts: only what is needed for the pages people look at.

## Turn it on

In the viewer:

```vue
<PdfAnnotatorViewer src="/catalogue.pdf" load-on-demand />
```

With an instance:

```js
const annotator = createPdfAnnotator({ src: '/catalogue.pdf', loadOnDemand: true })
```

It is off by default, and it is read once: when the viewer or the instance is created.

## What it changes

Without it, the first page also shows quickly, but the rest of the file keeps downloading in the background. We measured a PDF of 100 pages and 9.3 MB:

| Measured | Normal | Load on demand |
| --- | --- | --- |
| First page shown | About 0.5 seconds | About 0.5 seconds |
| Downloaded after reading only page 1 | The whole file | **0.2 MB** |
| Downloaded after also opening page 60 | The whole file | **0.3 MB** |

So it saves data. It does not make the first page faster.

## When to use it

| Your PDFs | Load on demand? |
| --- | --- |
| Large, and people read a few pages: catalogues, manuals, reports | Yes |
| People read every page, or jump around a lot | Better not: each new page has to be downloaded first |
| Small files | Not needed |
| A file the user picks, or bytes you already have | It does nothing: the file is already there |

## What your server must do

The server must support downloading a file in parts ("range requests"). Many servers and file hosts do. It must send these headers with the PDF:

| Header | Value |
| --- | --- |
| `Accept-Ranges` | `bytes` |
| `Content-Length` | The size of the file |
| `Content-Encoding` | Leave it out: do not compress the PDF |

Is the PDF on another domain than your app? Then that server must also let the browser read the headers:

```
Access-Control-Expose-Headers: Accept-Ranges, Content-Range, Content-Length
```

If something is missing, nothing breaks: the PDF opens, but the whole file is downloaded.

## Check that it works

1. Open your page in Chrome, and press **F12**.
2. Choose the **Network** tab, and reload the page.
3. Look at the **Status** of the requests for your PDF.

| You see | Meaning |
| --- | --- |
| One `200`, then several `206` | It works. The `200` is stopped early: it is only used to read the headers |
| Only one `200` | The whole file is downloaded. Check the headers above |

::: tip While you develop
Vite's development server does not send `Accept-Ranges` with the first answer, so there you see the whole file being downloaded. Test with your real server.
:::

## What people notice

- **Jumping to a page** they have not opened yet can take a moment on a slow network.
- **Find in the PDF** reads the text of every page. The first search downloads those parts of the file, which can take a while on a slow network. The count goes up while it reads.
- **Thumbnails** show a striped placeholder until the page has been opened. A thumbnail is a small picture of the real page, so drawing it would download that page. Clicking a placeholder opens its page.
