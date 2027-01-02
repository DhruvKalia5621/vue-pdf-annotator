---
description: "A plugin for Claude Code: Claude then knows this library, picks the right one of its four ways and adds a working viewer to your app."
---

# Use with Claude Code

If you build your app with [Claude Code](https://claude.com/product/claude-code), add the plugin for this library. Claude then knows its four ways, how to save the annotations and what it can't do yet.

## Install

In Claude Code, type:

```text
/plugin marketplace add DhruvKalia5621/vue-pdf-annotator
/plugin install vue-pdf-annotator@vue-pdf-annotator
```

**In VS Code** you can also use the Plugins window: type `/plugins`, add `DhruvKalia5621/vue-pdf-annotator` on the **Marketplaces** tab, then install **vue-pdf-annotator** on the **Plugins** tab. There you can also choose to install it for one project only.

## What it adds

| Part | What it does |
| --- | --- |
| A skill | Claude uses it by itself when you ask for a PDF viewer with annotations in a Vue 3 app, or work on code that uses this library |
| The command `/vue-pdf-annotator:add-viewer` | Adds a working viewer to your app. It runs only when you type it. |

## Add a viewer

```text
/vue-pdf-annotator:add-viewer slots
```

| After the command | Claude adds |
| --- | --- |
| `full-viewer` | The [full viewer](/guide/full-viewer) |
| `slots` | The viewer with a part of your own, such as the toolbar ([Viewer + slots](/guide/slots)) |
| `building-blocks` | The library's parts in your own layout ([Building blocks](/guide/building-blocks)) |
| `headless` | Only the pages, in your own design ([Headless](/guide/headless)) |
| nothing | Claude asks which one you want |

Then Claude:

1. installs the package with your app's package manager;
2. shows the PDF you choose, or a file picker if you have none yet;
3. writes one component, with the styles, a height and the saving of the annotations;
4. puts it on a page, without removing what is already there;
5. runs your app's type check or build, and fixes what fails;
6. tells you how to try it, and the limits that matter for your app.

## Good to know

- **Saving:** if your app has no API for the annotations yet, Claude keeps them in the browser's storage for now, with a comment where to save them on your server. The library itself never saves or sends them.
- **Nuxt:** server-side rendering is [not supported yet](/guide/limits), so Claude stops and tells you.
- **Versions:** the plugin always has the same version as the library it describes. To get the newest, type `/plugin marketplace update vue-pdf-annotator`.
- **Permissions:** the plugin gives Claude no extra permissions. Your Claude Code settings decide, as always, what Claude may change or run.
- **Tried:** each of the four ways, and a plain request without the command, was tried in a new Vite app, and each app worked in Chrome.
- **Open source:** the plugin is in the [`plugin` folder](https://github.com/DhruvKalia5621/vue-pdf-annotator/tree/main/plugin) of the repository, under the MIT license.
