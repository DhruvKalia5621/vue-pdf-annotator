// src/core/review.js
// ---------------------------------------------------------------------------
// The end of a review, without Vue and without the DOM:
//
//   byPlace            the order of the Comments panel: by page, then from the top
//   stepOpenComment    the next (or previous) open comment from where the user is (of one person)
//   commentPeople      who started comments, and how many: the People menu
//   reviewSummary      one row for each comment and each text change, and the counts
//   summaryToCsv       ... as a CSV file (a spreadsheet)
//   summaryToText      ... as plain lines (an email, a chat)
//   summaryToHtml      ... as a whole HTML page (printing, pasting a table)
//
// Used by the instance (nextOpenComment(), getReviewSummary()) and by <PdfComments> and
// <PdfReviewSummary>; tested in tests/unit/review.test.js.
// ---------------------------------------------------------------------------
import { ANNOTATION_LABELS, isConversation, openingComment } from '../annotations/annotationModel.js'

/** Text changes that say what to change on their own, without a comment. */
export const TEXT_CHANGE_TYPES = ['replace', 'insert', 'strikeout']

// A page comment has no place on its page: it comes first there.
const topOf = (a) => a.geometry?.y ?? -1
const leftOf = (a) => a.geometry?.x ?? -1

/** The Comments panel's order: by page, then from the top, then from the left, then the oldest first. */
export const byPlace = (a, b) =>
  a.pageNumber - b.pageNumber || topOf(a) - topOf(b) || leftOf(a) - leftOf(b) || Date.parse(a.createdAt) - Date.parse(b.createdAt)

const isOpen = (annotation) => isConversation(annotation) && !annotation.resolved

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

/** As the Comments panel names people. */
export const nameOf = (author) => author?.name || (author ? 'Someone' : 'Anonymous')

/** A person's id as a string, to compare people: '' for no author, or an author without an id. */
export const personKey = (author) => (author?.id === undefined || author?.id === null ? '' : String(author.id))

/** Who started a conversation: a pin's or page comment's author; on any other mark, who wrote its first reply (not who drew it). */
export const starterOf = (annotation) => (openingComment(annotation) ?? annotation).author

/** When it was started: the pin's or page comment's time, or the first reply's. */
const startedAt = (annotation) => Date.parse((openingComment(annotation) ?? annotation).createdAt) || 0

/**
 * Everyone who started a conversation, with how many they started: you first, then by name, then
 * the comments with no author id ("Anonymous"). The name is the one of their newest comment.
 * @param {object[]} annotations
 * @param {string|number|null} userId The current user's id: that person is `you`.
 * @returns {{ id: string, name: string, count: number, you: boolean }[]}
 */
export function commentPeople(annotations, userId) {
  const you = userId === undefined || userId === null || userId === '' ? null : String(userId)
  const people = new Map()
  for (const annotation of annotations) {
    if (!isConversation(annotation)) continue
    const author = starterOf(annotation)
    const id = personKey(author)
    const person = people.get(id) ?? { id, name: '', count: 0, you: id !== '' && id === you, at: -Infinity }
    person.count++
    const at = startedAt(annotation)
    if (at >= person.at) {
      person.at = at
      person.name = id === '' ? 'Anonymous' : nameOf(author)
    }
    people.set(id, person)
  }
  const rank = (person) => (person.you ? 0 : person.id === '' ? 2 : 1)
  return [...people.values()]
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .map(({ id, name, count, you: isYou }) => ({ id, name, count, you: isYou }))
}

/**
 * The open comment that comes after (direction 1) or before (-1) where the user is, round the end.
 * From the selected annotation's place (any annotation: a comment or not); with nothing selected,
 * from the top of the page being read. With `author` (a person's id), only the comments that
 * person started count; null or left out: everyone's.
 * @param {object[]} annotations
 * @param {{ selectedId?: string|null, currentPage?: number, author?: string|null }} from
 * @param {1|-1} direction
 * @returns {object|null} The annotation (not a copy), or null when none is open.
 */
export function stepOpenComment(annotations, { selectedId = null, currentPage = 1, author = null } = {}, direction = 1) {
  const counts = author === null || author === undefined
    ? isOpen
    : (annotation) => isOpen(annotation) && personKey(starterOf(annotation)) === String(author)
  const open = annotations.filter(counts).sort(byPlace)
  if (!open.length) return null
  const selected = selectedId ? annotations.find((annotation) => annotation.id === selectedId) : null
  if (selected) {
    // Where the selected one is among the open ones (sorted together, so equal places keep their order)
    const all = (open.includes(selected) ? open : [...open, selected]).sort(byPlace)
    const at = all.indexOf(selected)
    // The others, starting after it and round the end
    const ring = all.slice(at + 1).concat(all.slice(0, at))
    if (!ring.length) return selected // the only open one
    return direction === 1 ? ring[0] : ring.at(-1)
  }
  if (direction === 1) return open.find((annotation) => annotation.pageNumber >= currentPage) ?? open[0]
  return open.findLast((annotation) => annotation.pageNumber < currentPage) ?? open.at(-1)
}

