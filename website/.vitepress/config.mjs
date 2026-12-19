// website/.vitepress/config.mjs
// ---------------------------------------------------------------------------
// The documentation website (VitePress).
//   npm run docs:dev      work on it
//   npm run docs:build    build it into website/.vitepress/dist
//
// The live demos import 'vue-pdf-annotator' like a real app would; here that
// name points to src/, so the demos always show the current code.
// (The demos open '/sample.pdf', so the site must be at the root of its address.)
// ---------------------------------------------------------------------------
import { realpathSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, postcssIsolateStyles } from 'vitepress'

const fromRoot = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url))

/** Heading ids like GitHub's, so links inside docs/headless-api.md work in both places. */
const slugify = (text) =>
  text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')

export default defineConfig({
  // The real path of website/. On Windows a terminal may say "c:\" where Vite says
  // "C:\"; VitePress compares the two and the build would fail.
  srcDir: realpathSync.native(fromRoot('website')),

  lang: 'en',
  title: 'vue-pdf-annotator',
  description: 'A Vue 3 library for viewing PDFs and marking them up.',
  cleanUrls: true,
  head: [['link', { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' }]],
  markdown: { anchor: { slugify } },

  themeConfig: {
    logo: '/logo.svg',
    nav: [
      { text: 'Getting started', link: '/getting-started' },
      { text: 'Demos', link: '/guide/which-one' },
      { text: 'API', link: '/api' },
    ],
    sidebar: [
      {
        text: 'Start here',
        items: [
          { text: 'Getting started', link: '/getting-started' },
          { text: 'Which one should I use?', link: '/guide/which-one' },
          { text: 'Known limits', link: '/guide/limits' },
        ],
      },
      {
        text: 'Four ways to use it',
        items: [
          { text: 'Full viewer', link: '/guide/full-viewer' },
          { text: 'Viewer + slots', link: '/guide/slots' },
          { text: 'Building blocks', link: '/guide/building-blocks' },
          { text: 'Headless', link: '/guide/headless' },
        ],
      },
      {
        text: 'Guides',
        items: [
          { text: 'Opening PDFs', link: '/guide/opening-pdfs' },
          { text: 'Large PDFs', link: '/guide/large-pdfs' },
          { text: 'Tools and styles', link: '/guide/tools' },
          { text: 'Themes and page layouts', link: '/guide/themes-and-layouts' },
          { text: 'Saving annotations', link: '/guide/annotations' },
          { text: 'Events and hooks', link: '/guide/events-and-hooks' },
          { text: 'The PDF.js worker', link: '/guide/pdf-worker' },
        ],
      },
      { text: 'Reference', items: [{ text: 'Full API', link: '/api' }] },
    ],
    outline: [2, 3],
    search: { provider: 'local' },
  },

  vite: {
    css: {
      // The site's text styles (lists, tables, paragraphs) must not change the demos (class "vp-raw").
      postcss: { plugins: [postcssIsolateStyles({ includeFiles: [/vp-doc\.css/] })] },
    },
    resolve: {
      alias: {
        'vue-pdf-annotator/style.css': fromRoot('src/style.css'),
        'vue-pdf-annotator/core': fromRoot('src/core.js'),
        'vue-pdf-annotator': fromRoot('src/index.js'),
      },
    },
  },
})
