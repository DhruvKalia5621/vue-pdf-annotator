import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { renderPage } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const TOOLS = { select: 'Select', rectangle: 'Rectangle', freehand: 'Pen', highlight: 'Highlight' }

/**
 * `root` is the element that holds the HTML of this demo.
 * `theme` is 'light' or 'dark'. Later: demo.setTheme(theme).
 */
export function start(root, { theme } = {}) {
  const find = (selector) => root.querySelector(selector)
  const annotator = createPdfAnnotator({
    src: '/quick-tour.pdf',
    user: { id: '7', name: 'Ana' },
    tools: Object.keys(TOOLS),
  })
  const { state } = annotator

  let page = 1 // the page in the left box
  let two = false // two pages side by side?
  let right = null // the page in the right box, when there are two

  // ----- The pages: this is all we need from the library -----
  const left = renderPage(annotator, { container: find('.left'), pageNumber: page, theme })

  function showPages() {
    left.update({ pageNumber: page })
    const second = two && page < state.totalPages
    find('.right').hidden = !second
    if (second && right) {
      right.update({ pageNumber: page + 1 })
    } else if (second) {
      right = renderPage(annotator, { container: find('.right'), pageNumber: page + 1, theme })
    } else if (right) {
      right.unmount()
      right = null
    }
    showState()
  }

  // ----- Everything else is our own HTML -----
  const step = () => (two ? 2 : 1)
  const goTo = (number) => {
    page = Math.min(Math.max(number, 1), state.totalPages || 1)
    showPages()
  }
  find('[data-do="back"]').addEventListener('click', () => goTo(page - step()))
  find('[data-do="next"]').addEventListener('click', () => goTo(page + step()))
  find('.picker').addEventListener('change', (event) => goTo(Number(event.target.value)))
  find('.two').addEventListener('change', (event) => {
    two = event.target.checked
    showPages()
  })

  const toolButtons = Object.entries(TOOLS).map(([tool, name]) => {
    const result = document.createElement('button')
    result.textContent = name
    result.addEventListener('click', () => annotator.setTool(tool))
    result.dataset.tool = tool
    return result
  })
  find('.tools').append(...toolButtons)

  function showState() {
    const total = state.totalPages
    const picker = find('.picker')
    if (picker.options.length !== total) {
      picker.replaceChildren(...Array.from({ length: total }, (_, i) => new Option(i + 1, i + 1)))
    }
    picker.value = page
    find('.of').textContent = total ? `of ${total}` : ''
    find('[data-do="back"]').disabled = page <= 1
    find('[data-do="next"]').disabled = page + step() > total
    for (const button of toolButtons) button.setAttribute('aria-pressed', button.dataset.tool === state.activeTool)
  }

  annotator.on('document-loaded', showState)
  annotator.on('tool-change', showState)
  showState()

  return {
    annotator, // later: annotator.destroy() removes the pages too
    setTheme(newTheme) {
      theme = newTheme
      left.update({ theme })
      right?.update({ theme })
    },
  }
}