// ---------------------------------------------------------------------------
// The summary
// ---------------------------------------------------------------------------

const oneLine = (text) => String(text ?? '').replace(/\s+/g, ' ').trim()
const copyAuthor = (author) => (author ? { ...author } : null)

/** "Highlight “Thursday at 10:30”", "Replacement “recieve” → “receive”", "Insertion “the” before “end”", "Comment". */
function markOf(annotation) {
  const label = ANNOTATION_LABELS[annotation.type] ?? annotation.type
  const content = annotation.content ?? {}
  if (annotation.type === 'replace') return `${label} “${oneLine(content.quote)}” → “${oneLine(content.text)}”`
  if (annotation.type === 'insert') {
    const after = oneLine(content.after).split(' ')[0]
    const before = oneLine(content.before).split(' ').at(-1)
    const where = after ? ` before “${after}”` : before ? ` after “${before}”` : ''
    return `${label} “${oneLine(content.text)}”${where}`
  }
  if (content.quote) return `${label} “${oneLine(content.quote)}”`
  return label
}

/**
 * The review as data: one row for each comment (any annotation with a conversation) and, with
 * `textChanges`, each replacement, insertion and strikeout without one. Marks with nothing to
 * say (a lone box, a highlight with no comment) are left out. Rows are copies, by page.
 * @param {object[]} annotations
 * @param {{ title?: string, pageCount?: number, textChanges?: boolean }} [options]
 */
export function reviewSummary(annotations, { title = '', pageCount = 0, textChanges = true } = {}) {
  const listed = annotations
    .filter((annotation) => isConversation(annotation) || (textChanges && TEXT_CHANGE_TYPES.includes(annotation.type)))
    .sort(byPlace)
  const rows = listed.map((annotation) => {
    const conversation = isConversation(annotation)
    const opening = openingComment(annotation)
    // A pin or page comment opens with its own text; a mark with its first reply (who wrote that).
    const starter = opening ?? annotation
    const comment = opening ? opening.text : conversation ? annotation.content?.text ?? '' : null
    const answers = (opening ? annotation.replies.slice(1) : conversation ? annotation.replies ?? [] : [])
      .map((reply) => ({ author: copyAuthor(reply.author), text: reply.text, createdAt: reply.createdAt }))
    return {
      id: annotation.id,
      type: annotation.type,
      pageNumber: annotation.pageNumber,
      mark: markOf(annotation),
      author: copyAuthor(starter.author),
      createdAt: starter.createdAt,
      comment,
      answers,
      state: conversation ? (annotation.resolved ? 'resolved' : 'open') : null,
      resolvedBy: conversation && annotation.resolved ? copyAuthor(annotation.resolved.by) : null,
      resolvedAt: conversation && annotation.resolved ? annotation.resolved.at : null,
    }
  })
  const comments = rows.filter((row) => row.state)
  const open = comments.filter((row) => row.state === 'open').length
  return {
    title: oneLine(title),
    pageCount,
    counts: { comments: comments.length, open, resolved: comments.length - open, textChanges: rows.length - comments.length },
    rows,
  }
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

/** "6 comments: 4 open, 2 resolved. 3 text changes." */
export function summaryLine({ counts }) {
  const comments = counts.comments ? `${plural(counts.comments, 'comment')}: ${counts.open} open, ${counts.resolved} resolved.` : 'No comments.'
  return counts.textChanges ? `${comments} ${plural(counts.textChanges, 'text change')}.` : comments
}

/** "Sample Proof, 5 pages. 6 comments: …" (what the summary is about, then the counts). */
export function summaryHeading(summary) {
  const about = [summary.title, summary.pageCount ? plural(summary.pageCount, 'page') : ''].filter(Boolean).join(', ')
  return about ? `${about}. ${summaryLine(summary)}` : summaryLine(summary)
}

/** "Dec 21", or "Dec 21, 2025" in another year: as the Comments panel shows dates. */
export function formatDay(iso, now = Date.now()) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const sameYear = date.getFullYear() === new Date(now).getFullYear()
  return date.toLocaleDateString(undefined, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })
}

const STATE_WORDS = { open: 'Open', resolved: 'Resolved' }

// ----- CSV -----

