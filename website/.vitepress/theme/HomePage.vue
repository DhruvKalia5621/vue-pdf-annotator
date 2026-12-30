<!--
  The home page. The code examples are slots (#hero-code, #ways-code, #data-code): they are
  written in website/index.md, so they get the same colors and copy button as in the guides.
-->
<script setup>
import { defineClientComponent, withBase } from 'vitepress'
import PdfIcon from '../../../src/components/PdfIcon.vue'
import WayPicture from './WayPicture.vue'

// In the browser only: VitePress builds its pages in Node, where PDF.js cannot run.
const HomeDemo = defineClientComponent(() => import('./HomeDemo.vue'))

const ways = [
  { id: 'full', title: 'Full viewer', link: '/guide/full-viewer', text: 'A complete viewer in one component.', good: 'a working viewer quickly' },
  { id: 'slots', title: 'Viewer + slots', link: '/guide/slots', text: 'The same viewer, with your own parts in it.', good: 'your own toolbar, panel or message' },
  { id: 'blocks', title: 'Building blocks', link: '/guide/building-blocks', text: 'Pages, toolbar, thumbnails and lists as separate parts.', good: 'your own layout' },
  { id: 'headless', title: 'Headless', link: '/guide/headless', text: 'The pages in any element, and everything around them is yours.', good: 'your own design, also without Vue templates' },
]

const features = [
  { icon: 'highlighter', title: 'Mark text', text: 'Highlight, underline and strike out words.', link: '/guide/tools' },
  { icon: 'text-replace', title: 'Correct text', text: 'Say what to replace, or what to insert between two words.', link: '/guide/tools' },
  { icon: 'square', title: 'Draw', text: 'Rectangles, ellipses, arrows, freehand lines and text boxes.', link: '/guide/tools' },
  { icon: 'message', title: 'Comments and replies', text: 'Comment on any mark or page, answer, and mark it resolved.', link: '/guide/comments' },
  { icon: 'search', title: 'Find in the PDF', text: 'Every match is marked on the pages and next to the scrollbar.', link: '/guide/full-viewer#find-in-the-pdf' },
  { icon: 'list', title: 'Review summary', text: 'Every comment and text change, to copy, print or save as CSV.', link: '/guide/comments#the-review-summary' },
  { icon: 'history', title: 'Replay a review', text: 'See what happened day by day, and play it back step by step.', link: '/guide/comments#replay-a-review' },
  { icon: 'undo', title: 'Undo and redo', text: 'For changes by people and by your code.', link: '/guide/annotations#undo-and-redo' },
  { icon: 'lock', title: 'Protected PDFs', text: 'The viewer asks for the password, or you give it.', link: '/guide/opening-pdfs#protected-pdfs' },
  { icon: 'layout-continuous', title: 'Large PDFs in parts', text: 'Download only the parts people look at, if your server supports it.', link: '/guide/large-pdfs' },
  { icon: 'layout-facing', title: 'Themes and layouts', text: 'Three themes and four ways to lay out the pages.', link: '/guide/themes-and-layouts' },
  { icon: 'cursor', title: 'Read-only mode', text: 'Show the annotations without letting people change them.', link: '/guide/tools#read-only' },
]

const reasons = [
  { title: 'You choose how much to build', text: 'Use the ready-made viewer, replace single parts, arrange the parts yourself, or go fully headless.' },
  { title: 'You can change your mind', text: 'All four ways share one core and save annotations in the same format.' },
  { title: 'You decide where annotations go', text: 'They are plain JSON, and the library does not send them anywhere.' },
  { title: 'You stay in control of changes', text: 'Your code can check, change or stop each one before it happens.' },
]
</script>

<template>
  <main class="home">
    <section class="hero wrap">
      <div>
        <h1>Let people <span class="marked">mark up PDFs</span> in&nbsp;your Vue app</h1>
        <p class="lead">One library, four ways to use it. Start with a ready-made viewer, or go fully headless and build your own design.</p>
        <p class="actions">
          <a class="button main" :href="withBase('/getting-started')">Get started</a>
          <a class="button" :href="withBase('/guide/which-one')">Live demos</a>
        </p>
      </div>
      <div class="vp-doc code"><slot name="hero-code" /></div>
    </section>

    <section class="stage">
      <div class="wrap">
        <!-- The box has its height before the viewer arrives, so the page does not jump. -->
        <div class="viewer">
          <p class="loading">Loading the viewer…</p>
          <HomeDemo />
        </div>
        <p class="note">This is the real viewer, with a made-up brochure. Draw on it, or open a PDF of your own: everything stays in your browser and is gone when you reload.</p>
      </div>
    </section>

    <section class="wrap part">
      <h2>Four ways to use it</h2>
      <p class="lead">They differ in how much of the screen you build yourself.</p>
      <p class="key"><span><i class="lib" /> From the library</span><span><i class="own" /> Yours</span></p>
      <ul class="ways">
        <li v-for="way in ways" :key="way.id">
          <a :href="withBase(way.link)">
            <WayPicture :way="way.id" />
            <h3>{{ way.title }}</h3>
            <p>{{ way.text }}</p>
            <p class="good">Good for {{ way.good }}.</p>
            <span class="more">Try it</span>
          </a>
        </li>
      </ul>
    </section>

    <section class="alt">
      <div class="wrap part split">
        <div>
          <h2>See the code</h2>
          <p class="lead">Every way starts small. Pick a tab to compare them.</p>
          <p>Each guide has a live demo, with all of its code under it.</p>
          <p><a class="text-link" :href="withBase('/guide/which-one')">Which one should I use?</a></p>
        </div>
        <div class="vp-doc code tabs"><slot name="ways-code" /></div>
      </div>
    </section>

    <section class="wrap part">
      <h2>What is included</h2>
      <ul class="features">
        <li v-for="feature in features" :key="feature.title">
          <a :href="withBase(feature.link)">
            <span class="icon"><PdfIcon :name="feature.icon" :size="22" /></span>
            <span><strong>{{ feature.title }}</strong>{{ feature.text }}</span>
          </a>
        </li>
      </ul>
    </section>

    <section class="alt">
      <div class="wrap part split even">
        <div>
          <h2>Why this library</h2>
          <dl>
            <template v-for="reason in reasons" :key="reason.title">
              <dt>{{ reason.title }}</dt>
              <dd>{{ reason.text }}</dd>
            </template>
          </dl>
        </div>
        <div class="vp-doc code">
          <slot name="data-code" />
          <p class="caption">A saved comment. <a :href="withBase('/guide/annotations')">How to save annotations</a></p>
        </div>
      </div>
    </section>

    <section class="end">
      <div class="wrap">
        <h2>Ready to try it?</h2>
        <p>The first guide takes you from an empty component to a PDF you can draw on.</p>
        <p class="actions">
          <a class="button main" :href="withBase('/getting-started')">Get started</a>
          <a class="button" :href="withBase('/api')">Read the API</a>
        </p>
        <p class="small">Made for computers first. Touch screens are not tested yet: see <a :href="withBase('/guide/limits')">Known limits</a>.</p>
      </div>
    </section>
  </main>
</template>

<style scoped>
.home { overflow-x: clip; font-size: 16px; line-height: 1.6; color: var(--vp-c-text-1); }
.home * { min-width: 0; }
.wrap { max-width: 1248px; margin: 0 auto; padding-inline: 24px; }
.part { padding-block: 88px; }
.alt { background: var(--vp-c-bg-alt); }
.hero .lead { margin-top: 20px; }
h1 { max-width: 9em; color: var(--site-ink); font-size: clamp(38px, 5vw, 60px); font-weight: 750; line-height: 1.08; letter-spacing: -0.03em; text-wrap: balance; }
h2 { color: var(--site-ink); font-size: clamp(28px, 3.2vw, 38px); font-weight: 720; line-height: 1.15; letter-spacing: -0.02em; text-wrap: balance; }
.lead { max-width: 34em; margin-top: 12px; font-size: 19px; line-height: 1.55; color: var(--vp-c-text-2); }

/* The highlighter of the viewer, also in the logo. */
.marked { padding: 0 0.12em; margin: 0 -0.12em; white-space: nowrap; color: #1d2333; background: linear-gradient(176deg, transparent 24%, var(--site-marker) 25% 88%, transparent 89%); }

.actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 28px; }
.button { display: inline-flex; align-items: center; min-height: 44px; padding: 0 20px; border: 1px solid var(--vp-c-border); border-radius: 4px; font-weight: 600; transition: background-color 0.15s, border-color 0.15s; }
.button:hover { border-color: var(--vp-c-brand-1); }
.button.main { color: var(--vp-button-brand-text); background: var(--vp-c-brand-3); border-color: var(--vp-c-brand-3); }
.button.main:hover { background: var(--vp-c-brand-2); border-color: var(--vp-c-brand-2); }
.home a:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }

