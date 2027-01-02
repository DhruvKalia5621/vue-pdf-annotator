# Tests

| Command | What it runs | Time |
| --- | --- | --- |
| `npm test` | everything | about 20 minutes |
| `npm run test:unit` | the rules, without a browser | a few seconds |
| `npm run test:browser` | the real viewer in Chrome: clicks, drags, typing; and the docs website | about 20 minutes |
| `npm run test:browser -- comment tools` | only these browser suites | under a minute |

Run the unit tests while you work, and everything before a release.

## Unit tests (`tests/unit`)

They use Node's own test runner, so there is nothing to install. Files must end in `.test.js`.

`docs.test.js` reads the pages of the docs website: each needs its own title and its own description of 70 to 155 characters, and every table must name each of its columns.

`plugin.test.js` reads the Claude Code plugin (`plugin/` and `.claude-plugin/marketplace.json`): its names and version match `package.json`, each skill has a valid header and fits Claude Code's limits, `api.md` is the same as `docs/headless-api.md`, every function, component, prop and event the skills name exists in the types, and the README, the plugin's README and the website's page "Use with Claude Code" give the install commands with the right names (the README and the page also the Plugins window of VS Code). Two more checks of the plugin:

- `npm run typecheck` also compiles the code examples of the skills (`scripts/plugin-examples.mjs` copies them into `types-test/plugin-examples`).
- `npm run plugin:validate` runs Claude Code's own check (`claude plugin validate --strict`). It needs Claude Code on the computer: the `claude` command, `CLAUDE_BIN`, or the copy in the VS Code extension.

## Browser tests (`tests/browser`)

They need **Node 22.12 or newer** and **Google Chrome**. If Chrome is not found, set `CHROME_PATH` to the program.

- `run.mjs` starts everything that is needed (the playground on port 5199, a file server on port 5299) and stops it again. Both ports must be free.
- The suites whose names start with `docs` test the docs website. For them `run.mjs` first builds it and serves it on port 5198, which must be free too.
  - `docslight` and `docsdark` check every page with [axe-core](https://github.com/dequelabs/axe-core) against WCAG 2.2, levels A and AA, in the light and in the dark theme. They also check the 404 page, each page's description, and that no page has script errors.
  - `docskeys` uses only the keyboard: the skip link, a visible focus on every Tab stop of the home page, search with Ctrl+K, and the zoom menu of the full viewer demo.
  - `docsbadge` (on a computer) and `docsbadgephone` (on a phone) put a stand-in for Netlify's "Powered by Netlify" badge in the bottom-right corner of every page, the way the free plan shows it on the live site. Scrolled to the end, nothing may stay under it. Without a badge, the full-screen demos reach as far down as before.
  - `docssitemap` checks what search engines read: `sitemap.xml` lists every page once, with its full address on the live site (the `homepage` in `package.json`), and `robots.txt` points to it. It also checks the home page for the tag that verifies the site in Google Search Console.
  - A problem we accept is listed with its reason in `ACCEPTED`, in `support/docs.mjs`.
  - Everything axe finds, its "best practice" advice included, is written to `docs-a11y-light.json` and `docs-a11y-dark.json` in `node_modules/.cache/vue-pdf-annotator-tests`.
- `mount` tests `mountPages()` on `playground/mount.html`, a page in plain JavaScript.
- `suites/` has one file per subject. The name of the file is the name of the suite. A new file is picked up by itself.
- A suite prints a line starting with `PASS` or `FAIL` for each check. It fails when a check fails, when it crashes, when it takes longer than 3 minutes, or when it checks nothing.
- The test PDFs are made on the first run and kept in `node_modules/.cache/vue-pdf-annotator-tests`.

Only Chrome is tested. Firefox, Safari and touch screens are not.
