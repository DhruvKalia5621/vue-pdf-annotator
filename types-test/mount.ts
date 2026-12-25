// types-test/mount.ts
// mountPages(), as a developer would write it. Only TYPE-CHECKED, never run.
import { mountPages, renderPage, createPdfAnnotator, type MarkPosition, type MountedPages, type MountPagesParts, type RenderedPage } from 'vue-pdf-annotator'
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

// ----- The strip of marks next to the scrollbar -----
pages.update({ scrollMarks: true })
pages.update({ scrollMarks: 'comments' })
mountPages(annotator, {
  container,
  scrollMarks: true,
  parts: {
    scrollMark: (box, { marks, color, resolved, selected }) => {
      const dot = document.createElement('i')
      dot.style.background = resolved ? 'grey' : color ?? 'black'
      dot.title = `${marks.length} on page ${marks[0].pageNumber}${selected ? ', selected' : ''}`
      box.append(dot)
    },
  },
})
const marks: MarkPosition[] = annotator.getMarkPositions({ only: 'comments' })
for (const mark of annotator.getMarkPositions()) console.log(mark.id, mark.position.toFixed(2), mark.annotation.type, mark.hasComment)
console.log(marks.length)
// @ts-expect-error scrollMarks is true, false or 'comments'
pages.update({ scrollMarks: 'all' })
// @ts-expect-error only is 'all' or 'comments'
annotator.getMarkPositions({ only: 'pins' })
// @ts-expect-error one page has no scrollbar to mark
renderPage(annotator, { container, scrollMarks: true })
// @ts-expect-error … and no scrollMark part
view.update({ parts: { scrollMark: 'x' } })
