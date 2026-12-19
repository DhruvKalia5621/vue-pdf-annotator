// The default VitePress theme, with the live viewer on the home page and the live demos.
import { h } from 'vue'
import { defineClientComponent } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import './custom.css'

// Loaded in the browser only: VitePress builds its pages in Node, where PDF.js cannot run.
const HomeDemo = defineClientComponent(() => import('./HomeDemo.vue'))

// Used in the pages as <DemoFullViewer />, ... The pages show the code of the same files.
const demos = {
  DemoFullViewer: defineClientComponent(() => import('../../demos/FullViewer.vue')),
  DemoSlots: defineClientComponent(() => import('../../demos/Slots.vue')),
  DemoBuildingBlocks: defineClientComponent(() => import('../../demos/BuildingBlocks.vue')),
  DemoThemesAndLayouts: defineClientComponent(() => import('../../demos/ThemesAndLayouts.vue')),
  DemoHeadless: defineClientComponent(() => import('../../demos/Headless.vue')),
}

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    for (const [name, component] of Object.entries(demos)) app.component(name, component)
  },
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      // The box has its height before the viewer arrives, so the page does not jump.
      'home-hero-after': () =>
        h('div', { class: 'home-demo' }, [
          h('div', { class: 'home-demo__viewer' }, [h(HomeDemo)]),
          h('p', { class: 'home-demo__note' }, 'This is the real viewer. Draw on the page: your changes stay in your browser and are gone when you reload.'),
        ]),
    }),
}
