// The default VitePress theme, with our own home page, 404 page, a footer and the live demos.
import { h } from 'vue'
import { defineClientComponent, useData } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import HomePage from './HomePage.vue'
import SiteFooter from './SiteFooter.vue'
import NotFoundPage from './NotFoundPage.vue'
import DemoScreen from './DemoScreen.vue'
import './custom.css'

// Loaded in the browser only: VitePress builds its pages in Node, where PDF.js cannot run.
// Used in the pages as <DemoFullViewer />, ... The pages show the code of the same files.
const demos = {
  DemoFullViewer: defineClientComponent(() => import('../../demos/FullViewer.vue')),
  DemoSlots: defineClientComponent(() => import('../../demos/Slots.vue')),
  DemoBuildingBlocks: defineClientComponent(() => import('../../demos/BuildingBlocks.vue')),
  DemoThemesAndLayouts: defineClientComponent(() => import('../../demos/ThemesAndLayouts.vue')),
  DemoMountPages: defineClientComponent(() => import('../../demos/MountPages.vue')),
  DemoRenderPage: defineClientComponent(() => import('../../demos/RenderPage.vue')),
  DemoHeadlessDrawing: defineClientComponent(() => import('../../demos/HeadlessDrawing.vue')),
}

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('HomePage', HomePage)
    for (const [name, component] of Object.entries(demos)) app.component(name, component)
  },
  // The pages in website/demo/ (with `demo` at the top of the file) show one demo on the whole screen.
  Layout: {
    setup() {
      const { frontmatter } = useData()
      return () =>
        frontmatter.value.demo
          ? h(DemoScreen, { key: frontmatter.value.demo.component, ...frontmatter.value.demo })
          : h(DefaultTheme.Layout, null, { 'layout-bottom': () => h(SiteFooter), 'not-found': () => h(NotFoundPage) })
    },
  },
}
