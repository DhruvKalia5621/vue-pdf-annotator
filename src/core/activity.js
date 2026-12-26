// src/core/activity.js
// ---------------------------------------------------------------------------
// WHAT HAPPENED IN A REVIEW, IN TIME ORDER: the steps of the Activity list.
// They come from the times the annotations keep, so there are three kinds:
//
//   made     a mark was made           annotation.createdAt
//   reply    someone answered          reply.createdAt
//   resolve  a conversation was done   resolved.at
//
// Moving a mark, changing its colour, editing words, reopening and deleting
// keep no time, so they are no steps (a reopened conversation loses its
// resolve step: `resolved` is null again).
// Plain functions, no Vue: the instance and the panel use them.
// ---------------------------------------------------------------------------
import { byPlace, nameOf, personKey } from './review.js'

/** A mark's first comment, written by who made it within this many minutes, is part of making it. */
export const FIRST_COMMENT_MINUTES = 10

/** Quoted words longer than this are cut, with "…". */
const QUOTE_LENGTH = 40

/** These say their words themselves (content.text): their first reply is always an answer. */
const SAYS_ITS_OWN = ['comment', 'page-comment']

/** Steps at the same time, on the same mark, in this order. */
const KIND_ORDER = { made: 0, reply: 1, resolve: 2 }

const timeOf = (iso) => Date.parse(iso) || 0

/**
 * The first reply when it was written WITH the mark: by the same person (also both unknown),
 * at most FIRST_COMMENT_MINUTES later. That is the comment asked for right after drawing.
 */
function openingReply(annotation) {
  if (SAYS_ITS_OWN.includes(annotation.type)) return null
  const first = annotation.replies?.[0]
  if (!first || personKey(first.author) !== personKey(annotation.author)) return null
  const after = timeOf(first.createdAt) - timeOf(annotation.createdAt)
  return after >= 0 && after <= FIRST_COMMENT_MINUTES * 60_000 ? first : null
}

/**
 * Every step of the review, oldest first, numbered from 1:
 *   { number, kind: 'made' | 'reply' | 'resolve', at, author, annotationId, replyId, type, pageNumber, text }
 * `replyId`: the reply of a reply step, or the first comment that came with a mark.
 * `text`: what was said (a comment, a reply, that first comment), or null.
 * At the same time: on one mark, made, its replies, then the resolve; on different marks, page
 * order. A reply or resolve dated before its mark (broken data) comes right after the mark.
 * @param {object[]} annotations Clean annotations (from the store).
 * @returns {object[]}
 */
export function activitySteps(annotations) {
  const entries = []
  annotations.forEach((annotation, index) => {
    const made = timeOf(annotation.createdAt)
    const add = (kind, at, author, replyId, text, order = 0) =>
      entries.push({
        sortTime: Math.max(timeOf(at), made),
        annotation,
        index,
        order,
        kind,
        step: { kind, at, author: author ? { ...author } : null, annotationId: annotation.id, replyId, type: annotation.type, pageNumber: annotation.pageNumber, text },
      })

    const opening = openingReply(annotation)
    const ownWords = SAYS_ITS_OWN.includes(annotation.type) ? annotation.content?.text || null : null
    add('made', annotation.createdAt, annotation.author, opening?.id ?? null, opening ? opening.text : ownWords)
    ;(annotation.replies ?? []).forEach((reply, order) => {
      if (reply !== opening) add('reply', reply.createdAt, reply.author, reply.id, reply.text, order)
    })
    if (annotation.resolved) add('resolve', annotation.resolved.at, annotation.resolved.by, null, null)
  })

  entries.sort((a, b) => {
    if (a.sortTime !== b.sortTime) return a.sortTime - b.sortTime
    if (a.annotation === b.annotation) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.order - b.order
    return byPlace(a.annotation, b.annotation) || a.index - b.index
  })
  return entries.map(({ step }, i) => ({ number: i + 1, ...step }))
}

/** “Words”, on one line, cut after QUOTE_LENGTH characters. */
function quote(text) {
  const line = String(text ?? '').replace(/\s+/g, ' ').trim()
  return `“${line.length > QUOTE_LENGTH ? `${line.slice(0, QUOTE_LENGTH - 1).trimEnd()}…` : line}”`
}
const has = (text) => typeof text === 'string' && text.trim() !== ''

/** What making each type is called (`c`: its content). */
const MADE = {
  rectangle: () => 'drew a rectangle',
  ellipse: () => 'drew an ellipse',
  arrow: () => 'drew an arrow',
  freehand: () => 'drew by hand',
  text: (c) => (has(c?.text) ? `wrote ${quote(c.text)}` : 'added a text box'),
  highlight: (c) => (has(c?.quote) ? `highlighted ${quote(c.quote)}` : 'highlighted words'),
  underline: (c) => (has(c?.quote) ? `underlined ${quote(c.quote)}` : 'underlined words'),
  strikeout: (c) => (has(c?.quote) ? `struck out ${quote(c.quote)}` : 'struck out words'),
  replace: (c) => `suggested ${quote(c?.text)} for ${quote(c?.quote)}`,
  insert: (c) => `added ${quote(c?.text)}`,
  comment: () => 'placed a comment',
  'page-comment': () => 'commented',
}

/**
 * How a step is shown: { who: 'Sam', what: 'drew an ellipse on page 4', said: 'Could…' | null }.
 * `who` is "You" for the current user (`userId`), otherwise named as the Comments panel does.
 * @param {object} step One of activitySteps().
 * @param {object|null} annotation The step's annotation (for the words a text mark is about).
 * @param {string|number|null} userId
 */
export function stepWords(step, annotation, userId = null) {
  const you = userId !== null && userId !== undefined && String(userId) !== '' && personKey(step.author) === String(userId)
  const what =
    step.kind === 'reply' ? 'answered'
    : step.kind === 'resolve' ? 'resolved a comment'
    : (MADE[step.type]?.(annotation?.content) ?? 'made a mark')
  return { who: you ? 'You' : nameOf(step.author), what: `${what} on page ${step.pageNumber}`, said: step.text ?? null }
}
