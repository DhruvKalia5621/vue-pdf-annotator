# vue-pdf-annotator for Claude Code

A Claude Code plugin for [vue-pdf-annotator](https://github.com/DhruvKalia5621/vue-pdf-annotator), a Vue 3 library that shows PDFs and lets people highlight, correct, draw and comment on them.

With it, Claude knows the library: which of its four ways fits, code that works the first time, how to save the annotations, and what it can't do yet.

## Install

In Claude Code:

```
/plugin marketplace add DhruvKalia5621/vue-pdf-annotator
/plugin install vue-pdf-annotator@vue-pdf-annotator
```

## What it adds

| Part | What it does |
| --- | --- |
| The skill `vue-pdf-annotator` | Claude uses it by itself when you work with the library, or ask for a PDF viewer with annotations in a Vue 3 app |
| The command `/vue-pdf-annotator:add-viewer` | Adds a working viewer to your app. Give it a way (`full-viewer`, `slots`, `building-blocks` or `headless`), or it asks |

## Versions

The plugin has the same version as the library it describes, now 0.1.0. A new version of the library comes with a new version of the plugin. To get it, run `/plugin marketplace update vue-pdf-annotator`.

## More

- Guides and live demos: https://vue-pdf-annotator.netlify.app
- Questions and problems: https://github.com/DhruvKalia5621/vue-pdf-annotator/issues

MIT License.
