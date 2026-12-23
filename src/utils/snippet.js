// src/utils/snippet.js
// What an annotation says, in one line, for the panels (annotation list, comments).

/** The typed text or note, the marked words in quotes, or the correction; '' for shapes. */
export function annotationSnippet(annotation) {
  const content = annotation?.content
  if (annotation.type === 'replace') return `“${content.quote}” → “${content.text}”`
  if (annotation.type === 'insert') {
    const { text, before, after } = content
    if (before) return `“${text}” after “${before}”`
    return after ? `“${text}” before “${after}”` : `“${text}”`
  }
  if (['text', 'comment', 'page-comment'].includes(annotation.type)) return content?.text ?? ''
  if (['highlight', 'underline', 'strikeout'].includes(annotation.type) && content?.quote) return `“${content.quote}”`
  return ''
}
