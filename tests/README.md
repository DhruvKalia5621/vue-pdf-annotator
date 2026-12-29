# Tests

| Command | What it runs | Time |
| --- | --- | --- |
| `npm test` | everything | about 16 minutes |
| `npm run test:unit` | the rules, without a browser | a few seconds |
| `npm run test:browser` | the real viewer in Chrome: clicks, drags, typing | about 16 minutes |
| `npm run test:browser -- comment tools` | only these browser suites | under a minute |

Run the unit tests while you work, and everything before a release.

## Unit tests (`tests/unit`)

They use Node's own test runner, so there is nothing to install. Files must end in `.test.js`.

`docs.test.js` reads the pages of the docs website: each needs its own title and its own description of 70 to 155 characters.

## Browser tests (`tests/browser`)

They need **Node 22.12 or newer** and **Google Chrome**. If Chrome is not found, set `CHROME_PATH` to the program.

- `run.mjs` starts everything that is needed (the playground on port 5199, a file server on port 5299) and stops it again. Both ports must be free.
- `mount` tests `mountPages()` on `playground/mount.html`, a page in plain JavaScript.
- `suites/` has one file per subject. The name of the file is the name of the suite. A new file is picked up by itself.
- A suite prints a line starting with `PASS` or `FAIL` for each check. It fails when a check fails, when it crashes, when it takes longer than 3 minutes, or when it checks nothing.
- The test PDFs are made on the first run and kept in `node_modules/.cache/vue-pdf-annotator-tests`.

Only Chrome is tested. Firefox, Safari and touch screens are not.
