// types-test/wildcard.ts
// on('*') with one, two or three parameters. Only TYPE-CHECKED, never run.
import { createPdfAnnotator, type EventName, type EventMeta } from 'vue-pdf-annotator'

const annotator = createPdfAnnotator()
annotator.on('*', () => {})
annotator.on('*', (name) => console.log(name.toUpperCase()))
annotator.on('*', (name, payload) => {
  if (name === 'page-change') console.log(payload.toFixed())
  if (name === 'annotation-deleted') console.log(payload.toUpperCase())
  // @ts-expect-error a page number is not a text
  if (name === 'page-change') payload.toUpperCase()
})
annotator.once('*', (name, payload, meta) => {
  if (name === 'annotation-created') console.log(payload.id, meta.source)
})
const log = (name: EventName, payload: unknown) => console.log(name, payload)
annotator.on('*', log)
annotator.off('*', log)
const logAll = (name: string, payload: unknown, meta: EventMeta) => console.log(name, payload, meta.source)
annotator.on('*', logAll)
// @ts-expect-error there are only three
annotator.on('*', (name, payload, meta, more) => console.log(name, payload, meta, more))
