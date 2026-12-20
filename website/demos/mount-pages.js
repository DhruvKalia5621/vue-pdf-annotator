import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { mountPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

/** `root` is the element that holds the HTML of this demo. */
export function start(root, tools) {
  const find = (selector) => root.querySelector(selector)
  const annotator = createPdfAnnotator({ src: '/quick-tour.pdf', user: { id: '7', name: 'Ana' }, tools })
  const { state } = annotator

  // ----- The pages: this is all we need from the library -----
  mountPages(annotator, {
    container: find('.pages'),
    parts: {
      empty: 'Choose a PDF.',
      // Our own menu next to the selected annotation
      selectionPopover(box, { annotation, remove }) {
        const menu = document.createElement('div')
        menu.className = 'menu'
        menu.append(`${annotation.author?.name ?? 'Someone'} made this `, button('Delete', remove))
        box.append(menu)
      },
    },
  })

  // ----- Everything else is our own HTML -----
  function button(text, onClick) {
    const element = document.createElement('button')
    element.textContent = text
    element.addEventListener('click', onClick)
    return element
  }

  const toolButtons = state.tools.map((tool) => {
    const element = button(tool, () => annotator.setTool(tool))
    element.dataset.tool = tool
    return element
  })
  find('.tools').append(...toolButtons)

  const actions = {
    previous: () => annotator.prevPage(),
    next: () => annotator.nextPage(),
    zoomIn: () => annotator.zoomIn(),
    zoomOut: () => annotator.zoomOut(),
    fit: () => annotator.setZoom('fit-width'),
    undo: () => annotator.undo(),
    redo: () => annotator.redo(),
  }
  for (const [name, action] of Object.entries(actions)) {
    find(`[data-do="${name}"]`).addEventListener('click', action)
  }

  // The file stays in the browser. The new PDF starts without annotations.
  find('.file').addEventListener('change', (event) => {
    const file = event.target.files[0]
    if (file) annotator.load(file, { annotations: [] })
  })

  function showState() {
    find('.page-number').textContent = `Page ${state.currentPage} of ${state.totalPages}`
    find('.zoom').textContent = `${Math.round(state.scale * 100)}%`
    find('[data-do="undo"]').disabled = !state.canUndo
    find('[data-do="redo"]').disabled = !state.canRedo
    for (const element of toolButtons) {
      element.setAttribute('aria-pressed', element.dataset.tool === state.activeTool)
    }
  }

  function showList() {
    const rows = state.annotations.map((annotation) => {
      const row = document.createElement('li')
      const words = annotation.content?.text || annotation.content?.quote || ''
      row.append(
        button(`${annotation.type}, page ${annotation.pageNumber}`, () => annotator.scrollToAnnotation(annotation.id)),
        ` ${words}`,
      )
      return row
    })
    find('.list').replaceChildren(...rows)
    if (!rows.length) find('.list').textContent = 'Choose a tool and draw on the page.'
  }

  annotator.on('*', showState) // every event
  annotator.on('annotations-change', showList)
  annotator.on('document-loaded', showList)
  showState()
  showList()

  return annotator // later: annotator.destroy() removes the pages too
}
