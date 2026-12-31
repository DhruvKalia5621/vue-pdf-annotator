<!-- The footer of every page: what the library is, its license and code, and the same links as the menu on the left. -->
<script setup>
import { useData, withBase } from 'vitepress'
import { useSidebar } from 'vitepress/theme'

const { theme } = useData()
const { hasSidebar } = useSidebar()
// The same groups and links as the menu on the left, so they can not drift apart.
const groups = theme.value.sidebar
// The same address as the GitHub icon in the top bar
const github = theme.value.socialLinks.find((social) => social.icon === 'github').link
</script>

<template>
  <footer class="site-footer" :class="{ 'beside-menu': hasSidebar }">
    <div class="inside">
      <div class="about">
        <p class="name"><img :src="withBase('/logo.svg')" alt="" width="28" height="28" /> vue-pdf-annotator</p>
        <p>A Vue 3 library for viewing PDFs and marking them up. Built on PDF.js.</p>
        <p class="open">
          Open source under the <a :href="`${github}/blob/main/LICENSE`">MIT License</a>.
          <a :href="github">The code on GitHub</a>
        </p>
      </div>
      <nav v-for="group in groups" :key="group.text" :aria-label="group.text">
        <p class="title">{{ group.text }}</p>
        <a v-for="item in group.items" :key="item.link" :href="withBase(item.link)">{{ item.text }}</a>
      </nav>
    </div>
  </footer>
</template>

<style scoped>
.site-footer { border-top: 1px solid var(--vp-c-divider); background: var(--vp-c-bg); font-size: 15px; line-height: 1.6; color: var(--vp-c-text-2); }
.inside { display: grid; grid-template-columns: minmax(200px, 1.6fr) repeat(4, minmax(110px, 1fr)); gap: 32px; max-width: 1248px; margin: 0 auto; padding: 48px 24px 56px; }
.about { max-width: 280px; }
.name { display: flex; gap: 10px; align-items: center; margin-bottom: 10px; font-weight: 650; color: var(--vp-c-text-1); }
.title { margin-bottom: 8px; font-weight: 650; color: var(--vp-c-text-1); }
.open { margin-top: 10px; }
.open a { color: var(--vp-c-brand-1); text-decoration: underline; text-underline-offset: 2px; }
.open a + a { display: block; width: fit-content; margin-top: 4px; }
nav a { display: block; padding: 4px 0; }
nav a:hover { color: var(--vp-c-brand-1); }
@media (min-width: 960px) {
  /* The menu on the left covers that side of the screen. */
  .beside-menu { padding-left: var(--vp-sidebar-width); }
  .beside-menu .inside { grid-template-columns: repeat(4, minmax(0, 1fr)); padding-inline: 32px; }
  .beside-menu .about { grid-column: 1 / -1; max-width: none; }
}
@media (min-width: 1440px) {
  .beside-menu { padding-left: calc((100vw - var(--vp-layout-max-width)) / 2 + var(--vp-sidebar-width)); }
  .beside-menu .inside { margin: 0; max-width: 1000px; }
}
@media (max-width: 959px) {
  .inside { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .about { grid-column: 1 / -1; max-width: none; }
}
</style>