.hero { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); gap: 56px; align-items: center; padding-block: 72px 64px; }
.code :deep(div[class*='language-']) { margin: 0; border-radius: 6px; }
.hero .code :deep(div[class*='language-']), .split .code :deep(div[class*='language-']) { border: 1px solid var(--vp-c-divider); }
.alt .code :deep(div[class*='language-']) { background: var(--vp-c-bg); }
.alt .code :deep(.vp-code-group) { margin: 0; }
.alt .code :deep(.vp-code-group .tabs) { margin: 0; background: var(--vp-c-bg); border: 1px solid var(--vp-c-divider); border-bottom: 0; border-radius: 6px 6px 0 0; }
.alt .code :deep(.vp-code-group .tabs input), .alt .code :deep(.vp-code-group .tabs label) { flex: none; }
.alt .code :deep(.vp-code-group .tabs label) { background: var(--vp-c-bg); }
.alt .code :deep(.vp-code-group div[class*='language-']) { min-height: 430px; border-radius: 0 0 6px 6px; }

/* The viewer stands half on the page, half on the grey desk its own pages lie on. */
.stage { padding-bottom: 40px; background: linear-gradient(var(--vp-c-bg) 180px, var(--site-desk) 180px); }
.viewer { position: relative; height: 720px; border-radius: 6px; background: var(--vp-c-bg-soft); box-shadow: var(--site-shadow); }
.loading { position: absolute; inset: 0; display: grid; place-items: center; color: var(--vp-c-text-2); }
.viewer > :deep(:not(.loading)) { position: relative; }
.note { max-width: 46em; margin: 22px auto 0; text-align: center; color: var(--vp-c-text-2); }

