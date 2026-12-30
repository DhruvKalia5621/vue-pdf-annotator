// The docs website in the dark theme: every page passes the WCAG 2.2 A and AA rules of axe-core,
// the live demos included. The same pages as docslight, in their dark colours.
import { axeSuite } from '../support/docs.mjs'

await axeSuite({ dark: true })
