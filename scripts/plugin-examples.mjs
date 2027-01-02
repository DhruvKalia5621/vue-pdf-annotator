// scripts/plugin-examples.mjs
// ---------------------------------------------------------------------------
// Copies every code example of the Claude Code plugin's skills (the ```vue, ```js and ```ts blocks
// of plugin/skills/*/SKILL.md) into types-test/plugin-examples/, with a tsconfig of its own, so that
// npm run typecheck compiles them against src/index.d.ts, like the other type tests. A wrong name,
// prop or argument in an example then fails the type check.
//
// The examples are what people copy, in JavaScript: the check is not strict about types the
// examples leave out, but templates are checked strictly. A <script setup> is checked as
// TypeScript. The folder is made anew every time, and Git ignores it. It fails when it finds no
// examples.
//
// Run with: npm run typecheck   (or: node scripts/plugin-examples.mjs)
// ---------------------------------------------------------------------------
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))
const SKILLS = root('plugin/skills')
const OUT = root('types-test/plugin-examples')

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

let count = 0
for (const skill of existsSync(SKILLS) ? readdirSync(SKILLS) : []) {
  const file = join(SKILLS, skill, 'SKILL.md')
  if (!existsSync(file)) continue
  const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
  for (const [, language, code] of text.matchAll(/^```(vue|js|ts)\n([\s\S]*?)^```$/gm)) {
    count++
    const name = `${skill}-${String(count).padStart(2, '0')}`
    if (language === 'vue') writeFileSync(join(OUT, `${name}.vue`), code.replace(/<script setup>/, '<script setup lang="ts">'))
    else writeFileSync(join(OUT, `${name}.ts`), code)
  }
}

// A check that reads no examples would pass without checking anything
if (count === 0) {
  console.error('plugin-examples: no code examples found in plugin/skills/*/SKILL.md')
  process.exit(1)
}

const tsconfig = {
  extends: '../tsconfig.json',
  compilerOptions: { strict: false },
  include: ['./*.ts', './*.vue', '../../src/index.d.ts', '../../src/core.d.ts'],
  exclude: [], // not the parent's, which leaves out this very folder
}
writeFileSync(join(OUT, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2) + '\n')
console.log(`plugin-examples: ${count} code examples from the plugin's skills, in types-test/plugin-examples`)
