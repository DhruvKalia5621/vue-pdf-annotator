// types-test/replies.ts
// Conversations: replies, resolving, their events and hooks. Only TYPE-CHECKED, never run.
import { createPdfAnnotator, type Reply, type Resolved, type PanelTab, type PdfAnnotatorViewerProps, type PdfCommentsProps } from 'vue-pdf-annotator'

const annotator = createPdfAnnotator({
  user: { id: '7', name: 'Ana' },
  annotations: [
    {
      type: 'comment',
      pageNumber: 1,
      geometry: { x: 0.5, y: 0.5 },
      content: { text: 'Is this right?' },
      replies: [{ text: 'Yes', author: { id: 8, name: 'Ben' } }],
      resolved: true,
    },
  ],
  hooks: {
    beforeUpdate: (next, { reply }) => {
      if (reply?.action === 'add' && next.replies.at(-1)?.text.includes('spam')) return false
    },
  },
})

async function talk(id: string) {
  const reply: Reply | null = await annotator.addReply(id, 'Hello')
  if (reply) {
    const changed: Reply | null = await annotator.updateReply(id, reply.id, 'Hello again')
    console.log(changed?.updatedAt, reply.author?.name)
    const removed: boolean = await annotator.deleteReply(id, reply.id)
    console.log(removed)
  }
  const done = await annotator.resolve(id)
  const when: Resolved | null = done?.resolved ?? null
  console.log(when?.at, when?.by?.id)
  await annotator.reopen(id)
  // @ts-expect-error the text is a string
  await annotator.addReply(id, 5)
}
void talk

annotator.on('reply-added', ({ annotation, reply }, meta) => console.log(annotation.id, reply.text, meta.source))
annotator.on('reply-updated', ({ reply }) => console.log(reply.updatedAt))
annotator.on('reply-deleted', ({ replyId }) => console.log(replyId.toUpperCase()))
annotator.on('annotation-resolved', ({ resolved }) => console.log(resolved.at))
annotator.on('annotation-reopened', ({ annotation }) => console.log(annotation.resolved === null))
annotator.on('*', (name, payload) => {
  if (name === 'reply-deleted') console.log(payload.replyId)
})

const annotation = annotator.getAnnotation('a')
const count: number = annotation?.replies.length ?? 0
console.log(count)

const onlyComments: PanelTab[] = ['comments']
const props: PdfAnnotatorViewerProps = { panelTabs: onlyComments }
const withActivity: PdfAnnotatorViewerProps = { panelTabs: ['comments', 'activity'] }
// @ts-expect-error not a tab
const wrong: PdfAnnotatorViewerProps = { panelTabs: ['outline'] }
const block: PdfCommentsProps = { annotator, defaultFilter: 'all' }
console.log(props, withActivity, wrong, block)

// Comments on shapes: the options of the viewer, <PdfPages> and mountPages(), and the menu slot.
import { mountPages, type PdfPagesProps, type SelectionMenuSlotProps } from 'vue-pdf-annotator'
const viewerOptions: PdfAnnotatorViewerProps = { commentAfterDraw: true, commentBadges: false }
const pagesOptions: PdfPagesProps = { annotator, commentAfterDraw: true }
mountPages(annotator, { container: document.body, commentAfterDraw: true, commentBadges: true })
function menu({ canReply, comment, reply }: SelectionMenuSlotProps) {
  const opened: boolean = canReply ? comment() : reply()
  return opened
}
console.log(viewerOptions, pagesOptions, menu)

// The list row: its opening comment (a Reply, or null) and the number of answers after it.
import type { AnnotationItemSlotProps } from 'vue-pdf-annotator'
function row({ comment, replyCount }: AnnotationItemSlotProps) {
  const text: string = comment?.text ?? ''
  // @ts-expect-error read-only
  if (comment) comment.text = 'changed'
  return `${text} (${replyCount})`
}
console.log(row)

// After a drawing: 'required' comments, keep-tool, and keeping a tool from code.
import type { CommentAfterDraw } from 'vue-pdf-annotator'
const required: CommentAfterDraw = 'required'
const strict: PdfAnnotatorViewerProps = { commentAfterDraw: required, keepTool: false }
const blocksKeep: PdfPagesProps = { annotator, commentAfterDraw: 'required', keepTool: true }
mountPages(annotator, { container: document.body, commentAfterDraw: 'required', keepTool: false })
// @ts-expect-error only true, false or 'required'
const always: PdfAnnotatorViewerProps = { commentAfterDraw: 'always' }
const kept: boolean = annotator.setTool('ellipse', { keep: true }) && annotator.state.toolKept && annotator.getState().toolKept
// @ts-expect-error keep is a boolean
annotator.setTool('ellipse', { keep: 'yes' })
console.log(strict, blocksKeep, always, kept)

// Page comments: about a page, with no place on it.
import type { PageCommentAnnotation, Annotation } from 'vue-pdf-annotator'
const onPage = annotator.addAnnotation({ type: 'page-comment', pageNumber: 3, content: { text: 'Dates are wrong here' } })
// @ts-expect-error a page comment needs its text
annotator.addAnnotation({ type: 'page-comment', pageNumber: 3 })
function placeOf(a: Annotation) {
  if (a.type === 'page-comment') {
    const none: null = a.geometry
    const text: string = a.content.text
    return { none, text }
  }
  return a.geometry.x // every other type has a place
}
const pageViewer: PdfAnnotatorViewerProps = { pageComments: false }
const pageBlock: PdfCommentsProps = { annotator, pageComments: true }
const reviewBlock: PdfCommentsProps = { annotator, commentArrows: false, summary: false }
// @ts-expect-error true or false
const badArrows: PdfCommentsProps = { annotator, commentArrows: 'yes' }
const reviewViewer: PdfAnnotatorViewerProps = { commentArrows: true, summary: false, personFilter: false }
const peopleBlock: PdfCommentsProps = { annotator, personFilter: true }
// @ts-expect-error true or false
const badPeople: PdfCommentsProps = { annotator, personFilter: 'ben' }
// @ts-expect-error a page comment has no look, so no tool style
annotator.setToolStyle('page-comment', {})
declare const stored: PageCommentAnnotation
console.log(onPage, placeOf, pageViewer, pageBlock, stored.pageNumber, reviewBlock, badArrows, reviewViewer, peopleBlock, badPeople)
