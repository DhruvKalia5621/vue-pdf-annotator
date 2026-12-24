// mountPages() in plain JavaScript: we show the pages, the page's own HTML does the rest.
import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { mountPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
import { START_PDF } from './pdfs.js'

const annotator = createPdfAnnotator({ src: START_PDF, user: { id: '7', name: 'Ana' } })
const pages = mountPages(annotator, { container: document.querySelector('#pages') })

const actions = {
  prev: () => annotator.prevPage(),
  next: () => annotator.nextPage(),
  in: () => annotator.zoomIn(),
  out: () => annotator.zoomOut(),
  undo: () => annotator.undo(),
}
document.querySelector('#bar').addEventListener('click', (event) => {
  const { do: action, tool } = event.target.dataset
  if (action) actions[action]()
  if (tool) annotator.setTool(tool)
})

const where = document.querySelector('#where')
const showWhere = () => (where.textContent = `${annotator.state.currentPage} / ${annotator.state.totalPages}`)
annotator.on('document-loaded', showWhere)
annotator.on('page-change', showWhere)

// For the browser tests and the console.
Object.assign(window, { annotator, pages })
