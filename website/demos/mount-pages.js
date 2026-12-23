import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { mountPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

/** The names people see for the tools and the marks they make. */
const NAMES = {
  select: 'Select',
  rectangle: 'Rectangle',
  ellipse: 'Ellipse',
  arrow: 'Arrow',
  freehand: 'Pen',
  'text-select': 'Select text',
  highlight: 'Highlight',
  underline: 'Underline',
  strikeout: 'Strike out',
  replace: 'Replace',
  insert: 'Insert',
  text: 'Text box',
  comment: 'Comment',
}

/** The colour a mark was drawn in. */
function colorOf({ type, appearance }) {
  if (type === 'highlight' || type === 'comment') return appearance.fillColor
  if (type === 'text') return appearance.textColor
  return appearance.strokeColor
}

/**
 * `root` is the element that holds the HTML of this demo.
 * `theme` is 'light' or 'dark'. Later: pages.update({ theme }).
 */
export function start(root, { tools, theme } = {}) {
  const find = (selector) => root.querySelector(selector)
  const annotator = createPdfAnnotator({ src: '/quick-tour.pdf', user: { id: '7', name: 'Ana' }, tools })
  const { state } = annotator

  // ----- The pages: this is all we need from the library -----
  const pages = mountPages(annotator, {
    container: find('.pages'),
    theme,
    parts: {
      empty: 'Open a PDF to start.',
      // Our own menu next to the selected mark
      selectionPopover(box, { annotation, remove }) {
        const menu = element('div', 'menu')
        const who = annotation.author?.name ?? 'someone'
        menu.append(element('span', '', `${NAMES[annotation.type]} by ${who}`), button('Delete', remove, 'delete'))
        box.append(menu)
      },
    },
  })

  // ----- Everything else is our own HTML -----
  function element(tag, className, text = '') {
    const result = document.createElement(tag)
    result.className = className
    result.textContent = text
    return result
  }
  function button(text, onClick, className = '') {
    const result = element('button', className, text)
    result.addEventListener('click', onClick)
    return result
  }

  const toolButtons = state.tools.map((tool) => {
    const result = button(NAMES[tool], () => annotator.setTool(tool))
    result.dataset.tool = tool
    return result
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
    find('.page-number').textContent = state.totalPages ? `${state.currentPage} of ${state.totalPages}` : ''
    find('.zoom').textContent = `${Math.round(state.scale * 100)}%`
    find('[data-do="previous"]').disabled = state.currentPage <= 1
    find('[data-do="next"]').disabled = state.currentPage >= state.totalPages
    find('[data-do="undo"]').disabled = !state.canUndo
    find('[data-do="redo"]').disabled = !state.canRedo
    for (const toolButton of toolButtons) {
      toolButton.setAttribute('aria-pressed', toolButton.dataset.tool === state.activeTool)
    }
  }

  // The list: one row per mark, in the colour it was drawn in. A click selects it and scrolls to it.
  function showList() {
    const rows = state.annotations.map((annotation) => {
      const words = annotation.content?.text || annotation.content?.quote || `by ${annotation.author?.name ?? 'someone'}`
      const row = button('', () => {
        annotator.selectAnnotation(annotation.id)
        annotator.scrollToAnnotation(annotation.id)
      })
      row.style.setProperty('--mark', colorOf(annotation))
      row.setAttribute('aria-current', annotation.id === state.selectedId)
      row.append(
        element('span', 'name', NAMES[annotation.type]),
        element('span', 'page', `Page ${annotation.pageNumber}`),
        element('span', 'words', words),
      )
      const item = element('li', '')
      item.append(row)
      return item
    })
    if (!rows.length) rows.push(element('li', 'nothing', 'Nothing marked yet. Choose a tool, then draw or select words on a page.'))
    find('.list').replaceChildren(...rows)
    find('.count').textContent = state.annotations.length || ''
  }

  annotator.on('*', showState) // every event
  annotator.on('annotations-change', showList)
  annotator.on('annotation-selected', showList)
  annotator.on('document-loaded', showList)
  showState()
  showList()

  return { annotator, pages } // later: annotator.destroy() removes the pages too
}
