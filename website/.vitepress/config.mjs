// website/.vitepress/config.mjs
// ---------------------------------------------------------------------------
// The documentation website (VitePress).
//   npm run docs:dev      work on it
//   npm run docs:build    build it into website/.vitepress/dist
//
// The live demos import 'vue-pdf-annotator' like a real app would; here that
// name points to src/, so the demos always show the current code.
// (The demos open '/quick-tour.pdf', so the site must be at the root of its address.)
// ---------------------------------------------------------------------------
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, postcssIsolateStyles } from 'vitepress'

const fromRoot = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url))

/** The live website's address: the homepage in package.json. */
const homepage = JSON.parse(readFileSync(fromRoot('package.json'), 'utf8')).homepage

/** Heading ids like GitHub's, so links inside docs/headless-api.md work in both places. */
const slugify = (text) =>
  text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')

/** The one light colour of github-light-default that is too faint on our code background: its comments. */
const darkerLightComments = {
  name: 'darker-light-comments',
  span(node) {
    const style = node.properties.style
    if (typeof style === 'string') node.properties.style = style.replace(/--shiki-light:#6E7781\b/i, '--shiki-light:#59636E')
  },
}

export default defineConfig({
  // The real path of website/. On Windows a terminal may say "c:\" where Vite says
  // "C:\"; VitePress compares the two and the build would fail.
  srcDir: realpathSync.native(fromRoot('website')),

  lang: 'en',
  title: 'vue-pdf-annotator',
  description: 'A Vue 3 library for viewing PDFs and marking them up.',
  cleanUrls: true,
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' }],
    // Shows Google Search Console that the site is ours (the owner's "HTML tag"). It must stay, or
    // Search Console stops trusting it. (tests/browser/suites/docssitemap.mjs checks it.)
    ['meta', { name: 'google-site-verification', content: 'cu74Nz18eUTlQVKVDKGsCP7uVzm2UTod3JrpU6RKY-U' }],
  ],
  // sitemap.xml lists every page with its full address, for search engines; website/public/robots.txt
  // points to it (tests/browser/suites/docssitemap.mjs checks both).
  sitemap: { hostname: homepage },
  markdown: {
    anchor: { slugify },
    // GitHub's code colours that are easy to read: each one passes 4.5:1 on our code background
    // (tests/browser/suites/docslight.mjs and docsdark.mjs check it).
    theme: { light: 'github-light-default', dark: 'github-dark-default' },
    codeTransformers: [darkerLightComments],
  },

  themeConfig: {
    logo: { src: '/logo.svg', width: 24, height: 24 }, // its size, so the title does not move when it arrives
    nav: [
      { text: 'Getting started', link: '/getting-started' },
      { text: 'Demos', link: '/guide/which-one' },
      { text: 'API', link: '/api' },
    ],
    socialLinks: [{ icon: 'github', link: 'https://github.com/DhruvKalia5621/vue-pdf-annotator', ariaLabel: 'The code on GitHub' }],
    sidebar: [
      {
        text: 'Start here',
        items: [
          { text: 'Getting started', link: '/getting-started' },
          { text: 'Which one should I use?', link: '/guide/which-one' },
          { text: 'Known limits', link: '/guide/limits' },
          { text: 'Use with Claude Code', link: '/guide/claude-code' },
        ],
      },
      {
        text: 'Four ways to use it',
        items: [
          { text: 'Full viewer', link: '/guide/full-viewer' },
          {
            text: 'Viewer + slots',
            link: '/guide/slots',
            collapsed: true,
            items: [
              { text: 'Header and toolbar', link: '/guide/slots-toolbar' },
              { text: 'Style bar', link: '/guide/slots-style-bar' },
              { text: 'Left panel', link: '/guide/slots-sidebar' },
              { text: 'Annotation list', link: '/guide/slots-annotation-list' },
              { text: 'Menus for annotations', link: '/guide/slots-annotation-menus' },
              { text: 'Menus for text', link: '/guide/slots-text-menus' },
              { text: 'Loading, errors, passwords', link: '/guide/slots-messages' },
            ],
          },
          { text: 'Building blocks', link: '/guide/building-blocks' },
          {
            text: 'Headless',
            link: '/guide/headless',
            collapsed: true,
            items: [
              { text: 'Create and clean up', link: '/guide/headless-create' },
              { text: 'Open a PDF', link: '/guide/headless-open' },
              { text: 'Show pages', link: '/guide/headless-show-pages' },
              { text: 'Show one page', link: '/guide/headless-show-one-page' },
              { text: 'Your own menus and messages', link: '/guide/headless-parts' },
              { text: 'Move between pages', link: '/guide/headless-navigation' },
              { text: 'Zoom and layouts', link: '/guide/headless-zoom-and-layouts' },
              { text: 'Tools and drawing', link: '/guide/headless-tools' },
              { text: 'Text marks', link: '/guide/headless-text-marks' },
              { text: 'Find in the PDF', link: '/guide/headless-find' },
              { text: 'Annotations', link: '/guide/headless-annotations' },
              { text: 'Appearance', link: '/guide/headless-appearance' },
              { text: 'Comments', link: '/guide/headless-comments' },
              { text: 'Undo and redo', link: '/guide/headless-undo' },
              { text: 'Save and load', link: '/guide/headless-saving' },
              { text: 'Events and hooks', link: '/guide/headless-events' },
              { text: 'Page pictures', link: '/guide/headless-page-pictures' },
              { text: 'Draw the pages yourself', link: '/guide/headless-own-pages' },
            ],
          },
        ],
      },
      {
        text: 'Guides',
        items: [
          { text: 'Opening PDFs', link: '/guide/opening-pdfs' },
          { text: 'Large PDFs', link: '/guide/large-pdfs' },
          { text: 'Tools and styles', link: '/guide/tools' },
          { text: 'Comments and replies', link: '/guide/comments' },
          { text: 'Themes and page layouts', link: '/guide/themes-and-layouts' },
          { text: 'Saving annotations', link: '/guide/annotations' },
          { text: 'Events and hooks', link: '/guide/events-and-hooks' },
          { text: 'The PDF.js worker', link: '/guide/pdf-worker' },
        ],
      },
      { text: 'Reference', items: [{ text: 'Full API', link: '/api' }] },
    ],
    outline: [2, 3],
    // The search button is checked by axe, which reads its text as "SearchK": see ACCEPTED in tests/browser/support/docs.mjs.
    search: { provider: 'local' },
  },

  vite: {
    plugins: [
      // VitePress 1.6 was made for Vite 5; package.json gives it our Vite 7. In `docs:dev` its
      // search then warns 'Failed to resolve "/@localSearchIndex"': VitePress knows the search
      // index only by its name without the slash. This says both names are the same module.
      // Remove it with VitePress 2, which is made for Vite 7.
      { name: 'local-search-index-slash', enforce: 'pre', resolveId: (id) => (id === '/@localSearchIndex' ? id : undefined) },
    ],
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
