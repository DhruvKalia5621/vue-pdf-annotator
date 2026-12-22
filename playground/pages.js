// playground/pages.js
// The playground's demos, for the bar at the top (PlaygroundNav.vue).
// The first three are routes of the Vue app (Playground.vue); mountPages() is its
// own page, because it shows the pages without a Vue app.
// mount.html writes the same list in plain HTML: keep the two in step.
export const pages = [
  { href: '/#/', label: 'Full viewer', hint: 'The complete viewer, its props, events and the headless API' },
  { href: '/#/blocks', label: 'Building blocks', hint: 'The parts of the viewer in a layout of your own' },
  { href: '/#/slots', label: 'Slots', hint: 'The full viewer with single parts replaced' },
  { href: '/mount.html', label: 'mountPages()', hint: 'The pages in a plain div, without a Vue template' },
]