/** "2026-12-21 10:15", local time: a spreadsheet reads it as a date. */
function csvTime(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const two = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`
}

/**
 * One cell: quoted, its quotes doubled. A cell that starts like a formula (= + - @, a tab or a
 * return) gets an apostrophe first, so a spreadsheet shows it instead of running it.
 */
function csvCell(value) {
  let text = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

/** The summary as a CSV file: a header and one line per row. A BOM, so Excel reads accents. */
export function summaryToCsv(summary) {
  const head = ['Page', 'Who', 'Date', 'Mark', 'Comment', 'Answers', 'State', 'Resolved by']
  const lines = summary.rows.map((row) => [
    row.pageNumber,
    nameOf(row.author),
    csvTime(row.createdAt),
    row.mark,
    row.comment ?? '',
    row.answers.map((answer) => `${nameOf(answer.author)} (${csvTime(answer.createdAt)}): ${answer.text}`).join('\n'),
    STATE_WORDS[row.state] ?? '',
    row.resolvedBy ? nameOf(row.resolvedBy) : '',
  ])
  return `\uFEFF${[head, ...lines].map((cells) => cells.map(csvCell).join(',')).join('\r\n')}\r\n`
}

// ----- Plain text -----

/** The summary as plain lines, for an email or a chat. */
export function summaryToText(summary) {
  const lines = [summary.title ? `Review summary: ${summary.title}` : 'Review summary', summaryLine(summary), '']
  for (const row of summary.rows) {
    lines.push(`Page ${row.pageNumber}, ${nameOf(row.author)}: ${row.mark}${row.state ? ` (${row.state})` : ''}`)
    if (row.comment) lines.push(row.comment)
    for (const answer of row.answers) lines.push(`  ${nameOf(answer.author)}: ${answer.text}`)
    lines.push('')
  }
  return lines.join('\n')
}

// ----- HTML -----

const escapeHtml = (text) =>
  String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const withBreaks = (text) => escapeHtml(text).replace(/\n/g, '<br>')

const PRINT_STYLE = `
  :root { color-scheme: light; background: #fff; }
  body { margin: 24px; font: 12px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1e1f22; }
  h1 { margin: 0; font-size: 18px; }
  p.pdfpv-summary-sub { margin: 4px 0 16px; color: #5f656e; }
  table { width: 100%; border-collapse: collapse; }
  th { padding: 6px 10px 6px 0; font-weight: 600; color: #5f656e; text-align: left; border-bottom: 1px solid #1e1f22; }
  td { padding: 7px 10px 7px 0; vertical-align: top; border-bottom: 1px solid #e3e4e7; }
  tr { break-inside: avoid; }
  .who { white-space: nowrap; }
  .when, .none { color: #5f656e; }
  .answer { margin-top: 3px; color: #5f656e; }
  .answer b { color: #1e1f22; }
`

/** The summary as a whole HTML page: to print, or to paste as a table. Every text is escaped. */
export function summaryToHtml(summary) {
  const rows = summary.rows.map((row) => {
    const answers = row.answers.map((answer) => `<div class="answer"><b>${escapeHtml(nameOf(answer.author))}:</b> ${withBreaks(answer.text)}</div>`).join('')
    const comment = row.comment ? `<div>${withBreaks(row.comment)}</div>` : '<span class="none">No comment</span>'
    return `<tr><td>${row.pageNumber}</td><td class="who"><b>${escapeHtml(nameOf(row.author))}</b><br><span class="when">${escapeHtml(formatDay(row.createdAt))}</span></td><td>${escapeHtml(row.mark)}</td><td>${comment}${answers}</td><td>${escapeHtml(STATE_WORDS[row.state] ?? '–')}</td></tr>`
  })
  const name = summary.title ? `${summary.title} review` : 'Review summary'
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${escapeHtml(name)}</title><style>${PRINT_STYLE}</style></head>
<body><h1>Review summary</h1><p class="pdfpv-summary-sub">${escapeHtml(summaryHeading(summary))}</p>
<table><thead><tr><th>Page</th><th>Who</th><th>Mark</th><th>Comment</th><th>State</th></tr></thead>
<tbody>${rows.join('\n')}</tbody></table></body></html>`
}

// ----- Names -----

/** "Sample Proof review.csv": the title without ".pdf" and without characters a file name may not have. */
export function summaryFileName(title, extension) {
  const base = oneLine(title).replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim()
  return base ? `${base} review.${extension}` : `review.${extension}`
}

/** The PDF's file name from state.src (an address or a file name); '' for data. */
export function titleFromSrc(src) {
  if (typeof src !== 'string' || !src || src.startsWith('(')) return ''
  const path = src.split(/[?#]/)[0]
  const name = path.split('/').filter(Boolean).at(-1) ?? ''
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}
