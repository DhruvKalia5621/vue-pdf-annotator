// playground/pdfs.js
// ---------------------------------------------------------------------------
// The PDFs the playground opens. Ours are the docs website's, imported from
// website/public so they are never out of date (made by
// website/scripts/make-tour.mjs and make-brochure.mjs).
//
// The browser tests start the playground with PLAYGROUND_PDF=/sample.pdf
// (see vite.config.js): their checks know that small file's pages and words.
// ---------------------------------------------------------------------------
import quickTour from '../website/public/quick-tour.pdf?url'
import brochure from '../website/public/brochure.pdf?url'

export const PDFS = {
  quickTour, // what the library does, with exercises
  brochure, // a made-up brochure with mistakes to mark
  test: '/sample.pdf', // 5 short pages, for the tests
}

/** The PDF every playground page opens first. */
export const START_PDF = __PLAYGROUND_PDF__ ?? quickTour
