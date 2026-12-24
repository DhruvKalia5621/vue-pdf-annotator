// types-test/mount.ts
// mountPages(), as a developer would write it. Only TYPE-CHECKED, never run.
import { mountPages, renderPage, createPdfAnnotator, type MountedPages, type MountPagesParts, type RenderedPage } from 'vue-pdf-annotator'
import { defineAsyncComponent, defineComponent, h } from 'vue'
import Box from './Usage.vue'

const annotator = createPdfAnnotator({ src: '/sample.pdf' })
const container = document.querySelector<HTMLElement>('#pages')!

const parts: MountPagesParts = {
  loading: 'One moment…',
  empty: null,
  error(box, { message, retryPassword }) {
    box.textContent = message.toUpperCase()
    box.onclick = () => retryPassword()
  },
  passwordPrompt: defineComponent({ props: { submit: Function }, render: () => h('input') }),
  selectionMenu: (box, { annotation, remove }) => {
    const button = document.createElement('button')
    button.textContent = annotation.type
    button.onclick = remove
    box.append(button)
    return { update: (data) => (button.disabled = data.locked), cleanup: () => {} }
  },
  selectionPopover: Box,
  textSelectionMenu: { props: ['text'], template: '<b>{{ text }}</b>' },
  textInsertMenu: defineAsyncComponent(() => import('./Usage.vue')),
}
const pages: MountedPages = mountPages(annotator, { container, theme: 'amber', colors: ['red'], selectionMenu: true, parts })
pages.update({ theme: 'dark' })
pages.update({ parts: { empty: (box) => box.append('Choose a file') } })
pages.unmount()

// @ts-expect-error the container is missing
mountPages(annotator, {})
// @ts-expect-error a selector is not an element
mountPages(annotator, { container: '#pages' })
// @ts-expect-error unknown theme
pages.update({ theme: 'blue' })
// @ts-expect-error the container cannot change
pages.update({ container })
// @ts-expect-error unknown part
mountPages(annotator, { container, parts: { toolbar: 'x' } })
// @ts-expect-error a number is no part
mountPages(annotator, { container, parts: { loading: 5 } })
// @ts-expect-error the menu's data has no `delete`
mountPages(annotator, { container, parts: { selectionMenu: (box, data) => void box.append(String(data.delete)) } })

// ----- renderPage(): one page in a box -----
const view: RenderedPage = renderPage(annotator, { container, pageNumber: 3, fit: 'page', theme: 'dark', parts })
view.update({ pageNumber: 4 })
view.update({ fit: 'width' })
view.update({ fit: 1.5, keepTool: false })
renderPage(annotator, { container }) // page 1, fitted
view.unmount()

// @ts-expect-error the container is missing
renderPage(annotator, { pageNumber: 2 })
// @ts-expect-error a page number is a number
view.update({ pageNumber: '3' })
// @ts-expect-error unknown fit
view.update({ fit: 'height' })
// @ts-expect-error mountPages() has no page of its own
pages.update({ pageNumber: 2 })
