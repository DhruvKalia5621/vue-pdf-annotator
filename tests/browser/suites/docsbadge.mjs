// The docs website on a computer, on a host that puts its own badge in the bottom-right corner of
// every page, as Netlify's free plan does: on every page, scrolled to the end, nothing stays under
// it (the full-screen demos end above it). Without a badge, the demos reach as far down as before.
import { badgeSuite } from '../support/docs.mjs'

await badgeSuite({ phone: false })
