// The docs website in the light theme: every page passes the WCAG 2.2 A and AA rules of axe-core,
// the live demos included (it waits until each shows its PDF). Also: each page has its own
// description in its HTML, the 404 page answers 404, and no page has a script error.
import { axeSuite } from '../support/docs.mjs'

await axeSuite({ dark: false })