.key { display: flex; flex-wrap: wrap; gap: 8px 24px; margin-top: 24px; color: var(--vp-c-text-2); }
.key span { display: inline-flex; align-items: center; gap: 8px; }
.key i { width: 20px; height: 14px; border-radius: 2px; }
.key .lib { background: var(--site-lib); }
.key .own { background: var(--site-own-fill); border: 1.5px dashed var(--site-own); }
.ways { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px; margin-top: 20px; }
.ways a { display: flex; flex-direction: column; height: 100%; padding: 20px; border: 1px solid var(--vp-c-border); border-radius: 6px; transition: border-color 0.15s; }
.ways a:hover { border-color: var(--vp-c-brand-1); }
.ways h3 { margin: 20px 0 6px; font-size: 19px; font-weight: 680; }
.ways .good { margin: 8px 0 16px; color: var(--vp-c-text-2); }
.more, .text-link { font-weight: 600; color: var(--vp-c-brand-1); }
.more { margin-top: auto; }
.ways a:hover .more, .text-link:hover { text-decoration: underline; }

.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.9fr); gap: 56px; align-items: start; }
.split.even { grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); align-items: center; }
.split > div > p:not(.lead):not(.caption) { margin-top: 16px; }
.caption { margin: 12px 0 0 !important; font-size: 15px; color: var(--vp-c-text-2); }

.features { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 36px 40px; margin-top: 36px; }
.features a { display: flex; gap: 16px; color: var(--vp-c-text-2); }
.features strong { display: block; font-size: 17px; font-weight: 660; color: var(--vp-c-text-1); }
.features a:hover strong { color: var(--vp-c-brand-1); }
.icon { display: grid; flex: none; place-items: center; width: 44px; height: 44px; border-radius: 6px; color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }

dl { margin-top: 28px; }
dt { font-size: 17px; font-weight: 660; }
dd { margin: 0 0 20px; color: var(--vp-c-text-2); }

.end { border-top: 1px solid var(--vp-c-divider); background: var(--site-desk); }
.end .wrap { display: flex; flex-direction: column; align-items: center; padding-block: 80px; text-align: center; }
.end p { margin-top: 14px; color: var(--vp-c-text-2); }
.end .actions { justify-content: center; margin-top: 26px; }
.end .button:not(.main) { background: var(--vp-c-bg); }
.end .small { margin-top: 28px; font-size: 15px; }
.end .small a { color: var(--vp-c-brand-1); text-decoration: underline; }

@media (max-width: 1080px) {
  .ways { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .split, .split.even, .hero { grid-template-columns: minmax(0, 1fr); gap: 36px; }
  .features { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .wrap { padding-inline: 20px; }
  .part { padding-block: 60px; }
  .hero { padding-block: 40px 40px; }
  .stage .wrap { padding-inline: 12px; }
  .viewer { height: 560px; }
  .ways, .features { grid-template-columns: minmax(0, 1fr); }
  .features { gap: 24px; }
  .code { margin-inline: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .home * { transition: none; }
}
</style>
